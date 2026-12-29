import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  AuctionConfig,
  AuctionStatus,
  BidRecord,
  ManagerRow,
  Player,
  PlayerStatus,
  getPositionGroup,
} from './types.js';

const DEFAULT_MANAGER_COLORS = [
  '#10b981', // emerald
  '#3b82f6', // blue
  '#f59e0b', // amber
  '#ef4444', // red
  '#a855f7', // purple
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
  '#84cc16', // lime
  '#6366f1', // indigo
];

export class AuctionDB {
  public db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaults();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS auction_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL DEFAULT 'FC27 Tournament Auction',
        starting_budget INTEGER NOT NULL DEFAULT 500,
        min_squad_size INTEGER NOT NULL DEFAULT 16,
        max_squad_size INTEGER NOT NULL DEFAULT 22,
        min_base_price INTEGER NOT NULL DEFAULT 5,
        timer_seconds INTEGER NOT NULL DEFAULT 15,
        anti_snipe_threshold INTEGER NOT NULL DEFAULT 5,
        anti_snipe_reset INTEGER NOT NULL DEFAULT 8,
        bid_increments_json TEXT NOT NULL DEFAULT '[1, 2, 5, 10]',
        host_pin TEXT NOT NULL DEFAULT 'm0st@k!m',
        status TEXT NOT NULL DEFAULT 'LOBBY'
      );

      CREATE TABLE IF NOT EXISTS managers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        club_name TEXT NOT NULL,
        color TEXT NOT NULL,
        pin TEXT NOT NULL,
        budget_remaining INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ea_player_id TEXT,
        name TEXT NOT NULL,
        position TEXT NOT NULL,
        alternate_positions TEXT NOT NULL DEFAULT '',
        ovr INTEGER NOT NULL,
        real_club TEXT NOT NULL DEFAULT '',
        league TEXT NOT NULL DEFAULT '',
        nationality TEXT NOT NULL DEFAULT '',
        gender TEXT NOT NULL DEFAULT 'Men''s Football',
        tier TEXT NOT NULL DEFAULT 'Core',
        base_price INTEGER NOT NULL DEFAULT 5,
        pace INTEGER NOT NULL DEFAULT 70,
        shooting INTEGER NOT NULL DEFAULT 70,
        passing INTEGER NOT NULL DEFAULT 70,
        dribbling INTEGER NOT NULL DEFAULT 70,
        defending INTEGER NOT NULL DEFAULT 70,
        physicality INTEGER NOT NULL DEFAULT 70,
        skill_moves INTEGER NOT NULL DEFAULT 3,
        weak_foot INTEGER NOT NULL DEFAULT 3,
        preferred_foot TEXT NOT NULL DEFAULT 'Right',
        playstyles TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'QUEUED',
        sold_price INTEGER,
        manager_id INTEGER REFERENCES managers(id) ON DELETE SET NULL,
        transferred_in_game INTEGER NOT NULL DEFAULT 0,
        image_url TEXT
      );

      CREATE TABLE IF NOT EXISTS bids (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        manager_id INTEGER NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_players_status ON players(status);
      CREATE INDEX IF NOT EXISTS idx_players_manager ON players(manager_id);
      CREATE INDEX IF NOT EXISTS idx_bids_player ON bids(player_id);

      CREATE TABLE IF NOT EXISTS asset_cache (
        cache_key TEXT PRIMARY KEY,
        url TEXT
      );
    `);
    // Safe migration for existing DBs created before image_url existed
    const cols = this.db.prepare('PRAGMA table_info(players)').all() as { name: string }[];
    if (!cols.some((c) => c.name === 'image_url')) {
      this.db.exec('ALTER TABLE players ADD COLUMN image_url TEXT');
    }
  }

  private seedDefaults() {
    const cfg = this.db.prepare('SELECT id FROM auction_config WHERE id = 1').get();
    if (!cfg) {
      const initialHostPin = process.env.HOST_PIN || 'm0st@k!m';
      this.db
        .prepare(
          `INSERT INTO auction_config (id, name, starting_budget, min_squad_size, max_squad_size, min_base_price, timer_seconds, anti_snipe_threshold, anti_snipe_reset, bid_increments_json, host_pin, status)
           VALUES (1, 'FC27 Champions Auction', 500, 16, 22, 5, 15, 5, 8, '[1, 2, 5, 10]', ?, 'LOBBY')`
        )
        .run(initialHostPin);
    }

    const mgrCount = this.db.prepare('SELECT COUNT(*) as cnt FROM managers').get() as { cnt: number };
    if (mgrCount.cnt === 0) {
      const startingBudget = this.getConfig().startingBudget;
      const insertMgr = this.db.prepare(
        'INSERT INTO managers (name, club_name, color, pin, budget_remaining) VALUES (?, ?, ?, ?, ?)'
      );
      for (let i = 1; i <= 8; i++) {
        insertMgr.run(
          `Manager ${i}`,
          `Club ${i}`,
          DEFAULT_MANAGER_COLORS[(i - 1) % DEFAULT_MANAGER_COLORS.length],
          `${1000 + i}`,
          startingBudget
        );
      }
    }
  }

  public getConfig(): AuctionConfig {
    const row = this.db.prepare('SELECT * FROM auction_config WHERE id = 1').get() as Record<string, unknown>;
    return {
      id: Number(row.id),
      name: String(row.name),
      startingBudget: Number(row.starting_budget),
      minSquadSize: Number(row.min_squad_size),
      maxSquadSize: Number(row.max_squad_size),
      minBasePrice: Number(row.min_base_price),
      timerSeconds: Number(row.timer_seconds),
      antiSnipeThreshold: Number(row.anti_snipe_threshold),
      antiSnipeReset: Number(row.anti_snipe_reset),
      bidIncrements: JSON.parse(String(row.bid_increments_json)) as number[],
      hostPin: String(row.host_pin),
      status: String(row.status) as AuctionStatus,
    };
  }

  public updateConfig(patch: Partial<AuctionConfig>): AuctionConfig {
    const cur = this.getConfig();
    const next: AuctionConfig = {
      id: cur.id,
      name: patch.name !== undefined ? patch.name : cur.name,
      startingBudget: patch.startingBudget !== undefined ? patch.startingBudget : cur.startingBudget,
      minSquadSize: patch.minSquadSize !== undefined ? patch.minSquadSize : cur.minSquadSize,
      maxSquadSize: patch.maxSquadSize !== undefined ? patch.maxSquadSize : cur.maxSquadSize,
      minBasePrice: patch.minBasePrice !== undefined ? patch.minBasePrice : cur.minBasePrice,
      timerSeconds: patch.timerSeconds !== undefined ? patch.timerSeconds : cur.timerSeconds,
      antiSnipeThreshold:
        patch.antiSnipeThreshold !== undefined ? patch.antiSnipeThreshold : cur.antiSnipeThreshold,
      antiSnipeReset: patch.antiSnipeReset !== undefined ? patch.antiSnipeReset : cur.antiSnipeReset,
      bidIncrements: patch.bidIncrements !== undefined ? patch.bidIncrements : cur.bidIncrements,
      hostPin: patch.hostPin !== undefined ? patch.hostPin : cur.hostPin,
      status: patch.status !== undefined ? patch.status : cur.status,
    };
    this.db
      .prepare(
        `UPDATE auction_config SET
          name = ?,
          starting_budget = ?,
          min_squad_size = ?,
          max_squad_size = ?,
          min_base_price = ?,
          timer_seconds = ?,
          anti_snipe_threshold = ?,
          anti_snipe_reset = ?,
          bid_increments_json = ?,
          host_pin = ?,
          status = ?
        WHERE id = 1`
      )
      .run(
        next.name,
        next.startingBudget,
        next.minSquadSize,
        next.maxSquadSize,
        next.minBasePrice,
        next.timerSeconds,
        next.antiSnipeThreshold,
        next.antiSnipeReset,
        JSON.stringify(next.bidIncrements),
        next.hostPin,
        next.status
      );

    // If startingBudget changed while in LOBBY and no players sold yet, sync manager budgets
    if (patch.startingBudget !== undefined && patch.startingBudget !== cur.startingBudget) {
      const soldCount = (this.db.prepare("SELECT COUNT(*) as c FROM players WHERE status = 'SOLD'").get() as { c: number }).c;
      if (soldCount === 0) {
        this.db.prepare('UPDATE managers SET budget_remaining = ?').run(next.startingBudget);
      }
    }

    return this.getConfig();
  }

  public setAuctionStatus(status: AuctionStatus) {
    this.db.prepare('UPDATE auction_config SET status = ? WHERE id = 1').run(status);
  }

  public getManagers(): ManagerRow[] {
    const rows = this.db.prepare('SELECT * FROM managers ORDER BY id ASC').all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      clubName: String(r.club_name),
      color: String(r.color),
      pin: String(r.pin),
      budgetRemaining: Number(r.budget_remaining),
    }));
  }

  public getManagerById(id: number): ManagerRow | null {
    const r = this.db.prepare('SELECT * FROM managers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: Number(r.id),
      name: String(r.name),
      clubName: String(r.club_name),
      color: String(r.color),
      pin: String(r.pin),
      budgetRemaining: Number(r.budget_remaining),
    };
  }

  public createManager(name: string, clubName: string, pin: string, color?: string): ManagerRow {
    const cfg = this.getConfig();
    const existingCount = this.getManagers().length;
    const chosenColor = color || DEFAULT_MANAGER_COLORS[existingCount % DEFAULT_MANAGER_COLORS.length];
    const res = this.db
      .prepare('INSERT INTO managers (name, club_name, color, pin, budget_remaining) VALUES (?, ?, ?, ?, ?)')
      .run(name.trim(), clubName.trim(), chosenColor, pin.trim(), cfg.startingBudget);
    return this.getManagerById(Number(res.lastInsertRowid))!;
  }

  public updateManager(
    id: number,
    patch: { name?: string; clubName?: string; color?: string; pin?: string; budgetRemaining?: number }
  ): ManagerRow | null {
    const cur = this.getManagerById(id);
    if (!cur) return null;
    this.db
      .prepare('UPDATE managers SET name = ?, club_name = ?, color = ?, pin = ?, budget_remaining = ? WHERE id = ?')
      .run(
        patch.name !== undefined ? patch.name.trim() : cur.name,
        patch.clubName !== undefined ? patch.clubName.trim() : cur.clubName,
        patch.color !== undefined ? patch.color : cur.color,
        patch.pin !== undefined ? patch.pin.trim() : cur.pin,
        patch.budgetRemaining !== undefined ? patch.budgetRemaining : cur.budgetRemaining,
        id
      );
    return this.getManagerById(id);
  }

  public deleteManager(id: number): boolean {
    const soldTo = (
      this.db.prepare("SELECT COUNT(*) as c FROM players WHERE manager_id = ? AND status = 'SOLD'").get(id) as { c: number }
    ).c;
    if (soldTo > 0) return false;
    this.db.prepare('DELETE FROM managers WHERE id = ?').run(id);
    return true;
  }

  private mapPlayerRow(r: Record<string, unknown>): Player {
    const position = String(r.position);
    return {
      id: Number(r.id),
      eaPlayerId: r.ea_player_id ? String(r.ea_player_id) : null,
      name: String(r.name),
      position,
      posGroup: getPositionGroup(position),
      alternatePositions: String(r.alternate_positions ?? ''),
      ovr: Number(r.ovr),
      realClub: String(r.real_club ?? ''),
      league: String(r.league ?? ''),
      nationality: String(r.nationality ?? ''),
      gender: String(r.gender ?? "Men's Football"),
      tier: String(r.tier ?? 'Core'),
      basePrice: Number(r.base_price),
      pace: Number(r.pace ?? 70),
      shooting: Number(r.shooting ?? 70),
      passing: Number(r.passing ?? 70),
      dribbling: Number(r.dribbling ?? 70),
      defending: Number(r.defending ?? 70),
      physicality: Number(r.physicality ?? 70),
      skillMoves: Number(r.skill_moves ?? 3),
      weakFoot: Number(r.weak_foot ?? 3),
      preferredFoot: String(r.preferred_foot ?? 'Right'),
      playstyles: String(r.playstyles ?? ''),
      status: String(r.status) as PlayerStatus,
      soldPrice: r.sold_price !== null && r.sold_price !== undefined ? Number(r.sold_price) : null,
      managerId: r.manager_id !== null && r.manager_id !== undefined ? Number(r.manager_id) : null,
      transferredInGame: Boolean(r.transferred_in_game),
      imageUrl: r.image_url ? String(r.image_url) : null,
    };
  }

  public getPlayers(filter?: { status?: PlayerStatus; managerId?: number; tier?: string }): Player[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filter?.status) {
      clauses.push('status = ?');
      params.push(filter.status);
    }
    if (filter?.managerId !== undefined) {
      clauses.push('manager_id = ?');
      params.push(filter.managerId);
    }
    if (filter?.tier) {
      clauses.push('tier = ?');
      params.push(filter.tier);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM players ${where} ORDER BY ovr DESC, name ASC`)
      .all(...params) as Record<string, unknown>[];
    return rows.map((r) => this.mapPlayerRow(r));
  }

  public getPlayerById(id: number): Player | null {
    const r = this.db.prepare('SELECT * FROM players WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return r ? this.mapPlayerRow(r) : null;
  }

  public getActivePlayer(): Player | null {
    const r = this.db.prepare("SELECT * FROM players WHERE status = 'ACTIVE' LIMIT 1").get() as
      | Record<string, unknown>
      | undefined;
    return r ? this.mapPlayerRow(r) : null;
  }

  public insertPlayers(
    players: Omit<Player, 'id' | 'posGroup' | 'status' | 'soldPrice' | 'managerId' | 'transferredInGame'>[],
    replaceExisting: boolean
  ): number {
    this.db.exec('BEGIN TRANSACTION');
    try {
      const existingEaIds = new Set<string>();
      const existingNameKeys = new Set<string>();

      if (replaceExisting) {
        this.db.exec('DELETE FROM bids');
        this.db.exec('DELETE FROM players');
        const cfg = this.getConfig();
        this.db.prepare('UPDATE managers SET budget_remaining = ?').run(cfg.startingBudget);
        this.db.prepare("UPDATE auction_config SET status = 'LOBBY' WHERE id = 1").run();
      } else {
        const existingRows = this.db
          .prepare('SELECT ea_player_id, name, real_club FROM players')
          .all() as { ea_player_id: string | null; name: string; real_club: string }[];
        for (const r of existingRows) {
          if (r.ea_player_id) existingEaIds.add(String(r.ea_player_id));
          existingNameKeys.add(`${String(r.name).trim().toLowerCase()}|${String(r.real_club ?? '').trim().toLowerCase()}`);
        }
      }

      const stmt = this.db.prepare(`
        INSERT INTO players (
          ea_player_id, name, position, alternate_positions, ovr, real_club, league, nationality,
          gender, tier, base_price, pace, shooting, passing, dribbling, defending, physicality,
          skill_moves, weak_foot, preferred_foot, playstyles, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED')
      `);

      let inserted = 0;
      for (const p of players) {
        const eaId = p.eaPlayerId ? String(p.eaPlayerId) : null;
        const nameKey = `${p.name.trim().toLowerCase()}|${p.realClub.trim().toLowerCase()}`;
        if ((eaId && existingEaIds.has(eaId)) || existingNameKeys.has(nameKey)) {
          continue;
        }
        if (eaId) existingEaIds.add(eaId);
        existingNameKeys.add(nameKey);

        stmt.run(
          eaId,
          p.name,
          p.position,
          p.alternatePositions,
          p.ovr,
          p.realClub,
          p.league,
          p.nationality,
          p.gender,
          p.tier,
          p.basePrice,
          p.pace,
          p.shooting,
          p.passing,
          p.dribbling,
          p.defending,
          p.physicality,
          p.skillMoves,
          p.weakFoot,
          p.preferredFoot,
          p.playstyles
        );
        inserted++;
      }
      this.db.exec('COMMIT');
      return inserted;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** Removes duplicate player rows, always preserving SOLD / ACTIVE rows first */
  public deduplicatePlayers(): number {
    const rows = this.db
      .prepare(
        `SELECT id, ea_player_id, name, real_club, status FROM players
         ORDER BY CASE status WHEN 'SOLD' THEN 1 WHEN 'ACTIVE' THEN 2 WHEN 'QUEUED' THEN 3 ELSE 4 END, id ASC`
      )
      .all() as { id: number; ea_player_id: string | null; name: string; real_club: string; status: string }[];

    const seenEaIds = new Set<string>();
    const seenNameKeys = new Set<string>();
    const idsToDelete: number[] = [];

    for (const r of rows) {
      const eaId = r.ea_player_id ? String(r.ea_player_id) : null;
      const nameKey = `${String(r.name).trim().toLowerCase()}|${String(r.real_club ?? '').trim().toLowerCase()}`;
      const isDup = (eaId !== null && seenEaIds.has(eaId)) || seenNameKeys.has(nameKey);
      if (isDup && r.status !== 'SOLD' && r.status !== 'ACTIVE') {
        idsToDelete.push(r.id);
      } else {
        if (eaId) seenEaIds.add(eaId);
        seenNameKeys.add(nameKey);
      }
    }

    if (idsToDelete.length === 0) return 0;
    this.db.exec('BEGIN TRANSACTION');
    try {
      const del = this.db.prepare('DELETE FROM players WHERE id = ?');
      for (const id of idsToDelete) del.run(id);
      this.db.exec('COMMIT');
      return idsToDelete.length;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public updatePlayerStatus(
    id: number,
    status: PlayerStatus,
    soldPrice: number | null = null,
    managerId: number | null = null
  ) {
    this.db
      .prepare('UPDATE players SET status = ?, sold_price = ?, manager_id = ? WHERE id = ?')
      .run(status, soldPrice, managerId, id);
  }

  public deletePlayer(id: number): boolean {
    const p = this.getPlayerById(id);
    if (!p || p.status === 'ACTIVE' || p.status === 'SOLD') return false;
    this.db.prepare('DELETE FROM players WHERE id = ?').run(id);
    return true;
  }

  public setPlayerTransferred(id: number, transferred: boolean): Player | null {
    this.db.prepare('UPDATE players SET transferred_in_game = ? WHERE id = ?').run(transferred ? 1 : 0, id);
    return this.getPlayerById(id);
  }

  public setPlayerImageUrl(id: number, imageUrl: string | null) {
    this.db.prepare('UPDATE players SET image_url = ? WHERE id = ?').run(imageUrl, id);
  }

  public getCachedAsset(key: string): string | undefined {
    const row = this.db.prepare('SELECT url FROM asset_cache WHERE cache_key = ?').get(key) as
      | { url: string | null }
      | undefined;
    if (!row) return undefined;
    return row.url ?? '';
  }

  public setCachedAsset(key: string, url: string | null) {
    this.db
      .prepare('INSERT OR REPLACE INTO asset_cache (cache_key, url) VALUES (?, ?)')
      .run(key, url ?? '');
  }

  public recordBid(playerId: number, managerId: number, amount: number): BidRecord {
    const now = Date.now();
    const res = this.db
      .prepare('INSERT INTO bids (player_id, manager_id, amount, created_at) VALUES (?, ?, ?, ?)')
      .run(playerId, managerId, amount, now);
    const mgr = this.getManagerById(managerId)!;
    return {
      id: Number(res.lastInsertRowid),
      playerId,
      managerId,
      managerName: mgr.name,
      managerColor: mgr.color,
      amount,
      createdAt: now,
    };
  }

  public getBidsForPlayer(playerId: number, limit = 15): BidRecord[] {
    const rows = this.db
      .prepare(
        `SELECT b.id, b.player_id, b.manager_id, b.amount, b.created_at, m.name as manager_name, m.color as manager_color
         FROM bids b
         JOIN managers m ON m.id = b.manager_id
         WHERE b.player_id = ?
         ORDER BY b.id DESC
         LIMIT ?`
      )
      .all(playerId, limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: Number(r.id),
      playerId: Number(r.player_id),
      managerId: Number(r.manager_id),
      managerName: String(r.manager_name),
      managerColor: String(r.manager_color),
      amount: Number(r.amount),
      createdAt: Number(r.created_at),
    }));
  }

  public deleteLatestBidForPlayer(playerId: number): boolean {
    const latest = this.db
      .prepare('SELECT id FROM bids WHERE player_id = ? ORDER BY id DESC LIMIT 1')
      .get(playerId) as { id: number } | undefined;
    if (!latest) return false;
    this.db.prepare('DELETE FROM bids WHERE id = ?').run(latest.id);
    return true;
  }

  public clearBidsForPlayer(playerId: number) {
    this.db.prepare('DELETE FROM bids WHERE player_id = ?').run(playerId);
  }

  public requeueUnsoldPlayers(discountPercent = 0): number {
    const unsold = this.getPlayers({ status: 'UNSOLD' });
    const cfg = this.getConfig();
    this.db.exec('BEGIN TRANSACTION');
    try {
      const stmt = this.db.prepare(
        "UPDATE players SET status = 'QUEUED', base_price = ?, sold_price = NULL, manager_id = NULL WHERE id = ?"
      );
      for (const p of unsold) {
        const reduced =
          discountPercent > 0
            ? Math.max(cfg.minBasePrice, Math.floor((p.basePrice * (100 - discountPercent)) / 100))
            : p.basePrice;
        stmt.run(reduced, p.id);
      }
      this.db.exec('COMMIT');
      return unsold.length;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public resetAuctionProgress() {
    const cfg = this.getConfig();
    this.db.exec('BEGIN TRANSACTION');
    try {
      this.db.exec('DELETE FROM bids');
      this.db.exec(
        "UPDATE players SET status = 'QUEUED', sold_price = NULL, manager_id = NULL, transferred_in_game = 0"
      );
      this.db.prepare('UPDATE managers SET budget_remaining = ?').run(cfg.startingBudget);
      this.db.prepare("UPDATE auction_config SET status = 'LOBBY' WHERE id = 1").run();
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public exportBackup() {
    const config = this.db.prepare('SELECT * FROM auction_config WHERE id = 1').get();
    const managers = this.db.prepare('SELECT * FROM managers ORDER BY id ASC').all();
    const players = this.db.prepare('SELECT * FROM players ORDER BY id ASC').all();
    const bids = this.db.prepare('SELECT * FROM bids ORDER BY id ASC').all();
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      config,
      managers,
      players,
      bids,
    };
  }

  public restoreBackup(backup: {
    config?: Record<string, unknown>;
    managers?: Record<string, unknown>[];
    players?: Record<string, unknown>[];
    bids?: Record<string, unknown>[];
  }) {
    if (!backup || !backup.config || !Array.isArray(backup.managers) || !Array.isArray(backup.players)) {
      throw new Error('Invalid backup file format.');
    }

    this.db.exec('PRAGMA foreign_keys = OFF;');
    this.db.exec('BEGIN TRANSACTION');
    try {
      this.db.exec('DELETE FROM bids');
      this.db.exec('DELETE FROM players');
      this.db.exec('DELETE FROM managers');

      const c = backup.config;
      const safeStatus = String(c.status ?? 'LOBBY') === 'BIDDING' ? 'PAUSED' : String(c.status ?? 'LOBBY');
      this.db
        .prepare(
          `UPDATE auction_config SET
            name = ?, starting_budget = ?, min_squad_size = ?, max_squad_size = ?,
            min_base_price = ?, timer_seconds = ?, anti_snipe_threshold = ?, anti_snipe_reset = ?,
            bid_increments_json = ?, host_pin = ?, status = ?
           WHERE id = 1`
        )
        .run(
          String(c.name ?? 'FC27 Champions Auction'),
          Number(c.starting_budget ?? 500),
          Number(c.min_squad_size ?? 16),
          Number(c.max_squad_size ?? 22),
          Number(c.min_base_price ?? 5),
          Number(c.timer_seconds ?? 15),
          Number(c.anti_snipe_threshold ?? 5),
          Number(c.anti_snipe_reset ?? 8),
          String(c.bid_increments_json ?? '[1, 2, 5, 10]'),
          String(c.host_pin ?? 'm0st@k!m'),
          safeStatus
        );

      const insMgr = this.db.prepare(
        'INSERT INTO managers (id, name, club_name, color, pin, budget_remaining) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const m of backup.managers) {
        insMgr.run(
          Number(m.id),
          String(m.name),
          String(m.club_name),
          String(m.color),
          String(m.pin),
          Number(m.budget_remaining)
        );
      }

      const insPlayer = this.db.prepare(`
        INSERT INTO players (
          id, ea_player_id, name, position, alternate_positions, ovr, real_club, league, nationality,
          gender, tier, base_price, pace, shooting, passing, dribbling, defending, physicality,
          skill_moves, weak_foot, preferred_foot, playstyles, status, sold_price, manager_id,
          transferred_in_game, image_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of backup.players) {
        insPlayer.run(
          Number(p.id),
          p.ea_player_id ? String(p.ea_player_id) : null,
          String(p.name),
          String(p.position),
          String(p.alternate_positions ?? ''),
          Number(p.ovr),
          String(p.real_club ?? ''),
          String(p.league ?? ''),
          String(p.nationality ?? ''),
          String(p.gender ?? "Men's Football"),
          String(p.tier ?? 'Core'),
          Number(p.base_price ?? 5),
          Number(p.pace ?? 70),
          Number(p.shooting ?? 70),
          Number(p.passing ?? 70),
          Number(p.dribbling ?? 70),
          Number(p.defending ?? 70),
          Number(p.physicality ?? 70),
          Number(p.skill_moves ?? 3),
          Number(p.weak_foot ?? 3),
          String(p.preferred_foot ?? 'Right'),
          String(p.playstyles ?? ''),
          String(p.status ?? 'QUEUED'),
          p.sold_price !== null && p.sold_price !== undefined ? Number(p.sold_price) : null,
          p.manager_id !== null && p.manager_id !== undefined ? Number(p.manager_id) : null,
          Number(p.transferred_in_game ?? 0),
          p.image_url ? String(p.image_url) : null
        );
      }

      if (Array.isArray(backup.bids)) {
        const insBid = this.db.prepare(
          'INSERT INTO bids (id, player_id, manager_id, amount, created_at) VALUES (?, ?, ?, ?, ?)'
        );
        for (const b of backup.bids) {
          insBid.run(
            Number(b.id),
            Number(b.player_id),
            Number(b.manager_id),
            Number(b.amount),
            Number(b.created_at)
          );
        }
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    } finally {
      this.db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  public close() {
    this.db.close();
  }
}
