import React, { useEffect, useState } from 'react';
import { AuctionStateSnapshot, Player } from '../types';
import { FutShieldCard } from './PlayerCard';
import { ChevronDown, ChevronUp, LayoutGrid, List, Shield, Wifi } from 'lucide-react';

interface SquadsDrawerProps {
  state: AuctionStateSnapshot;
  highlightManagerId?: number | null;
}

export const SquadsDrawer: React.FC<SquadsDrawerProps> = ({ state, highlightManagerId }) => {
  const [soldPlayers, setSoldPlayers] = useState<Player[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(highlightManagerId ?? null);
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');

  useEffect(() => {
    fetch('/api/players?status=SOLD')
      .then((r) => r.json())
      .then((d) => setSoldPlayers(d))
      .catch(() => {});
  }, [state.stats.soldCount]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-white">All Tournament Squads</h2>
        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
              viewMode === 'cards' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> FUT Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
              viewMode === 'list' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Compact List
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {state.managers.map((m) => {
          const roster = soldPlayers.filter((p) => p.managerId === m.id);
          const isOpen = expandedId === m.id;
          const isMe = m.id === highlightManagerId;

          return (
            <div
              key={m.id}
              className={`rounded-2xl border bg-slate-900 overflow-hidden transition ${
                isMe ? 'border-emerald-500/60 ring-1 ring-emerald-500/30' : 'border-slate-800'
              } ${isOpen && viewMode === 'cards' ? 'md:col-span-2' : ''}`}
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : m.id)}
                className="w-full p-4 text-left hover:bg-slate-800/40 transition"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-10 w-10 rounded-xl flex items-center justify-center text-slate-950 font-black shrink-0"
                      style={{ backgroundColor: m.color }}
                    >
                      <Shield className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-white truncate">{m.name}</span>
                        {isMe && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            YOU
                          </span>
                        )}
                        <Wifi className={`h-3.5 w-3.5 ${m.isConnected ? 'text-emerald-400' : 'text-slate-600'}`} />
                      </div>
                      <div className="text-xs text-slate-400 truncate">{m.clubName}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-lg font-black text-emerald-400 tabular-nums">${m.budgetRemaining}M</div>
                      <div className="text-[11px] text-slate-400">
                        Max bid: <strong className="text-amber-300">${m.maxAllowedBid}M</strong>
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    Squad: <strong className="text-white">{m.squadCount}</strong> / {state.config.maxSquadSize} (min{' '}
                    {state.config.minSquadSize})
                  </span>
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">GK {m.posCounts.GK}</span>
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">DEF {m.posCounts.DEF}</span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">MID {m.posCounts.MID}</span>
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">FWD {m.posCounts.FWD}</span>
                  </div>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-800 bg-slate-950/60 p-4">
                  {roster.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">No players drafted yet.</div>
                  ) : viewMode === 'cards' ? (
                    <div className="flex flex-wrap justify-center sm:justify-start gap-4">
                      {roster.map((p) => (
                        <div key={p.id} className="flex flex-col items-center gap-1.5">
                          <FutShieldCard player={p} size="md" />
                          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 px-3 py-0.5 text-xs font-black text-emerald-300">
                            Signed for ${p.soldPrice}M
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-72 overflow-y-auto">
                      {roster.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-lg bg-slate-900/90 px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-black text-amber-300 w-6">{p.ovr}</span>
                            <span className="font-bold text-emerald-400 w-8">{p.position}</span>
                            <span className="font-semibold text-white truncate">{p.name}</span>
                            <span className="text-slate-500 truncate hidden sm:inline">({p.realClub})</span>
                          </div>
                          <span className="font-black text-emerald-400 tabular-nums shrink-0 ml-2">${p.soldPrice}M</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
