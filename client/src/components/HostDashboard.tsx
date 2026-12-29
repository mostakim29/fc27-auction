import React, { useEffect, useState } from 'react';
import { AuctionStateSnapshot, DatasetMeta, ManagerAdmin, Player } from '../types';
import { PlayerCard, FutShieldCard } from './PlayerCard';
import { SPECIALTY_OPTIONS, SpecialtyFilter, scorePlayerSpecialty } from '../utils/playerTraits';
import {
  CheckCircle2,
  Database,
  Dices,
  Download,
  Gavel,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  Undo2,
  Upload,
  Users,
} from 'lucide-react';

interface HostDashboardProps {
  state: AuctionStateSnapshot;
  hostPin: string;
  remainingMs: number;
  onEmitHost: (event: string, payload?: unknown) => Promise<{ ok: boolean; error?: string }>;
  onOpenTransfers: () => void;
}

const TOP_LEAGUES_PRESET = [
  'Premier League',
  'LALIGA EA SPORTS',
  'Serie A Enilive',
  'Bundesliga',
  "Ligue 1 McDonald's",
  'ROSHN Saudi League',
];

export const HostDashboard: React.FC<HostDashboardProps> = ({
  state,
  hostPin,
  remainingMs,
  onEmitHost,
  onOpenTransfers,
}) => {
  const [subTab, setSubTab] = useState<'live' | 'pool' | 'setup'>('live');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Live queue
  const [queuedPlayers, setQueuedPlayers] = useState<Player[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTier, setSelectedTier] = useState('ALL');
  const [selectedPosition, setSelectedPosition] = useState('ALL');
  const [selectedSpecialty, setSelectedSpecialty] = useState<SpecialtyFilter>('ALL');
  const [autoStartOnDraw, setAutoStartOnDraw] = useState(true);

  // Dataset import
  const [datasetMeta, setDatasetMeta] = useState<DatasetMeta | null>(null);
  const [importGender, setImportGender] = useState<"Men's Football" | "Women's Football" | 'ALL'>("Men's Football");
  const [importMinOvr, setImportMinOvr] = useState(82);
  const [importMaxPlayers, setImportMaxPlayers] = useState(300);
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [importing, setImporting] = useState(false);

  // Setup & managers
  const [adminManagers, setAdminManagers] = useState<ManagerAdmin[]>([]);
  const [cfgName, setCfgName] = useState(state.config.name);
  const [cfgBudget, setCfgBudget] = useState(state.config.startingBudget);
  const [cfgMinSquad, setCfgMinSquad] = useState(state.config.minSquadSize);
  const [cfgMaxSquad, setCfgMaxSquad] = useState(state.config.maxSquadSize);
  const [cfgMinBase, setCfgMinBase] = useState(state.config.minBasePrice);
  const [cfgTimer, setCfgTimer] = useState(state.config.timerSeconds);
  const [cfgAntiThresh, setCfgAntiThresh] = useState(state.config.antiSnipeThreshold);
  const [cfgAntiReset, setCfgAntiReset] = useState(state.config.antiSnipeReset);
  const [cfgIncrements, setCfgIncrements] = useState(state.config.bidIncrements.join(', '));

  // New manager form
  const [newMgrName, setNewMgrName] = useState('');
  const [newMgrClub, setNewMgrClub] = useState('');
  const [newMgrPin, setNewMgrPin] = useState('');

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchQueued = async () => {
    const res = await fetch('/api/players?status=QUEUED');
    if (res.ok) setQueuedPlayers(await res.json());
  };

  const fetchAdminManagers = async () => {
    const res = await fetch('/api/admin/managers', { headers: { 'x-host-pin': hostPin } });
    if (res.ok) {
      const raw = (await res.json()) as { id: number; name: string; clubName: string; color: string; pin: string; budgetRemaining: number }[];
      setAdminManagers(
        raw.map((r) => {
          const pub = state.managers.find((m) => m.id === r.id);
          return {
            ...r,
            isConnected: pub?.isConnected ?? false,
            squadCount: pub?.squadCount ?? 0,
            maxAllowedBid: pub?.maxAllowedBid ?? r.budgetRemaining,
            posCounts: pub?.posCounts ?? { GK: 0, DEF: 0, MID: 0, FWD: 0 },
          };
        })
      );
    }
  };

  useEffect(() => {
    fetchQueued();
  }, [state.stats.queuedCount, state.stats.soldCount, state.stats.unsoldCount]);

  useEffect(() => {
    fetch('/api/dataset/meta')
      .then((r) => r.json())
      .then((d) => setDatasetMeta(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (subTab === 'setup') fetchAdminManagers();
  }, [subTab, state.managers.length]);

  const handleHostAction = async (event: string, payload?: unknown, successMsg?: string) => {
    const res = await onEmitHost(event, payload);
    if (!res.ok) {
      showToast('err', res.error || 'Action failed');
    } else if (successMsg) {
      showToast('ok', successMsg);
    }
  };

  const handleBundledImport = async () => {
    setImporting(true);
    try {
      const res = await fetch('/api/admin/import/bundled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
        body: JSON.stringify({
          gender: importGender,
          minOvr: importMinOvr,
          maxOvr: 99,
          leagues: selectedLeagues,
          maxPlayers: importMaxPlayers,
          replaceExisting,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      const dupNote = data.skippedDuplicates > 0 ? ` (${data.skippedDuplicates} duplicates skipped)` : '';
      showToast('ok', `Imported ${data.importedCount} new FC27 players${dupNote}!`);
      fetchQueued();
      setSubTab('live');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const csvText = await file.text();
      const res = await fetch('/api/admin/import/csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
        body: JSON.stringify({
          csvText,
          gender: importGender,
          minOvr: importMinOvr,
          maxPlayers: importMaxPlayers,
          replaceExisting,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CSV upload failed');
      const dupNote = data.skippedDuplicates > 0 ? ` (${data.skippedDuplicates} duplicates skipped)` : '';
      showToast('ok', `Uploaded ${data.importedCount} new players from ${file.name}${dupNote}`);
      fetchQueued();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'CSV upload failed');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const increments = cfgIncrements
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0);
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
      body: JSON.stringify({
        name: cfgName,
        startingBudget: cfgBudget,
        minSquadSize: cfgMinSquad,
        maxSquadSize: cfgMaxSquad,
        minBasePrice: cfgMinBase,
        timerSeconds: cfgTimer,
        antiSnipeThreshold: cfgAntiThresh,
        antiSnipeReset: cfgAntiReset,
        bidIncrements: increments.length > 0 ? increments : [1, 2, 5, 10],
      }),
    });
    if (res.ok) {
      showToast('ok', 'Tournament rules saved!');
    } else {
      const d = await res.json().catch(() => ({}));
      showToast('err', d.error || 'Failed to save rules');
    }
  };

  const handleAddManager = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/managers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
      body: JSON.stringify({ name: newMgrName, clubName: newMgrClub, pin: newMgrPin }),
    });
    if (res.ok) {
      setNewMgrName('');
      setNewMgrClub('');
      setNewMgrPin('');
      fetchAdminManagers();
      showToast('ok', 'Manager added!');
    } else {
      const d = await res.json();
      showToast('err', d.error || 'Failed to add manager');
    }
  };

  const handleUpdateManager = async (mgr: ManagerAdmin) => {
    const res = await fetch(`/api/admin/managers/${mgr.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
      body: JSON.stringify({ name: mgr.name, clubName: mgr.clubName, pin: mgr.pin, color: mgr.color }),
    });
    if (res.ok) showToast('ok', `Saved ${mgr.name}`);
  };

  const handleDeleteManager = async (id: number) => {
    const res = await fetch(`/api/admin/managers/${id}`, {
      method: 'DELETE',
      headers: { 'x-host-pin': hostPin },
    });
    if (res.ok) {
      fetchAdminManagers();
      showToast('ok', 'Manager removed');
    } else {
      const d = await res.json();
      showToast('err', d.error || 'Cannot delete manager');
    }
  };

  const handleRequeueUnsold = async (discountPercent: number) => {
    const res = await fetch('/api/admin/unsold/requeue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
      body: JSON.stringify({ discountPercent }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast('ok', `Re-queued ${d.requeuedCount} unsold players (${discountPercent}% discount)`);
      fetchQueued();
    }
  };

  const handleResetAuction = async () => {
    if (!window.confirm('Reset ALL bids, sold players, and restore all manager budgets to starting amount?')) {
      return;
    }
    const res = await fetch('/api/admin/reset', {
      method: 'POST',
      headers: { 'x-host-pin': hostPin },
    });
    if (res.ok) {
      showToast('ok', 'Auction progress reset!');
      fetchQueued();
    }
  };

  const handleDownloadBackup = async () => {
    const res = await fetch('/api/admin/backup', { headers: { 'x-host-pin': hostPin } });
    if (!res.ok) {
      showToast('err', 'Failed to download backup');
      return;
    }
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    a.download = `fc27-auction-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ok', 'Full auction backup downloaded!');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm(`Restore entire auction from ${file.name}? This replaces current squads, budgets, and pool.`)) {
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-host-pin': hostPin },
        body: JSON.stringify(parsed),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Restore failed');
      showToast('ok', 'Auction fully restored from backup!');
      fetchQueued();
      fetchAdminManagers();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Invalid backup file');
    } finally {
      e.target.value = '';
    }
  };

  const filteredQueueAll = queuedPlayers
    .filter((p) => (selectedTier === 'ALL' ? true : p.tier === selectedTier))
    .filter((p) => {
      if (selectedPosition === 'ALL') return true;
      if (['GK', 'DEF', 'MID', 'FWD'].includes(selectedPosition)) {
        return p.posGroup === selectedPosition;
      }
      return p.position.toUpperCase() === selectedPosition;
    })
    .filter((p) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.realClub.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.nationality.toLowerCase().includes(q) ||
        p.playstyles.toLowerCase().includes(q)
      );
    })
    .map((p) => ({ player: p, score: scorePlayerSpecialty(p, selectedSpecialty) }))
    .filter((item) => (selectedSpecialty === 'ALL' ? true : item.score > 0))
    .sort((a, b) => (selectedSpecialty === 'ALL' ? b.player.ovr - a.player.ovr : b.score - a.score || b.player.ovr - a.player.ovr));

  const filteredQueue = filteredQueueAll.slice(0, 60);

  const posGroupCounts = {
    GK: queuedPlayers.filter((p) => p.posGroup === 'GK').length,
    DEF: queuedPlayers.filter((p) => p.posGroup === 'DEF').length,
    MID: queuedPlayers.filter((p) => p.posGroup === 'MID').length,
    FWD: queuedPlayers.filter((p) => p.posGroup === 'FWD').length,
  };

  const specificPositions = Array.from(new Set(queuedPlayers.map((p) => p.position.toUpperCase()))).sort();
  const activeSpecObj = SPECIALTY_OPTIONS.find((s) => s.id === selectedSpecialty);
  const drawLabel =
    selectedTier === 'ALL' && selectedPosition === 'ALL' && selectedSpecialty === 'ALL'
      ? 'All'
      : [
          selectedTier !== 'ALL' ? selectedTier : null,
          selectedPosition !== 'ALL' ? selectedPosition : null,
          selectedSpecialty !== 'ALL' ? activeSpecObj?.label.split('(')[0].trim() : null,
        ]
          .filter(Boolean)
          .join(' • ');

  const tierNames = Object.keys(state.stats.tiers);
  const secondsLeft = (remainingMs / 1000).toFixed(1);

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl ${
            toast.type === 'ok'
              ? 'border-emerald-500/50 bg-emerald-950/95 text-emerald-200'
              : 'border-red-500/50 bg-red-950/95 text-red-200'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Host Sub-Nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1">
          <button
            onClick={() => setSubTab('live')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              subTab === 'live' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Gavel className="h-4 w-4" />
            Live Auctioneer
          </button>
          <button
            onClick={() => setSubTab('pool')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              subTab === 'pool' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Database className="h-4 w-4" />
            FC27 Player Pool ({state.stats.totalPlayers})
          </button>
          <button
            onClick={() => setSubTab('setup')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              subTab === 'setup' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4" />
            Rules & Managers ({state.managers.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handleDownloadBackup}
            title="Save a full snapshot of all managers, budgets, squads, and queue to your device"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 font-bold text-emerald-300 transition"
          >
            <Download className="h-3.5 w-3.5" /> Save Backup
          </button>
          <label
            title="Restore a previously saved auction backup JSON (e.g. after a Render restart)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-2 font-bold text-sky-300 cursor-pointer transition"
          >
            <Upload className="h-3.5 w-3.5" /> Restore Backup
            <input type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
          </label>
          <span className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-slate-300">
            Queued: <strong className="text-white">{state.stats.queuedCount}</strong> • Sold:{' '}
            <strong className="text-emerald-400">{state.stats.soldCount}</strong> • Unsold:{' '}
            <strong className="text-amber-400">{state.stats.unsoldCount}</strong>
          </span>
        </div>
      </div>

      {/* TAB 1: LIVE AUCTIONEER */}
      {subTab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Current Stage & Controls */}
          <div className="lg:col-span-7 space-y-4">
            {state.stats.totalPlayers === 0 ? (
              <div className="rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 p-8 text-center">
                <Database className="h-10 w-10 text-amber-400 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-white">No players in the auction pool yet</h3>
                <p className="text-sm text-slate-400 mt-1 mb-4">
                  Load players in 1 click from the bundled 19,789-player FC27 dataset.
                </p>
                <button
                  onClick={() => setSubTab('pool')}
                  className="rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2.5 text-sm font-black text-slate-950"
                >
                  Open FC27 Player Pool Builder
                </button>
              </div>
            ) : (
              <>
                {/* Active Player or Banner */}
                {state.activePlayer ? (
                  <PlayerCard player={state.activePlayer} />
                ) : state.lastBanner ? (
                  <div
                    className={`rounded-2xl border p-5 animate-sold-pop ${
                      state.lastBanner.status === 'SOLD'
                        ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-950'
                        : 'border-slate-700 bg-slate-900'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                      {state.lastBanner.player && (
                        <FutShieldCard player={state.lastBanner.player} size="md" />
                      )}
                      <div className="text-center sm:text-left">
                        <div className="text-xs font-bold uppercase tracking-widest text-slate-400">
                          Previous Lot
                        </div>
                        <div className="mt-1 text-2xl font-black text-white">
                          {state.lastBanner.playerName}
                        </div>
                        {state.lastBanner.status === 'SOLD' ? (
                          <div className="mt-2 space-y-1">
                            <div className="text-3xl font-black text-emerald-400 tabular-nums">
                              SOLD — ${state.lastBanner.soldPrice}M
                            </div>
                            <div className="text-sm font-bold text-white">
                              Signed by {state.lastBanner.managerName} ({state.lastBanner.managerClub})
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 inline-block rounded-lg bg-amber-500/15 border border-amber-500/40 px-4 py-1 text-lg font-black text-amber-400">
                            UNSOLD
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
                    Select a player from the queue on the right or click <strong className="text-white">Draw Random</strong> to begin.
                  </div>
                )}

                {/* Live Bid + Timer Strip */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Status</div>
                    <div className="mt-1 text-lg font-black text-amber-400">{state.config.status}</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Current Bid</div>
                    <div className="mt-1 text-2xl font-black text-emerald-400 tabular-nums">
                      {state.currentBid > 0 ? `$${state.currentBid}M` : 'No Bids'}
                    </div>
                    {state.currentBidderName && (
                      <div className="text-xs font-semibold truncate" style={{ color: state.currentBidderColor ?? '#fff' }}>
                        {state.currentBidderName}
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Clock</div>
                    <div
                      className={`mt-1 text-2xl font-black tabular-nums ${
                        state.config.status === 'BIDDING' && remainingMs <= 5000 ? 'text-red-400' : 'text-white'
                      }`}
                    >
                      {state.activePlayer ? `${secondsLeft}s` : '--'}
                    </div>
                  </div>
                </div>

                {/* Auctioneer Action Bar */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {state.config.status === 'NOMINATED' && (
                      <button
                        onClick={() => handleHostAction('host:start_bidding')}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-black text-slate-950"
                      >
                        <Play className="h-4 w-4" /> Start Bidding Clock
                      </button>
                    )}

                    {state.config.status === 'BIDDING' && (
                      <button
                        onClick={() => handleHostAction('host:pause')}
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-sm font-black text-slate-950"
                      >
                        <Pause className="h-4 w-4" /> Pause Clock
                      </button>
                    )}

                    {state.config.status === 'PAUSED' && (
                      <button
                        onClick={() => handleHostAction('host:resume')}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-black text-slate-950"
                      >
                        <Play className="h-4 w-4" /> Resume Clock
                      </button>
                    )}

                    {(state.config.status === 'BIDDING' || state.config.status === 'PAUSED') && (
                      <>
                        <button
                          onClick={() => handleHostAction('host:force_close')}
                          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-4 py-2.5 text-sm font-black text-slate-950"
                        >
                          <Gavel className="h-4 w-4" />
                          {state.currentBid > 0 ? 'Hammer SOLD Now' : 'Mark UNSOLD'}
                        </button>
                        <button
                          onClick={() => handleHostAction('host:undo_bid', undefined, 'Last bid undone')}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-200"
                        >
                          <Undo2 className="h-4 w-4" /> Undo Bid
                        </button>
                      </>
                    )}

                    {state.config.status !== 'BIDDING' && state.config.status !== 'PAUSED' && (
                      <>
                        <button
                          onClick={() =>
                            handleHostAction('host:draw_random', {
                              tier: selectedTier,
                              position: selectedPosition,
                              specialty: selectedSpecialty,
                              autoStart: autoStartOnDraw,
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-black text-slate-950"
                        >
                          <Dices className="h-4 w-4" /> Draw Random ({drawLabel})
                        </button>
                        <button
                          onClick={() => handleHostAction('host:revert_last_sale', undefined, 'Last sale reverted & refunded')}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-300"
                        >
                          <RotateCcw className="h-4 w-4" /> Revert Last Sale
                        </button>
                      </>
                    )}
                  </div>

                  {/* Secondary Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800 text-xs">
                    <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoStartOnDraw}
                        onChange={(e) => setAutoStartOnDraw(e.target.checked)}
                        className="rounded accent-emerald-500"
                      />
                      Auto-start clock when nominating
                    </label>

                    <div className="flex flex-wrap gap-2">
                      {state.stats.unsoldCount > 0 && (
                        <button
                          onClick={() => handleRequeueUnsold(20)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 font-bold text-amber-300"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Re-queue {state.stats.unsoldCount} Unsold (-20% Base)
                        </button>
                      )}
                      {state.config.status !== 'COMPLETED' ? (
                        <button
                          onClick={() => {
                            if (window.confirm('Mark auction as COMPLETED and open the FC27 Transfer Helper?')) {
                              handleHostAction('host:complete', undefined, 'Auction completed!');
                              onOpenTransfers();
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 font-bold text-emerald-300"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Finish Auction
                        </button>
                      ) : (
                        <button
                          onClick={() => handleHostAction('host:reopen', undefined, 'Auction re-opened')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 font-bold text-sky-300"
                        >
                          Re-open Auction
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Searchable Player Queue */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 flex flex-col max-h-[680px]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="font-bold text-white">
                Queued Players ({filteredQueueAll.length}
                {filteredQueueAll.length !== queuedPlayers.length ? ` / ${queuedPlayers.length}` : ''})
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2.5">
              <select
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                aria-label="Filter by Tier"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Tiers</option>
                {tierNames.map((t) => (
                  <option key={t} value={t}>
                    {t} ({state.stats.tiers[t]})
                  </option>
                ))}
              </select>

              <select
                value={selectedPosition}
                onChange={(e) => setSelectedPosition(e.target.value)}
                aria-label="Filter by Position"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Positions</option>
                <optgroup label="Position Groups">
                  <option value="GK">GK — Goalkeepers ({posGroupCounts.GK})</option>
                  <option value="DEF">DEF — Defenders ({posGroupCounts.DEF})</option>
                  <option value="MID">MID — Midfielders ({posGroupCounts.MID})</option>
                  <option value="FWD">FWD — Forwards ({posGroupCounts.FWD})</option>
                </optgroup>
                <optgroup label="Specific Position">
                  {specificPositions.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="mb-2.5">
              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value as SpecialtyFilter)}
                aria-label="Filter by Specialty (Stats + PlayStyles)"
                className="w-full rounded-lg border border-emerald-500/40 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 focus:border-emerald-400 focus:outline-none"
              >
                {SPECIALTY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative mb-3">
              <Search className="h-4 w-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search player, club, position, PlayStyle..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {filteredQueue.map(({ player: p, score }) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 hover:border-slate-700"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 text-center rounded-md bg-slate-800 py-1 text-xs font-black text-amber-300 shrink-0">
                      {p.ovr}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{p.name}</span>
                        <span className="text-[11px] font-semibold text-emerald-400 shrink-0">{p.position}</span>
                        {selectedSpecialty !== 'ALL' && (
                          <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300 shrink-0">
                            {activeSpecObj?.badgeIcon} {score.toFixed(0)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {p.realClub} • Base ${p.basePrice}M
                      </div>
                    </div>
                  </div>
                  <button
                    disabled={state.config.status === 'BIDDING' || state.config.status === 'PAUSED'}
                    onClick={() =>
                      handleHostAction('host:nominate', { playerId: p.id, autoStart: autoStartOnDraw })
                    }
                    className="rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 px-2.5 py-1.5 text-xs font-bold text-slate-200 transition shrink-0"
                  >
                    Put Up
                  </button>
                </div>
              ))}
              {filteredQueue.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-500">No matching queued players.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FC27 PLAYER POOL BUILDER */}
      {subTab === 'pool' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-emerald-400" />
              <h3 className="text-lg font-black text-white">1-Click FC27 Smart Pool Builder</h3>
            </div>
            <p className="text-xs text-slate-400">
              {datasetMeta?.available
                ? `Bundled FC27 dataset ready (${datasetMeta.totalPlayers.toLocaleString()} official players from EA_FC_ANALYSIS). Filter below to build your auction pool.`
                : 'Bundled fc27_players.csv not found in data/ folder. Use Custom CSV upload on the right.'}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Category</label>
                <select
                  value={importGender}
                  onChange={(e) => setImportGender(e.target.value as typeof importGender)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="Men's Football">Men&apos;s Football</option>
                  <option value="Women's Football">Women&apos;s Football</option>
                  <option value="ALL">Both (Men &amp; Women)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Minimum OVR ({importMinOvr}+)
                </label>
                <input
                  type="number"
                  min={50}
                  max={92}
                  value={importMinOvr}
                  onChange={(e) => setImportMinOvr(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                Max Players to Import (Recommended: 220–350 for 8–10 managers)
              </label>
              <input
                type="number"
                min={20}
                max={2000}
                value={importMaxPlayers}
                onChange={(e) => setImportMaxPlayers(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-400">
                  League Filter (Leave empty for all leagues)
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedLeagues(selectedLeagues.length > 0 ? [] : TOP_LEAGUES_PRESET)}
                  className="text-[11px] font-bold text-emerald-400 hover:underline"
                >
                  {selectedLeagues.length > 0 ? 'Clear Filter' : 'Select Top 6 Leagues'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TOP_LEAGUES_PRESET.map((lg) => {
                  const active = selectedLeagues.includes(lg);
                  return (
                    <button
                      key={lg}
                      type="button"
                      onClick={() =>
                        setSelectedLeagues((prev) =>
                          prev.includes(lg) ? prev.filter((x) => x !== lg) : [...prev, lg]
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                      }`}
                    >
                      {lg}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="accent-emerald-500"
              />
              Replace existing player pool &amp; reset budgets
            </label>

            <button
              onClick={handleBundledImport}
              disabled={importing || !datasetMeta?.available}
              className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 py-3 text-sm font-black text-slate-950 transition"
            >
              {importing ? 'Importing...' : `Import Top ${importMaxPlayers} FC27 Players (${importMinOvr}+ OVR)`}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-sky-400" />
              <h3 className="text-lg font-black text-white">Upload Custom CSV</h3>
            </div>
            <p className="text-xs text-slate-400">
              Want to use your own custom shortlist or a Kaggle FC27 CSV? Upload any `.csv` file with columns like{' '}
              <code>name</code>, <code>ovr</code>, <code>position</code>, <code>club</code>, <code>base_price</code>.
            </p>
            <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/60 p-8 cursor-pointer hover:border-sky-400 transition">
              <Upload className="h-8 w-8 text-sky-400 mb-2" />
              <span className="text-sm font-bold text-white">Click to select CSV file</span>
              <span className="text-xs text-slate-500 mt-1">Applies the OVR &amp; Replace filters on the left</span>
              <input type="file" accept=".csv" onChange={handleCsvFileUpload} className="hidden" />
            </label>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400 space-y-1">
              <div className="font-bold text-slate-200">Auto-Tiering &amp; Base Prices</div>
              <div>• 90+ OVR → Marquee ($50M base)</div>
              <div>• 88–89 OVR → Marquee ($35M base)</div>
              <div>• 85–87 OVR → Elite ($20M base)</div>
              <div>• 82–84 OVR → Starter ($10M base)</div>
              <div>• &lt;82 OVR → Squad (${state.config.minBasePrice}M base)</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TOURNAMENT RULES & MANAGERS */}
      {subTab === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Tournament Rules */}
          <form onSubmit={handleSaveConfig} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <h3 className="text-lg font-black text-white">Tournament Rules</h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tournament Name</label>
              <input
                value={cfgName}
                onChange={(e) => setCfgName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Starting Budget ($M)</label>
                <input
                  type="number"
                  value={cfgBudget}
                  onChange={(e) => setCfgBudget(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Min Base Price ($M)</label>
                <input
                  type="number"
                  value={cfgMinBase}
                  onChange={(e) => setCfgMinBase(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Min Squad Size</label>
                <input
                  type="number"
                  value={cfgMinSquad}
                  onChange={(e) => setCfgMinSquad(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Max Squad Size</label>
                <input
                  type="number"
                  value={cfgMaxSquad}
                  onChange={(e) => setCfgMaxSquad(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Timer (Seconds)</label>
                <input
                  type="number"
                  value={cfgTimer}
                  onChange={(e) => setCfgTimer(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Quick-Bid Increments ($M)</label>
                <input
                  value={cfgIncrements}
                  onChange={(e) => setCfgIncrements(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Anti-Snipe Trigger (sec)</label>
                <input
                  type="number"
                  value={cfgAntiThresh}
                  onChange={(e) => setCfgAntiThresh(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Anti-Snipe Reset To (sec)</label>
                <input
                  type="number"
                  value={cfgAntiReset}
                  onChange={(e) => setCfgAntiReset(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-sm font-black text-slate-950"
              >
                Save Rules
              </button>
              <button
                type="button"
                onClick={handleResetAuction}
                className="rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 px-4 py-2 text-xs font-bold text-red-300"
              >
                Reset All Auction Progress
              </button>
            </div>
          </form>

          {/* Managers List */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-400" />
              <h3 className="text-lg font-black text-white">Managers &amp; PINs ({adminManagers.length})</h3>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {adminManagers.map((m, idx) => (
                <div
                  key={m.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2"
                >
                  <input
                    type="color"
                    value={m.color}
                    onChange={(e) => {
                      const next = [...adminManagers];
                      next[idx] = { ...m, color: e.target.value };
                      setAdminManagers(next);
                    }}
                    className="col-span-1 h-8 w-8 rounded cursor-pointer bg-transparent"
                  />
                  <input
                    value={m.name}
                    onChange={(e) => {
                      const next = [...adminManagers];
                      next[idx] = { ...m, name: e.target.value };
                      setAdminManagers(next);
                    }}
                    placeholder="Manager Name"
                    className="col-span-4 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  />
                  <input
                    value={m.clubName}
                    onChange={(e) => {
                      const next = [...adminManagers];
                      next[idx] = { ...m, clubName: e.target.value };
                      setAdminManagers(next);
                    }}
                    placeholder="FC27 Club"
                    className="col-span-3 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  />
                  <input
                    value={m.pin}
                    onChange={(e) => {
                      const next = [...adminManagers];
                      next[idx] = { ...m, pin: e.target.value };
                      setAdminManagers(next);
                    }}
                    placeholder="PIN"
                    className="col-span-2 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-amber-300 font-mono"
                  />
                  <div className="col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => handleUpdateManager(adminManagers[idx])}
                      className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 px-2 py-1.5 text-[11px] font-bold text-emerald-300"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteManager(m.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:text-red-400"
                      title="Delete Manager"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Manager */}
            <form onSubmit={handleAddManager} className="grid grid-cols-12 gap-2 pt-3 border-t border-slate-800">
              <input
                value={newMgrName}
                onChange={(e) => setNewMgrName(e.target.value)}
                placeholder="Friend's Name"
                required
                className="col-span-4 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                value={newMgrClub}
                onChange={(e) => setNewMgrClub(e.target.value)}
                placeholder="FC27 Team"
                required
                className="col-span-4 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                value={newMgrPin}
                onChange={(e) => setNewMgrPin(e.target.value)}
                placeholder="PIN"
                required
                className="col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white font-mono"
              />
              <button
                type="submit"
                className="col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-xs font-black text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
