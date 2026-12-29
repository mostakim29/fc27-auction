import { AuctionDB } from './db.js';

export interface PlayerAssets {
  imageUrl: string | null;
  clubBadgeUrl: string | null;
  leagueBadgeUrl: string | null;
}

const inFlightPlayer = new Map<number, Promise<PlayerAssets>>();
const inFlightClub = new Map<string, Promise<{ badge: string | null; idLeague: string | null }>>();
const inFlightLeague = new Map<string, Promise<string | null>>();

const NOT_FOUND_SENTINEL = '__NONE__';

// Direct mapping of EA FC27 league names to TheSportsDB league IDs for instant badge lookup
const LEAGUE_ID_MAP: Record<string, string> = {
  'premier league': '4328',
  'laliga ea sports': '4335',
  'serie a enilive': '4332',
  'serie a': '4332',
  bundesliga: '4331',
  "ligue 1 mcdonald's": '4334',
  'ligue 1': '4334',
  'roshn saudi league': '4668',
  'saudi pro league': '4668',
  'major league soccer': '4346',
  mls: '4346',
  'liga portugal': '4344',
  eredivisie: '4337',
  'efl championship': '4329',
  'trendyol süper lig': '4339',
  'süper lig': '4339',
  'barclays wsl': '4849',
  'scottish premiership': '4330',
  'belgian pro league': '4338',
  '1a pro league': '4338',
  'liga f': '4870',
  'google pixel frauen-bundesliga': '4852',
  'arkema première ligue': '4851',
  nwsl: '4521',
};

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function cleanClubVariants(club: string): string[] {
  const base = stripAccents(club).trim();
  const variants = [base];
  const stripped = base
    .replace(/^(FC|CF|SC|AC|AS|AFC|RC|RCD|CA|CD|UD|SD|SS|US|VfL|VfB|TSG|RB|1\.\s*FC)\s+/i, '')
    .replace(/\s+(FC|CF|SC|AC|Utd|United)$/i, '')
    .trim();
  if (stripped && stripped.toLowerCase() !== base.toLowerCase()) {
    variants.push(stripped);
  }
  return variants;
}

async function fetchFromTheSportsDBPlayer(name: string): Promise<string | null> {
  const query = encodeURIComponent(stripAccents(name));
  const url = `https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${query}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      player?: Array<{
        strSport?: string;
        strCutout?: string | null;
        strRender?: string | null;
        strThumb?: string | null;
      }> | null;
    };
    if (!data.player || data.player.length === 0) return null;
    const soccer = data.player.find((p) => (p.strSport || '').toLowerCase() === 'soccer') ?? data.player[0];
    return soccer.strCutout || soccer.strRender || soccer.strThumb || null;
  } catch {
    return null;
  }
}

async function fetchFromWikipedia(name: string): Promise<string | null> {
  const title = encodeURIComponent(name.replace(/\s+/g, '_'));
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${title}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FC27AuctionApp/1.0 (local tournament)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { thumbnail?: { source?: string } };
    return data.thumbnail?.source ?? null;
  } catch {
    return null;
  }
}

async function resolveClubBadge(
  db: AuctionDB,
  clubName: string
): Promise<{ badge: string | null; idLeague: string | null }> {
  const clean = clubName.trim();
  if (!clean) return { badge: null, idLeague: null };

  const cacheKey = `club:${clean.toLowerCase()}`;
  const leagueIdCacheKey = `club_league_id:${clean.toLowerCase()}`;
  const cached = db.getCachedAsset(cacheKey);
  if (cached !== undefined) {
    const cachedLgId = db.getCachedAsset(leagueIdCacheKey);
    return {
      badge: cached || null,
      idLeague: cachedLgId || null,
    };
  }

  const existing = inFlightClub.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      for (const variant of cleanClubVariants(clean)) {
        const url = `https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(variant)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
        if (!res.ok) continue;
        const data = (await res.json()) as {
          teams?: Array<{ strSport?: string; strBadge?: string | null; idLeague?: string | null }> | null;
        };
        if (!data.teams || data.teams.length === 0) continue;
        const soccer = data.teams.find((t) => (t.strSport || '').toLowerCase() === 'soccer') ?? data.teams[0];
        if (soccer?.strBadge) {
          db.setCachedAsset(cacheKey, soccer.strBadge);
          if (soccer.idLeague) db.setCachedAsset(leagueIdCacheKey, soccer.idLeague);
          return { badge: soccer.strBadge, idLeague: soccer.idLeague ?? null };
        }
      }
      db.setCachedAsset(cacheKey, null);
      return { badge: null, idLeague: null };
    } catch {
      return { badge: null, idLeague: null };
    } finally {
      inFlightClub.delete(cacheKey);
    }
  })();

  inFlightClub.set(cacheKey, task);
  return task;
}

async function resolveLeagueBadge(
  db: AuctionDB,
  leagueName: string,
  fallbackLeagueId: string | null
): Promise<string | null> {
  const clean = leagueName.trim();
  if (!clean && !fallbackLeagueId) return null;

  const cacheKey = `league:${(clean || fallbackLeagueId || '').toLowerCase()}`;
  const cached = db.getCachedAsset(cacheKey);
  if (cached !== undefined) return cached || null;

  const existing = inFlightLeague.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      const mappedId = LEAGUE_ID_MAP[clean.toLowerCase()] ?? fallbackLeagueId;
      if (mappedId) {
        const res = await fetch(
          `https://www.thesportsdb.com/api/v1/json/123/lookupleague.php?id=${encodeURIComponent(mappedId)}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            leagues?: Array<{ strBadge?: string | null; strLogo?: string | null }> | null;
          };
          const badge = data.leagues?.[0]?.strBadge || data.leagues?.[0]?.strLogo || null;
          if (badge) {
            db.setCachedAsset(cacheKey, badge);
            return badge;
          }
        }
      }
      db.setCachedAsset(cacheKey, null);
      return null;
    } catch {
      return null;
    } finally {
      inFlightLeague.delete(cacheKey);
    }
  })();

  inFlightLeague.set(cacheKey, task);
  return task;
}

export async function resolvePlayerAssets(db: AuctionDB, playerId: number): Promise<PlayerAssets> {
  const player = db.getPlayerById(playerId);
  if (!player) return { imageUrl: null, clubBadgeUrl: null, leagueBadgeUrl: null };

  const existing = inFlightPlayer.get(playerId);
  if (existing) return existing;

  const task = (async () => {
    try {
      // 1. Resolve player portrait cutout
      let imageUrl: string | null = null;
      if (player.imageUrl === NOT_FOUND_SENTINEL) {
        imageUrl = null;
      } else if (player.imageUrl) {
        imageUrl = player.imageUrl;
      } else {
        imageUrl = await fetchFromTheSportsDBPlayer(player.name);
        if (!imageUrl) {
          imageUrl = await fetchFromWikipedia(player.name);
        }
        db.setPlayerImageUrl(playerId, imageUrl ?? NOT_FOUND_SENTINEL);
      }

      // 2. Resolve real club crest + league badge in parallel
      const clubInfo = await resolveClubBadge(db, player.realClub);
      const leagueBadgeUrl = await resolveLeagueBadge(db, player.league, clubInfo.idLeague);

      return {
        imageUrl,
        clubBadgeUrl: clubInfo.badge,
        leagueBadgeUrl,
      };
    } finally {
      inFlightPlayer.delete(playerId);
    }
  })();

  inFlightPlayer.set(playerId, task);
  return task;
}
