import fs from 'node:fs';
import { parse } from 'csv-parse/sync';
import { Player, SmartImportOptions } from './types.js';

export type ImportablePlayer = Omit<
  Player,
  'id' | 'posGroup' | 'status' | 'soldPrice' | 'managerId' | 'transferredInGame'
>;

export interface DatasetMeta {
  available: boolean;
  totalPlayers: number;
  leagues: { name: string; count: number }[];
  genders: string[];
}

function toInt(val: unknown, fallback: number): number {
  const n = Number.parseInt(String(val ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

export function computeTierAndBasePrice(ovr: number, minBasePrice = 5): { tier: string; basePrice: number } {
  if (ovr >= 88) return { tier: 'Marquee (88+)', basePrice: Math.max(minBasePrice, ovr >= 90 ? 50 : 35) };
  if (ovr >= 85) return { tier: 'Elite (85-87)', basePrice: Math.max(minBasePrice, 20) };
  if (ovr >= 82) return { tier: 'Starter (82-84)', basePrice: Math.max(minBasePrice, 10) };
  return { tier: 'Squad (<82)', basePrice: minBasePrice };
}

export function parseCsvToPlayers(
  csvContent: string,
  options?: Partial<SmartImportOptions>,
  minBasePrice = 5
): ImportablePlayer[] {
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
  }) as Record<string, string>[];

  const genderFilter = options?.gender ?? 'ALL';
  const minOvr = options?.minOvr ?? 0;
  const maxOvr = options?.maxOvr ?? 99;
  const leaguesSet =
    options?.leagues && options.leagues.length > 0
      ? new Set(options.leagues.map((l) => l.toLowerCase()))
      : null;

  const parsed: ImportablePlayer[] = [];

  for (const r of records) {
    // Support both LakshmiKanth11/EA_FC_ANALYSIS schema and generic CSVs
    const commonName = (r.common_name || r.name || r.player_name || r.Name || '').trim();
    const firstName = (r.first_name || '').trim();
    const lastName = (r.last_name || '').trim();
    const name = commonName || `${firstName} ${lastName}`.trim();
    if (!name) continue;

    const ovr = toInt(r.overall_rating ?? r.ovr ?? r.OVR ?? r.rating, 75);
    if (ovr < minOvr || ovr > maxOvr) continue;

    const gender = (r.gender || r.Gender || "Men's Football").trim();
    if (genderFilter !== 'ALL' && gender.toLowerCase() !== genderFilter.toLowerCase()) continue;

    const league = (r.league || r.League || '').trim();
    if (leaguesSet && !leaguesSet.has(league.toLowerCase())) continue;

    const position = (r.position || r.Position || r.pos || 'CM').trim().toUpperCase();
    const realClub = (r.club || r.real_club || r.Club || '').trim();
    const nationality = (r.nationality || r.Nationality || r.nation || '').trim();
    const auto = computeTierAndBasePrice(ovr, minBasePrice);

    const explicitBase = toInt(r.base_price ?? r.basePrice ?? r['Base Price'], -1);
    const explicitTier = (r.tier || r.Tier || '').trim();

    parsed.push({
      eaPlayerId: (r.player_id || '').trim() || null,
      name,
      position,
      alternatePositions: (r.alternate_positions || '').trim(),
      ovr,
      realClub,
      league,
      nationality,
      gender,
      tier: explicitTier || auto.tier,
      basePrice: explicitBase > 0 ? explicitBase : auto.basePrice,
      pace: toInt(r.pace, 70),
      shooting: toInt(r.shooting, 70),
      passing: toInt(r.passing, 70),
      dribbling: toInt(r.dribbling, 70),
      defending: toInt(r.defending, 70),
      physicality: toInt(r.physicality, 70),
      skillMoves: toInt(r.skill_moves, 3),
      weakFoot: toInt(r.weak_foot, 3),
      preferredFoot: (r.preferred_foot || 'Right').trim(),
      playstyles: (r.playstyles || '').trim(),
    });
  }

  // Sort highest OVR first
  parsed.sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name));

  // Deduplicate within the CSV by eaPlayerId or normalized name+club (keeps highest OVR)
  const seenIds = new Set<string>();
  const seenNameClub = new Set<string>();
  const unique: ImportablePlayer[] = [];
  for (const p of parsed) {
    if (p.eaPlayerId && seenIds.has(p.eaPlayerId)) continue;
    const ncKey = `${p.name.toLowerCase()}|${p.realClub.toLowerCase()}`;
    if (seenNameClub.has(ncKey)) continue;
    if (p.eaPlayerId) seenIds.add(p.eaPlayerId);
    seenNameClub.add(ncKey);
    unique.push(p);
  }

  if (options?.maxPlayers && options.maxPlayers > 0 && unique.length > options.maxPlayers) {
    return unique.slice(0, options.maxPlayers);
  }
  return unique;
}

let cachedMeta: DatasetMeta | null = null;

export function getBundledDatasetMeta(csvPath: string): DatasetMeta {
  if (cachedMeta) return cachedMeta;
  if (!fs.existsSync(csvPath)) {
    return { available: false, totalPlayers: 0, leagues: [], genders: [] };
  }
  const content = fs.readFileSync(csvPath, 'utf8');
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
  }) as Record<string, string>[];

  const leagueCounts = new Map<string, number>();
  const gendersSet = new Set<string>();
  for (const r of records) {
    const l = (r.league || '').trim();
    if (l) leagueCounts.set(l, (leagueCounts.get(l) ?? 0) + 1);
    const g = (r.gender || '').trim();
    if (g) gendersSet.add(g);
  }

  const leagues = Array.from(leagueCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  cachedMeta = {
    available: true,
    totalPlayers: records.length,
    leagues,
    genders: Array.from(gendersSet),
  };
  return cachedMeta;
}
