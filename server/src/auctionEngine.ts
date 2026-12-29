import { AuctionDB } from './db.js';
import { filterAndSortBySpecialty, SpecialtyFilter } from './playerTraits.js';
import {
  AuctionConfig,
  AuctionStateSnapshot,
  LastSaleBanner,
  ManagerPublic,
  Player,
  PositionGroup,
} from './types.js';

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export class AuctionEngine {
  private db: AuctionDB;
  private onStateChange: (snapshot: AuctionStateSnapshot) => void;
  private connectedManagers = new Map<number, Set<string>>();
  private timerEndsAt: number | null = null;
  private pausedRemainingMs = 0;
  private lastBanner: LastSaleBanner | null = null;
  private lastSoldPlayerId: number | null = null;
  private tickInterval: NodeJS.Timeout | null = null;

  constructor(db: AuctionDB, onStateChange: (snapshot: AuctionStateSnapshot) => void) {
    this.db = db;
    this.onStateChange = onStateChange;
    this.recoverFromRestart();
    this.startTicker();
  }

  private recoverFromRestart() {
    const cfg = this.db.getConfig();
    const active = this.db.getActivePlayer();
    if (active && cfg.status === 'BIDDING') {
      this.db.setAuctionStatus('PAUSED');
      this.pausedRemainingMs = cfg.timerSeconds * 1000;
      this.timerEndsAt = null;
    } else if (!active && (cfg.status === 'BIDDING' || cfg.status === 'PAUSED' || cfg.status === 'NOMINATED')) {
      this.db.setAuctionStatus('LOBBY');
    }
  }

  private startTicker() {
    if (this.tickInterval) clearInterval(this.tickInterval);
    this.tickInterval = setInterval(() => {
      const cfg = this.db.getConfig();
      if (cfg.status === 'BIDDING' && this.timerEndsAt !== null && Date.now() >= this.timerEndsAt) {
        this.finalizeActiveLot();
      }
    }, 150);
  }

  public destroy() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  public setManagerConnected(managerId: number, socketId: string, connected: boolean) {
    let set = this.connectedManagers.get(managerId);
    if (!set) {
      set = new Set<string>();
      this.connectedManagers.set(managerId, set);
    }
    if (connected) {
      set.add(socketId);
    } else {
      set.delete(socketId);
    }
    this.broadcast();
  }

  public computeMaxAllowedBid(
    budgetRemaining: number,
    squadCount: number,
    config: AuctionConfig
  ): number {
    if (squadCount >= config.maxSquadSize) return 0;
    const remainingRequiredAfterThis = Math.max(0, config.minSquadSize - squadCount - 1);
    const reserve = remainingRequiredAfterThis * config.minBasePrice;
    return Math.max(0, budgetRemaining - reserve);
  }

  public getSnapshot(): AuctionStateSnapshot {
    const config = this.db.getConfig();
    const managerRows = this.db.getManagers();
    const allPlayers = this.db.getPlayers();
    const activePlayer = allPlayers.find((p) => p.status === 'ACTIVE') ?? null;

    // Precompute squad counts & positional breakdown per manager
    const squadCounts = new Map<number, number>();
    const posMaps = new Map<number, Record<PositionGroup, number>>();
    for (const m of managerRows) {
      squadCounts.set(m.id, 0);
      posMaps.set(m.id, { GK: 0, DEF: 0, MID: 0, FWD: 0 });
    }

    let queuedCount = 0;
    let soldCount = 0;
    let unsoldCount = 0;
    const tiers: Record<string, number> = {};

    for (const p of allPlayers) {
      if (p.status === 'QUEUED') {
        queuedCount++;
        tiers[p.tier] = (tiers[p.tier] ?? 0) + 1;
      } else if (p.status === 'SOLD') {
        soldCount++;
        if (p.managerId !== null) {
          squadCounts.set(p.managerId, (squadCounts.get(p.managerId) ?? 0) + 1);
          const pm = posMaps.get(p.managerId);
          if (pm) pm[p.posGroup]++;
        }
      } else if (p.status === 'UNSOLD') {
        unsoldCount++;
      }
    }

    const managers: ManagerPublic[] = managerRows.map((m) => {
      const sc = squadCounts.get(m.id) ?? 0;
      return {
        id: m.id,
        name: m.name,
        clubName: m.clubName,
        color: m.color,
        budgetRemaining: m.budgetRemaining,
        isConnected: (this.connectedManagers.get(m.id)?.size ?? 0) > 0,
        squadCount: sc,
        maxAllowedBid: this.computeMaxAllowedBid(m.budgetRemaining, sc, config),
        posCounts: posMaps.get(m.id) ?? { GK: 0, DEF: 0, MID: 0, FWD: 0 },
      };
    });

    const recentBids = activePlayer ? this.db.getBidsForPlayer(activePlayer.id, 15) : [];
    const topBid = recentBids[0] ?? null;

    const now = Date.now();
    let timerRemainingMs = 0;
    if (config.status === 'BIDDING' && this.timerEndsAt !== null) {
      timerRemainingMs = Math.max(0, this.timerEndsAt - now);
    } else if (config.status === 'PAUSED') {
      timerRemainingMs = this.pausedRemainingMs;
    } else if (config.status === 'NOMINATED') {
      timerRemainingMs = config.timerSeconds * 1000;
    }

    const { hostPin: _hiddenPin, ...publicConfig } = config;

    return {
      config: publicConfig,
      managers,
      activePlayer,
      currentBid: topBid ? topBid.amount : 0,
      currentBidderId: topBid ? topBid.managerId : null,
      currentBidderName: topBid ? topBid.managerName : null,
      currentBidderColor: topBid ? topBid.managerColor : null,
      recentBids,
      timerEndsAt: config.status === 'BIDDING' ? this.timerEndsAt : null,
      timerRemainingMs,
      serverTime: now,
      stats: {
        totalPlayers: allPlayers.length,
        queuedCount,
        soldCount,
        unsoldCount,
        tiers,
      },
      lastBanner: this.lastBanner,
    };
  }

  public broadcast() {
    this.onStateChange(this.getSnapshot());
  }

  public nominatePlayer(playerId: number, autoStart = false): ActionResult {
    const cfg = this.db.getConfig();
    if (cfg.status === 'BIDDING' || cfg.status === 'PAUSED') {
      return { ok: false, error: 'Finish or close the current active lot first.' };
    }

    // Clear any previously active player back to queued if it never got finalized
    const prevActive = this.db.getActivePlayer();
    if (prevActive) {
      this.db.clearBidsForPlayer(prevActive.id);
      this.db.updatePlayerStatus(prevActive.id, 'QUEUED', null, null);
    }

    const target = this.db.getPlayerById(playerId);
    if (!target) return { ok: false, error: 'Player not found.' };
    if (target.status !== 'QUEUED') {
      return { ok: false, error: `Player is currently ${target.status}, not QUEUED.` };
    }

    this.db.clearBidsForPlayer(target.id);
    this.db.updatePlayerStatus(target.id, 'ACTIVE', null, null);
    this.lastBanner = null;

    if (autoStart) {
      this.timerEndsAt = Date.now() + cfg.timerSeconds * 1000;
      this.pausedRemainingMs = 0;
      this.db.setAuctionStatus('BIDDING');
    } else {
      this.timerEndsAt = null;
      this.pausedRemainingMs = cfg.timerSeconds * 1000;
      this.db.setAuctionStatus('NOMINATED');
    }

    this.broadcast();
    return { ok: true };
  }

  public drawRandomPlayer(
    tier?: string,
    autoStart = false,
    position?: string,
    specialty?: SpecialtyFilter
  ): ActionResult {
    let queued = this.db.getPlayers({ status: 'QUEUED', tier: tier && tier !== 'ALL' ? tier : undefined });
    if (position && position !== 'ALL') {
      const posUpper = position.toUpperCase();
      if (['GK', 'DEF', 'MID', 'FWD'].includes(posUpper)) {
        queued = queued.filter((p) => p.posGroup === posUpper);
      } else {
        queued = queued.filter((p) => p.position.toUpperCase() === posUpper);
      }
    }
    if (specialty && specialty !== 'ALL') {
      // Rank by combined stats + PlayStyles and draw randomly from the top 25 specialists
      queued = filterAndSortBySpecialty(queued, specialty).slice(0, 25);
    }
    if (queued.length === 0) {
      return { ok: false, error: 'No queued players remaining matching those filters.' };
    }
    const chosen = queued[Math.floor(Math.random() * queued.length)];
    return this.nominatePlayer(chosen.id, autoStart);
  }

  public startBidding(): ActionResult {
    const cfg = this.db.getConfig();
    const active = this.db.getActivePlayer();
    if (!active) return { ok: false, error: 'No player nominated.' };
    if (cfg.status !== 'NOMINATED') {
      return { ok: false, error: 'Lot must be in NOMINATED state to start bidding.' };
    }
    this.timerEndsAt = Date.now() + cfg.timerSeconds * 1000;
    this.pausedRemainingMs = 0;
    this.db.setAuctionStatus('BIDDING');
    this.broadcast();
    return { ok: true };
  }

  public pauseBidding(): ActionResult {
    const cfg = this.db.getConfig();
    if (cfg.status !== 'BIDDING') return { ok: false, error: 'Auction is not currently bidding.' };
    this.pausedRemainingMs = this.timerEndsAt ? Math.max(0, this.timerEndsAt - Date.now()) : cfg.timerSeconds * 1000;
    this.timerEndsAt = null;
    this.db.setAuctionStatus('PAUSED');
    this.broadcast();
    return { ok: true };
  }

  public resumeBidding(): ActionResult {
    const cfg = this.db.getConfig();
    if (cfg.status !== 'PAUSED') return { ok: false, error: 'Auction is not paused.' };
    const remaining = Math.max(3000, this.pausedRemainingMs);
    this.timerEndsAt = Date.now() + remaining;
    this.pausedRemainingMs = 0;
    this.db.setAuctionStatus('BIDDING');
    this.broadcast();
    return { ok: true };
  }

  public placeBid(managerId: number, amount: number): ActionResult {
    const cfg = this.db.getConfig();
    if (cfg.status !== 'BIDDING') {
      return { ok: false, error: 'Bidding is not currently open.' };
    }
    const active = this.db.getActivePlayer();
    if (!active) {
      return { ok: false, error: 'No active player on the block.' };
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      return { ok: false, error: 'Bid must be a positive whole number.' };
    }

    const manager = this.db.getManagerById(managerId);
    if (!manager) {
      return { ok: false, error: 'Manager not found.' };
    }

    const recentBids = this.db.getBidsForPlayer(active.id, 1);
    const topBid = recentBids[0] ?? null;

    if (topBid && topBid.managerId === managerId) {
      return { ok: false, error: 'You are already the highest bidder.' };
    }

    const minInc = Math.max(1, Math.min(...(cfg.bidIncrements.length > 0 ? cfg.bidIncrements : [1])));
    const minRequired = topBid ? topBid.amount + minInc : active.basePrice;
    if (amount < minRequired) {
      return { ok: false, error: `Minimum valid bid is ${minRequired}M.` };
    }

    const soldPlayers = this.db.getPlayers({ status: 'SOLD', managerId });
    const squadCount = soldPlayers.length;
    if (squadCount >= cfg.maxSquadSize) {
      return { ok: false, error: `Your squad is already full (${cfg.maxSquadSize} players).` };
    }

    const maxAllowed = this.computeMaxAllowedBid(manager.budgetRemaining, squadCount, cfg);
    if (amount > manager.budgetRemaining) {
      return { ok: false, error: `Insufficient budget (remaining: ${manager.budgetRemaining}M).` };
    }
    if (amount > maxAllowed) {
      return {
        ok: false,
        error: `Exceeds max bid (${maxAllowed}M). You must reserve funds for your remaining mandatory squad slots.`,
      };
    }

    // Record bid atomically
    this.db.recordBid(active.id, managerId, amount);

    // Anti-snipe timer check
    const now = Date.now();
    if (this.timerEndsAt !== null) {
      const remainingMs = this.timerEndsAt - now;
      if (remainingMs < cfg.antiSnipeThreshold * 1000) {
        this.timerEndsAt = now + cfg.antiSnipeReset * 1000;
      }
    }

    this.broadcast();
    return { ok: true };
  }

  public undoLastBid(): ActionResult {
    const cfg = this.db.getConfig();
    if (cfg.status !== 'BIDDING' && cfg.status !== 'PAUSED') {
      return { ok: false, error: 'No active lot to undo a bid on.' };
    }
    const active = this.db.getActivePlayer();
    if (!active) return { ok: false, error: 'No active player.' };

    const removed = this.db.deleteLatestBidForPlayer(active.id);
    if (!removed) return { ok: false, error: 'No bids to undo.' };

    // Give a breather if timer is running low
    if (cfg.status === 'BIDDING' && this.timerEndsAt !== null) {
      const now = Date.now();
      if (this.timerEndsAt - now < cfg.antiSnipeReset * 1000) {
        this.timerEndsAt = now + cfg.antiSnipeReset * 1000;
      }
    }

    this.broadcast();
    return { ok: true };
  }

  public finalizeActiveLot(): ActionResult {
    const cfg = this.db.getConfig();
    const active = this.db.getActivePlayer();
    if (!active) return { ok: false, error: 'No active player to finalize.' };
    if (cfg.status !== 'BIDDING' && cfg.status !== 'PAUSED' && cfg.status !== 'NOMINATED') {
      return { ok: false, error: 'Cannot finalize in current state.' };
    }

    this.timerEndsAt = null;
    this.pausedRemainingMs = 0;

    const topBid = this.db.getBidsForPlayer(active.id, 1)[0] ?? null;
    if (topBid) {
      const winner = this.db.getManagerById(topBid.managerId);
      if (winner) {
        this.db.updateManager(winner.id, {
          budgetRemaining: Math.max(0, winner.budgetRemaining - topBid.amount),
        });
        this.db.updatePlayerStatus(active.id, 'SOLD', topBid.amount, winner.id);
        this.db.setAuctionStatus('SOLD');
        this.lastSoldPlayerId = active.id;
        this.lastBanner = {
          player: { ...active, status: 'SOLD', soldPrice: topBid.amount, managerId: winner.id },
          playerName: active.name,
          playerOvr: active.ovr,
          playerPosition: active.position,
          status: 'SOLD',
          soldPrice: topBid.amount,
          managerName: winner.name,
          managerClub: winner.clubName,
          managerColor: winner.color,
          timestamp: Date.now(),
        };
      }
    } else {
      this.db.updatePlayerStatus(active.id, 'UNSOLD', null, null);
      this.db.setAuctionStatus('UNSOLD');
      this.lastBanner = {
        player: { ...active, status: 'UNSOLD', soldPrice: null, managerId: null },
        playerName: active.name,
        playerOvr: active.ovr,
        playerPosition: active.position,
        status: 'UNSOLD',
        soldPrice: null,
        managerName: null,
        managerClub: null,
        managerColor: null,
        timestamp: Date.now(),
      };
    }

    this.broadcast();
    return { ok: true };
  }

  public revertLastSale(): ActionResult {
    if (!this.lastSoldPlayerId) {
      return { ok: false, error: 'No recent sale available to revert.' };
    }
    const player = this.db.getPlayerById(this.lastSoldPlayerId);
    if (!player || player.status !== 'SOLD' || player.managerId === null || player.soldPrice === null) {
      return { ok: false, error: 'Last sold player is no longer in SOLD state.' };
    }
    const mgr = this.db.getManagerById(player.managerId);
    if (mgr) {
      this.db.updateManager(mgr.id, { budgetRemaining: mgr.budgetRemaining + player.soldPrice });
    }
    this.db.clearBidsForPlayer(player.id);
    this.db.updatePlayerStatus(player.id, 'QUEUED', null, null);
    this.db.setAuctionStatus('LOBBY');
    this.lastSoldPlayerId = null;
    this.lastBanner = null;
    this.broadcast();
    return { ok: true };
  }

  public completeAuction(): ActionResult {
    const active = this.db.getActivePlayer();
    if (active) {
      this.db.clearBidsForPlayer(active.id);
      this.db.updatePlayerStatus(active.id, 'QUEUED', null, null);
    }
    this.timerEndsAt = null;
    this.pausedRemainingMs = 0;
    this.db.setAuctionStatus('COMPLETED');
    this.broadcast();
    return { ok: true };
  }

  public reopenLobby(): ActionResult {
    this.timerEndsAt = null;
    this.pausedRemainingMs = 0;
    this.db.setAuctionStatus('LOBBY');
    this.broadcast();
    return { ok: true };
  }
}
