import { Player } from '../types';

export type SpecialtyFilter =
  | 'ALL'
  | 'FASTEST'
  | 'BEST_DEFENDERS'
  | 'BEST_DRIBBLERS'
  | 'BEST_FINISHERS'
  | 'BEST_PLAYMAKERS'
  | 'PHYSICAL_BEASTS'
  | 'BEST_GK';

export const SPECIALTY_OPTIONS: { id: SpecialtyFilter; label: string; badgeIcon: string }[] = [
  { id: 'ALL', label: 'All Styles (By OVR)', badgeIcon: '' },
  { id: 'FASTEST', label: '⚡ Fastest Players (PAC + PlayStyles)', badgeIcon: '⚡' },
  { id: 'BEST_DEFENDERS', label: '🛡️ Best Defenders (DEF/PHY + PlayStyles)', badgeIcon: '🛡️' },
  { id: 'BEST_DRIBBLERS', label: '🪄 Best Dribblers (DRI/SM + PlayStyles)', badgeIcon: '🪄' },
  { id: 'BEST_FINISHERS', label: '🎯 Best Finishers (SHO/WF + PlayStyles)', badgeIcon: '🎯' },
  { id: 'BEST_PLAYMAKERS', label: '🧠 Best Playmakers (PAS + PlayStyles)', badgeIcon: '🧠' },
  { id: 'PHYSICAL_BEASTS', label: '💪 Physical Beasts (PHY + PlayStyles)', badgeIcon: '💪' },
  { id: 'BEST_GK', label: '🧤 Best Goalkeepers (GK + PlayStyles)', badgeIcon: '🧤' },
];

function parsePlaystyles(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function playstyleBonus(playstyles: string[], weights: Record<string, number>): number {
  let bonus = 0;
  for (const ps of playstyles) {
    const isPlus = ps.endsWith('+');
    const base = isPlus ? ps.slice(0, -1).trim() : ps;
    const w = weights[base];
    if (w) {
      bonus += isPlus ? w : w * 0.45;
    }
  }
  return bonus;
}

export function scorePlayerSpecialty(player: Player, specialty: SpecialtyFilter): number {
  if (specialty === 'ALL') return player.ovr;
  const ps = parsePlaystyles(player.playstyles);

  switch (specialty) {
    case 'FASTEST': {
      if (player.posGroup === 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        'quick step': 6,
        rapid: 6,
        relentless: 2.5,
        technical: 2,
      });
      return Math.round((player.pace + bonus) * 10) / 10;
    }
    case 'BEST_DEFENDERS': {
      if (player.posGroup === 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        anticipate: 6,
        intercept: 6,
        bruiser: 5,
        jockey: 5,
        'slide tackle': 4,
        block: 4,
        aerial: 4,
        'aerial fortress': 5,
      });
      const baseStat = player.defending * 0.72 + player.physicality * 0.28;
      return Math.round((baseStat + bonus) * 10) / 10;
    }
    case 'BEST_DRIBBLERS': {
      if (player.posGroup === 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        technical: 6,
        trickster: 5,
        'first touch': 5,
        rapid: 4,
        'press proven': 4,
        flair: 3,
        inventive: 3,
        gamechanger: 2.5,
      });
      const smBonus = Math.max(0, player.skillMoves - 3) * 3;
      return Math.round((player.dribbling + smBonus + bonus) * 10) / 10;
    }
    case 'BEST_FINISHERS': {
      if (player.posGroup === 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        'finesse shot': 6,
        'low driven shot': 5.5,
        'power shot': 5,
        'chip shot': 3.5,
        trivela: 4,
        acrobatic: 3.5,
        'precision header': 3.5,
        'dead ball': 3,
      });
      const wfBonus = Math.max(0, player.weakFoot - 3) * 2;
      return Math.round((player.shooting + wfBonus + bonus) * 10) / 10;
    }
    case 'BEST_PLAYMAKERS': {
      if (player.posGroup === 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        'incisive pass': 6,
        'tiki taka': 6,
        'pinged pass': 5,
        'long ball pass': 5,
        'whipped pass': 4.5,
        'dead ball': 3.5,
        inventive: 3,
      });
      return Math.round((player.passing + bonus) * 10) / 10;
    }
    case 'PHYSICAL_BEASTS': {
      if (player.posGroup === 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        bruiser: 6,
        enforcer: 6,
        aerial: 5.5,
        'aerial fortress': 5.5,
        relentless: 5,
        'press proven': 4,
        'power header': 4,
      });
      return Math.round((player.physicality + bonus) * 10) / 10;
    }
    case 'BEST_GK': {
      if (player.posGroup !== 'GK') return -1;
      const bonus = playstyleBonus(ps, {
        'far reach': 5,
        footwork: 5,
        'rush out': 5,
        'cross claimer': 4,
        deflector: 4,
        'far throw': 3,
      });
      return Math.round((player.ovr + bonus) * 10) / 10;
    }
    default:
      return player.ovr;
  }
}
