export type AuctionStatus =
  | 'LOBBY'
  | 'NOMINATED'
  | 'BIDDING'
  | 'PAUSED'
  | 'SOLD'
  | 'UNSOLD'
  | 'COMPLETED';

export type PlayerStatus = 'QUEUED' | 'ACTIVE' | 'SOLD' | 'UNSOLD';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface AuctionConfig {
  id: number;
  name: string;
  startingBudget: number;
  minSquadSize: number;
  maxSquadSize: number;
  minBasePrice: number;
  timerSeconds: number;
  antiSnipeThreshold: number;
  antiSnipeReset: number;
  bidIncrements: number[];
  hostPin: string;
  status: AuctionStatus;
}

export interface ManagerRow {
  id: number;
  name: string;
  clubName: string;
  color: string;
  pin: string;
  budgetRemaining: number;
}

export interface ManagerPublic {
  id: number;
  name: string;
  clubName: string;
  color: string;
  budgetRemaining: number;
  isConnected: boolean;
  squadCount: number;
  maxAllowedBid: number;
  posCounts: Record<PositionGroup, number>;
}

export interface Player {
  id: number;
  eaPlayerId: string | null;
  name: string;
  position: string;
  posGroup: PositionGroup;
  alternatePositions: string;
  ovr: number;
  realClub: string;
  league: string;
  nationality: string;
  gender: string;
  tier: string;
  basePrice: number;
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physicality: number;
  skillMoves: number;
  weakFoot: number;
  preferredFoot: string;
  playstyles: string;
  status: PlayerStatus;
  soldPrice: number | null;
  managerId: number | null;
  transferredInGame: boolean;
  imageUrl?: string | null;
}

export interface BidRecord {
  id: number;
  playerId: number;
  managerId: number;
  managerName: string;
  managerColor: string;
  amount: number;
  createdAt: number;
}

export interface LastSaleBanner {
  player: Player;
  playerName: string;
  playerOvr: number;
  playerPosition: string;
  status: 'SOLD' | 'UNSOLD';
  soldPrice: number | null;
  managerName: string | null;
  managerClub: string | null;
  managerColor: string | null;
  timestamp: number;
}

export interface AuctionStateSnapshot {
  config: Omit<AuctionConfig, 'hostPin'>;
  managers: ManagerPublic[];
  activePlayer: Player | null;
  currentBid: number;
  currentBidderId: number | null;
  currentBidderName: string | null;
  currentBidderColor: string | null;
  recentBids: BidRecord[];
  timerEndsAt: number | null;
  timerRemainingMs: number;
  serverTime: number;
  stats: {
    totalPlayers: number;
    queuedCount: number;
    soldCount: number;
    unsoldCount: number;
    tiers: Record<string, number>;
  };
  lastBanner: LastSaleBanner | null;
}

export interface SmartImportOptions {
  gender: "Men's Football" | "Women's Football" | 'ALL';
  minOvr: number;
  maxOvr: number;
  leagues: string[];
  maxPlayers: number;
  replaceExisting: boolean;
}

export function getPositionGroup(pos: string): PositionGroup {
  const p = pos.trim().toUpperCase();
  if (p === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'DEF'].includes(p)) return 'DEF';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM', 'MID'].includes(p)) return 'MID';
  return 'FWD';
}
