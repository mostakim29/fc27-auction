import React, { useEffect, useState } from 'react';
import { Player } from '../types';
import { Shield, Sparkles, Star } from 'lucide-react';

interface PlayerCardProps {
  player: Player;
  compact?: boolean;
}

interface PlayerAssets {
  imageUrl: string | null;
  clubBadgeUrl: string | null;
  leagueBadgeUrl: string | null;
}

const clientAssetCache = new Map<number, PlayerAssets>();

// ISO codes for real PNG flags via flagcdn.com (works on Windows/Mac/Mobile!)
const NATION_ISO: Record<string, string> = {
  Albania: 'al',
  Algeria: 'dz',
  Argentina: 'ar',
  Armenia: 'am',
  Australia: 'au',
  Austria: 'at',
  Belgium: 'be',
  'Bosnia and Herzegovina': 'ba',
  Brazil: 'br',
  Bulgaria: 'bg',
  'Burkina Faso': 'bf',
  Cameroon: 'cm',
  Canada: 'ca',
  'Cape Verde': 'cv',
  Chile: 'cl',
  'China PR': 'cn',
  Colombia: 'co',
  'Congo DR': 'cd',
  'Costa Rica': 'cr',
  Croatia: 'hr',
  'Czech Republic': 'cz',
  Czechia: 'cz',
  Denmark: 'dk',
  Ecuador: 'ec',
  Egypt: 'eg',
  England: 'gb-eng',
  Finland: 'fi',
  France: 'fr',
  Gabon: 'ga',
  Georgia: 'ge',
  Germany: 'de',
  Ghana: 'gh',
  Greece: 'gr',
  Guinea: 'gn',
  Hungary: 'hu',
  Iceland: 'is',
  Iran: 'ir',
  Ireland: 'ie',
  'Republic of Ireland': 'ie',
  Israel: 'il',
  Italy: 'it',
  'Ivory Coast': 'ci',
  "Côte d'Ivoire": 'ci',
  Jamaica: 'jm',
  Japan: 'jp',
  'Korea Republic': 'kr',
  'South Korea': 'kr',
  Kosovo: 'xk',
  Mali: 'ml',
  Mexico: 'mx',
  Montenegro: 'me',
  Morocco: 'ma',
  Netherlands: 'nl',
  'New Zealand': 'nz',
  Nigeria: 'ng',
  'North Macedonia': 'mk',
  'Northern Ireland': 'gb-nir',
  Norway: 'no',
  Paraguay: 'py',
  Peru: 'pe',
  Poland: 'pl',
  Portugal: 'pt',
  Romania: 'ro',
  Russia: 'ru',
  'Saudi Arabia': 'sa',
  Scotland: 'gb-sct',
  Senegal: 'sn',
  Serbia: 'rs',
  Slovakia: 'sk',
  Slovenia: 'si',
  'South Africa': 'za',
  Spain: 'es',
  Sweden: 'se',
  Switzerland: 'ch',
  Tunisia: 'tn',
  Turkey: 'tr',
  Türkiye: 'tr',
  Ukraine: 'ua',
  'United States': 'us',
  USA: 'us',
  Uruguay: 'uy',
  Venezuela: 've',
  Wales: 'gb-wls',
  Zambia: 'zm',
};

function getFlagUrl(nationality: string): string | null {
  const code = NATION_ISO[nationality.trim()];
  return code ? `https://flagcdn.com/w40/${code}.png` : null;
}

interface FutTheme {
  outerBorder: string;
  bgGradient: string;
  textPrimary: string;
  textSecondary: string;
  divider: string;
  statLabel: string;
  accentGlow: string;
}

function getFutTheme(ovr: number): FutTheme {
  if (ovr >= 90) {
    return {
      outerBorder: 'from-amber-200 via-yellow-400 to-amber-600',
      bgGradient: 'from-[#102561] via-[#1b3a8a] to-[#0a1433]',
      textPrimary: 'text-amber-200',
      textSecondary: 'text-amber-300/90',
      divider: 'bg-amber-400/50',
      statLabel: 'text-sky-200/80',
      accentGlow: 'shadow-[0_0_40px_rgba(251,191,36,0.28)]',
    };
  }
  if (ovr >= 86) {
    return {
      outerBorder: 'from-yellow-100 via-amber-400 to-yellow-700',
      bgGradient: 'from-[#5a4212] via-[#9e7724] to-[#3a2909]',
      textPrimary: 'text-[#fff7d6]',
      textSecondary: 'text-[#fde68a]',
      divider: 'bg-amber-200/45',
      statLabel: 'text-amber-100/80',
      accentGlow: 'shadow-[0_0_35px_rgba(245,158,11,0.25)]',
    };
  }
  if (ovr >= 82) {
    return {
      outerBorder: 'from-amber-200 via-yellow-500 to-amber-800',
      bgGradient: 'from-[#493714] via-[#7c5f20] to-[#2e220a]',
      textPrimary: 'text-amber-50',
      textSecondary: 'text-amber-200',
      divider: 'bg-amber-300/40',
      statLabel: 'text-amber-200/75',
      accentGlow: 'shadow-[0_0_28px_rgba(217,119,6,0.2)]',
    };
  }
  if (ovr >= 75) {
    return {
      outerBorder: 'from-slate-100 via-slate-300 to-slate-600',
      bgGradient: 'from-[#334155] via-[#64748b] to-[#1e293b]',
      textPrimary: 'text-white',
      textSecondary: 'text-slate-200',
      divider: 'bg-slate-300/40',
      statLabel: 'text-slate-200/80',
      accentGlow: 'shadow-[0_0_24px_rgba(148,163,184,0.2)]',
    };
  }
  return {
    outerBorder: 'from-orange-200 via-amber-600 to-orange-950',
    bgGradient: 'from-[#4a2511] via-[#7c401d] to-[#291308]',
    textPrimary: 'text-orange-50',
    textSecondary: 'text-orange-200',
    divider: 'bg-orange-300/40',
    statLabel: 'text-orange-200/80',
    accentGlow: 'shadow-[0_0_20px_rgba(194,65,12,0.2)]',
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function getShortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1 || name.length <= 14) return name.toUpperCase();
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`.toUpperCase();
}

function usePlayerAssets(player: Player): PlayerAssets {
  const [assets, setAssets] = useState<PlayerAssets>(() => {
    const cached = clientAssetCache.get(player.id);
    if (cached) return cached;
    return {
      imageUrl: player.imageUrl && player.imageUrl !== '__NONE__' ? player.imageUrl : null,
      clubBadgeUrl: null,
      leagueBadgeUrl: null,
    };
  });

  useEffect(() => {
    const cached = clientAssetCache.get(player.id);
    if (cached) {
      setAssets(cached);
      return;
    }
    setAssets({
      imageUrl: player.imageUrl && player.imageUrl !== '__NONE__' ? player.imageUrl : null,
      clubBadgeUrl: null,
      leagueBadgeUrl: null,
    });
    let cancelled = false;
    fetch(`/api/players/${player.id}/image`)
      .then((r) => r.json())
      .then((d: PlayerAssets) => {
        const resolved: PlayerAssets = {
          imageUrl: d.imageUrl ?? null,
          clubBadgeUrl: d.clubBadgeUrl ?? null,
          leagueBadgeUrl: d.leagueBadgeUrl ?? null,
        };
        clientAssetCache.set(player.id, resolved);
        if (!cancelled) setAssets(resolved);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [player.id, player.imageUrl]);

  return assets;
}

export const FutShieldCard: React.FC<{ player: Player; size?: 'md' | 'lg' }> = ({
  player,
  size = 'lg',
}) => {
  const assets = usePlayerAssets(player);
  const [imgFailed, setImgFailed] = useState(false);
  const [clubFailed, setClubFailed] = useState(false);
  const [leagueFailed, setLeagueFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setClubFailed(false);
    setLeagueFailed(false);
  }, [player.id]);

  const theme = getFutTheme(player.ovr);
  const isGK = player.position === 'GK';
  const flagUrl = getFlagUrl(player.nationality);
  const plusPlaystyles = player.playstyles
    ? player.playstyles
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.endsWith('+'))
        .slice(0, 2)
    : [];

  const stats = [
    { label: isGK ? 'DIV' : 'PAC', value: player.pace },
    { label: isGK ? 'HAN' : 'SHO', value: player.shooting },
    { label: isGK ? 'KIC' : 'PAS', value: player.passing },
    { label: isGK ? 'REF' : 'DRI', value: player.dribbling },
    { label: isGK ? 'SPD' : 'DEF', value: player.defending },
    { label: isGK ? 'POS' : 'PHY', value: player.physicality },
  ];

  const widthClass = size === 'lg' ? 'w-[254px] h-[358px]' : 'w-[192px] h-[270px]';

  return (
    <div className={`relative select-none shrink-0 ${widthClass} ${theme.accentGlow} rounded-3xl`}>
      {/* PlayStyle+ Diamond Badges on Left Edge */}
      {plusPlaystyles.length > 0 && size === 'lg' && (
        <div className="absolute -left-2.5 top-[42%] z-20 flex flex-col gap-2">
          {plusPlaystyles.map((ps) => (
            <div
              key={ps}
              title={ps}
              className="h-7 w-7 rotate-45 rounded-md border-2 border-amber-200 bg-gradient-to-br from-amber-400 to-yellow-600 shadow-lg flex items-center justify-center"
            >
              <Sparkles className="h-3.5 w-3.5 -rotate-45 text-slate-950" />
            </div>
          ))}
        </div>
      )}

      {/* Outer Metallic Border Shield */}
      <div className={`fut-shield w-full h-full p-[3px] bg-gradient-to-b ${theme.outerBorder}`}>
        {/* Inner Shield Surface */}
        <div
          className={`fut-shield fut-foil relative w-full h-full bg-gradient-to-b ${theme.bgGradient} flex flex-col justify-between overflow-hidden`}
        >
          {/* Decorative radial starburst backdrop */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_62%_30%,rgba(255,255,255,0.18),transparent_60%)]" />
          <div className="pointer-events-none absolute top-0 inset-x-0 h-1/2 opacity-15 bg-[repeating-linear-gradient(135deg,transparent,transparent_10px,rgba(255,255,255,0.35)_10px,rgba(255,255,255,0.35)_12px)]" />

          {/* Top Section: OVR + POS Left & Real Player Cutout Right */}
          <div className={`relative z-10 flex items-start justify-between ${size === 'lg' ? 'px-5 pt-6' : 'px-3.5 pt-4'}`}>
            <div className="flex flex-col items-center leading-none">
              <span
                className={`${size === 'lg' ? 'text-[44px]' : 'text-[32px]'} font-black tracking-tight tabular-nums drop-shadow ${theme.textPrimary}`}
              >
                {player.ovr}
              </span>
              <span
                className={`${size === 'lg' ? 'text-base mt-0.5' : 'text-xs'} font-extrabold tracking-wider ${theme.textSecondary}`}
              >
                {player.position}
              </span>
              <div className={`w-7 h-[1px] my-1.5 ${theme.divider}`} />
              <span className={`${size === 'lg' ? 'text-[10px]' : 'text-[8px]'} font-bold ${theme.statLabel}`}>
                {player.skillMoves}★/{player.weakFoot}★
              </span>
            </div>

            {/* Real Player Cutout Portrait (with Stylized Silhouette Fallback) */}
            <div className="relative flex-1 flex flex-col items-center justify-end self-stretch pt-1">
              {assets.imageUrl && !imgFailed ? (
                <img
                  src={assets.imageUrl}
                  alt={player.name}
                  onError={() => setImgFailed(true)}
                  className={`${
                    size === 'lg' ? 'w-36 h-36' : 'w-26 h-26'
                  } object-contain object-bottom drop-shadow-[0_8px_14px_rgba(0,0,0,0.65)] select-none pointer-events-none`}
                  style={{
                    maskImage: 'linear-gradient(to bottom, black 82%, transparent 100%)',
                    WebkitMaskImage: 'linear-gradient(to bottom, black 82%, transparent 100%)',
                  }}
                />
              ) : (
                <svg
                  viewBox="0 0 120 120"
                  className={`${size === 'lg' ? 'w-32 h-32' : 'w-24 h-24'} drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]`}
                >
                  <defs>
                    <linearGradient id={`sil-${player.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(255,255,255,0.92)" />
                      <stop offset="100%" stopColor="rgba(255,255,255,0.35)" />
                    </linearGradient>
                  </defs>
                  <circle cx="60" cy="37" r="21" fill={`url(#sil-${player.id})`} />
                  <path
                    d="M18 114 C20 82, 36 66, 60 66 C84 66, 100 82, 102 114 Z"
                    fill={`url(#sil-${player.id})`}
                  />
                  <text
                    x="60"
                    y="99"
                    textAnchor="middle"
                    fill="rgba(15,23,42,0.85)"
                    fontSize="20"
                    fontWeight="900"
                    fontFamily="system-ui, sans-serif"
                  >
                    {getInitials(player.name)}
                  </text>
                </svg>
              )}
            </div>
          </div>

          {/* Bottom Section: Nameplate + 6 Stats + Real Flag / League / Club Crests */}
          <div className={`relative z-10 ${size === 'lg' ? 'px-5 pb-9' : 'px-3.5 pb-7'}`}>
            {/* Nameplate */}
            <div className="text-center">
              <div
                className={`font-black tracking-wide truncate drop-shadow ${
                  size === 'lg' ? 'text-[17px]' : 'text-xs'
                } ${theme.textPrimary}`}
                title={player.name}
              >
                {getShortName(player.name)}
              </div>
              <div className={`mx-auto mt-1 h-[1.5px] w-4/5 ${theme.divider}`} />
            </div>

            {/* 6 Stats Row */}
            <div className={`grid grid-cols-6 gap-0.5 text-center ${size === 'lg' ? 'mt-2' : 'mt-1.5'}`}>
              {stats.map((st) => (
                <div key={st.label} className="flex flex-col items-center leading-tight">
                  <span className={`${size === 'lg' ? 'text-[9px]' : 'text-[7px]'} font-bold ${theme.statLabel}`}>
                    {st.label}
                  </span>
                  <span
                    className={`${size === 'lg' ? 'text-[16px]' : 'text-[12px]'} font-black tabular-nums ${theme.textPrimary}`}
                  >
                    {st.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Iconic EA FC Bottom Crest Trio: Country Flag • League Logo • Club Crest */}
            <div className={`flex items-center justify-center ${size === 'lg' ? 'gap-3.5 mt-3' : 'gap-2.5 mt-2'}`}>
              {/* Country Flag */}
              {flagUrl ? (
                <img
                  src={flagUrl}
                  alt={player.nationality}
                  title={player.nationality}
                  className={`${
                    size === 'lg' ? 'h-4 w-6' : 'h-3 w-4.5'
                  } rounded-[2px] object-cover shadow-md border border-white/25`}
                />
              ) : (
                <span
                  title={player.nationality}
                  className="rounded bg-black/35 px-1 py-0.5 text-[9px] font-bold text-white"
                >
                  {player.nationality.slice(0, 3).toUpperCase()}
                </span>
              )}

              {/* League Logo */}
              {assets.leagueBadgeUrl && !leagueFailed ? (
                <img
                  src={assets.leagueBadgeUrl}
                  alt={player.league}
                  title={player.league}
                  onError={() => setLeagueFailed(true)}
                  className={`${
                    size === 'lg' ? 'h-6 w-6' : 'h-4.5 w-4.5'
                  } object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]`}
                />
              ) : player.league ? (
                <span
                  title={player.league}
                  className="rounded bg-black/35 border border-white/15 px-1 py-0.5 text-[8px] font-bold text-amber-100 max-w-[44px] truncate"
                >
                  {player.league.split(' ')[0].toUpperCase()}
                </span>
              ) : null}

              {/* Club Crest */}
              {assets.clubBadgeUrl && !clubFailed ? (
                <img
                  src={assets.clubBadgeUrl}
                  alt={player.realClub}
                  title={player.realClub}
                  onError={() => setClubFailed(true)}
                  className={`${
                    size === 'lg' ? 'h-6 w-6' : 'h-4.5 w-4.5'
                  } object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]`}
                />
              ) : (
                <span
                  title={player.realClub}
                  className="rounded bg-black/35 border border-white/15 px-1 py-0.5 text-[8px] font-bold text-amber-100"
                >
                  {player.realClub ? player.realClub.slice(0, 3).toUpperCase() : 'FC'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PlayerCard: React.FC<PlayerCardProps> = ({ player, compact = false }) => {
  const assets = usePlayerAssets(player);
  const flagUrl = getFlagUrl(player.nationality);
  const playstyles = player.playstyles
    ? player.playstyles
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, compact ? 4 : 8)
    : [];

  return (
    <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-5 shadow-2xl">
      <div className="flex flex-col sm:flex-row items-center sm:items-stretch gap-6">
        {/* Authentic FUT Shield Card */}
        <div className="flex items-center justify-center">
          <FutShieldCard player={player} size="lg" />
        </div>

        {/* Broadcast Details Panel Beside the FUT Card */}
        <div className="flex-1 flex flex-col justify-between min-w-0 w-full text-center sm:text-left">
          <div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="rounded-full bg-amber-400/15 border border-amber-400/40 px-3 py-0.5 text-xs font-extrabold text-amber-300">
                {player.tier}
              </span>
              {player.alternatePositions && (
                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
                  Alt: {player.alternatePositions}
                </span>
              )}
            </div>

            <h2 className="mt-2.5 text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
              {player.name}
            </h2>

            {/* Real Club, League, and Country Badges */}
            <div className="mt-2.5 flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 font-semibold">
                {assets.clubBadgeUrl ? (
                  <img src={assets.clubBadgeUrl} alt={player.realClub} className="h-4 w-4 object-contain" />
                ) : (
                  <Shield className="h-3.5 w-3.5 text-emerald-400" />
                )}
                {player.realClub || 'Free Agent'}
              </span>

              {player.league && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-slate-300">
                  {assets.leagueBadgeUrl && (
                    <img src={assets.leagueBadgeUrl} alt={player.league} className="h-4 w-4 object-contain" />
                  )}
                  {player.league}
                </span>
              )}

              {player.nationality && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-slate-300">
                  {flagUrl && (
                    <img src={flagUrl} alt={player.nationality} className="h-3.5 w-5 rounded-[2px] object-cover" />
                  )}
                  {player.nationality}
                </span>
              )}
            </div>

            {/* Base Price & Foot/Stars */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Base Price</div>
                <div className="mt-0.5 text-lg font-black text-emerald-400 tabular-nums">${player.basePrice}M</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Skill / Weak</div>
                <div className="mt-0.5 text-sm font-black text-amber-300 inline-flex items-center gap-1">
                  {player.skillMoves}
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> / {player.weakFoot}
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Pref. Foot</div>
                <div className="mt-0.5 text-sm font-black text-white">{player.preferredFoot}</div>
              </div>
            </div>
          </div>

          {/* PlayStyles */}
          {playstyles.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-800">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-center sm:justify-start gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                FC27 PlayStyles
              </div>
              <div className="flex flex-wrap justify-center sm:justify-start gap-1.5">
                {playstyles.map((ps) => (
                  <span
                    key={ps}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      ps.endsWith('+')
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
                        : 'bg-slate-800/90 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {ps}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
