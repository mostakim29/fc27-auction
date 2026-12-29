import React, { useEffect, useMemo, useState } from 'react';
import { AuctionStateSnapshot, Player } from '../types';
import { socket } from '../socket';
import { CheckSquare, Copy, Download, Shield, Square } from 'lucide-react';

interface TransferHelperProps {
  state: AuctionStateSnapshot;
}

export const TransferHelper: React.FC<TransferHelperProps> = ({ state }) => {
  const [soldPlayers, setSoldPlayers] = useState<Player[]>([]);
  const [selectedManagerId, setSelectedManagerId] = useState<number | 'ALL'>('ALL');
  const [groupBy, setGroupBy] = useState<'club' | 'position'>('club');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadSold = () => {
    fetch('/api/players?status=SOLD')
      .then((r) => r.json())
      .then((d) => setSoldPlayers(d))
      .catch(() => {});
  };

  useEffect(() => {
    loadSold();
  }, [state.stats.soldCount]);

  useEffect(() => {
    const onTransferUpdate = ({ playerId, transferred }: { playerId: number; transferred: boolean }) => {
      setSoldPlayers((prev) =>
        prev.map((p) => (p.id === playerId ? { ...p, transferredInGame: transferred } : p))
      );
    };
    socket.on('transfer:updated', onTransferUpdate);
    return () => {
      socket.off('transfer:updated', onTransferUpdate);
    };
  }, []);

  const toggleTransfer = async (player: Player) => {
    const nextVal = !player.transferredInGame;
    setSoldPlayers((prev) =>
      prev.map((p) => (p.id === player.id ? { ...p, transferredInGame: nextVal } : p))
    );
    await fetch(`/api/players/${player.id}/transfer`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transferred: nextVal }),
    });
  };

  const managerMap = useMemo(() => {
    const map = new Map<number, (typeof state.managers)[number]>();
    for (const m of state.managers) map.set(m.id, m);
    return map;
  }, [state.managers]);

  const filtered = useMemo(() => {
    return soldPlayers
      .filter((p) => (selectedManagerId === 'ALL' ? true : p.managerId === selectedManagerId))
      .filter((p) => (hideCompleted ? !p.transferredInGame : true));
  }, [soldPlayers, selectedManagerId, hideCompleted]);

  const grouped = useMemo(() => {
    const groups = new Map<string, Player[]>();
    for (const p of filtered) {
      const key = groupBy === 'club' ? p.realClub || 'Free Agent' : p.posGroup;
      const list = groups.get(key) ?? [];
      list.push(p);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, groupBy]);

  const totalForScope = soldPlayers.filter((p) =>
    selectedManagerId === 'ALL' ? true : p.managerId === selectedManagerId
  );
  const doneCount = totalForScope.filter((p) => p.transferredInGame).length;
  const progressPct = totalForScope.length > 0 ? Math.round((doneCount / totalForScope.length) * 100) : 0;

  const exportCsv = () => {
    const headers = ['Manager', 'Target FC27 Club', 'Player', 'OVR', 'Position', 'Original Club', 'League', 'Sold Price ($M)', 'Transferred'];
    const rows = soldPlayers.map((p) => {
      const mgr = p.managerId ? managerMap.get(p.managerId) : null;
      return [
        mgr?.name ?? '',
        mgr?.clubName ?? '',
        p.name,
        p.ovr,
        p.position,
        p.realClub,
        p.league,
        p.soldPrice ?? '',
        p.transferredInGame ? 'Yes' : 'No',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fc27-auction-transfers.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copySummary = async () => {
    const lines: string[] = [`*${state.config.name} — Final Squads*`, ''];
    for (const m of state.managers) {
      const roster = soldPlayers.filter((p) => p.managerId === m.id);
      lines.push(`*${m.name} (${m.clubName})* — ${roster.length} players | $${m.budgetRemaining}M left`);
      for (const p of roster) {
        lines.push(`  • ${p.ovr} ${p.position} ${p.name} (${p.realClub}) — $${p.soldPrice}M`);
      }
      lines.push('');
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Header + Export Controls */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-white">FC27 In-Game Club Transfer Helper</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Group drafted players by their <strong>Original FC27 Club</strong> so you can move them quickly in FC27&apos;s Edit Teams menu and tick each one off.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={copySummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200"
            >
              <Copy className="h-3.5 w-3.5 text-emerald-400" />
              {copied ? 'Copied!' : 'Copy WhatsApp/Discord Summary'}
            </button>
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-black text-slate-950"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-slate-300">
              In-Game Transfer Progress: <strong className="text-emerald-400">{doneCount}</strong> / {totalForScope.length} players
            </span>
            <span className="font-black text-emerald-400">{progressPct}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
          <select
            value={selectedManagerId}
            onChange={(e) => setSelectedManagerId(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
          >
            <option value="ALL">All Managers ({soldPlayers.length} players)</option>
            {state.managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} → {m.clubName} ({m.squadCount})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-0.5 text-xs">
            <button
              onClick={() => setGroupBy('club')}
              className={`rounded-lg px-3 py-1.5 font-bold ${
                groupBy === 'club' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Group by Original Club
            </button>
            <button
              onClick={() => setGroupBy('position')}
              className={`rounded-lg px-3 py-1.5 font-bold ${
                groupBy === 'position' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Group by Position
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={hideCompleted}
              onChange={(e) => setHideCompleted(e.target.checked)}
              className="accent-emerald-500"
            />
            Hide completed transfers
          </label>
        </div>
      </div>

      {/* Grouped Checklist */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center text-sm text-slate-500">
          {soldPlayers.length === 0
            ? 'No players have been sold yet. Drafted players will appear here automatically!'
            : 'All transfers in this filter are checked off!'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {grouped.map(([groupTitle, players]) => (
            <div key={groupTitle} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="inline-flex items-center gap-2 text-sm font-black text-white">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  {groupTitle}
                </span>
                <span className="text-xs text-slate-400">{players.length} players</span>
              </div>

              <div className="space-y-1.5">
                {players.map((p) => {
                  const mgr = p.managerId ? managerMap.get(p.managerId) : null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleTransfer(p)}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                        p.transferredInGame
                          ? 'border-emerald-500/30 bg-emerald-950/20 opacity-60'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.transferredInGame ? (
                          <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-500 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className={`text-xs font-bold truncate ${p.transferredInGame ? 'line-through text-slate-400' : 'text-white'}`}>
                            <span className="text-amber-300 mr-1.5">{p.ovr}</span>
                            <span className="text-emerald-400 mr-1.5">{p.position}</span>
                            {p.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {groupBy === 'position' && `${p.realClub} → `}
                            Move to:{' '}
                            <strong style={{ color: mgr?.color ?? '#fff' }}>
                              {mgr?.clubName ?? 'Unknown'} ({mgr?.name})
                            </strong>
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-slate-300 shrink-0">${p.soldPrice}M</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
