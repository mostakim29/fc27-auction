import React from 'react';
import { AuctionStateSnapshot } from '../types';
import { PlayerCard, FutShieldCard } from './PlayerCard';
import { ArrowLeft, Clock, Trophy } from 'lucide-react';

interface BigScreenViewProps {
  state: AuctionStateSnapshot;
  remainingMs: number;
  onExit: () => void;
}

export const BigScreenView: React.FC<BigScreenViewProps> = ({ state, remainingMs, onExit }) => {
  const isBidding = state.config.status === 'BIDDING' && state.activePlayer !== null;
  const isUrgent = isBidding && remainingMs <= state.config.antiSnipeThreshold * 1000;
  const hasBids = state.currentBid > 0;

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col justify-between gap-6">
      {/* Top Broadcast Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Trophy className="h-7 w-7 text-amber-400" />
          <div>
            <h1 className="text-2xl font-black tracking-tight">{state.config.name}</h1>
            <p className="text-xs text-slate-400">
              Sold: {state.stats.soldCount} • Remaining: {state.stats.queuedCount}
            </p>
          </div>
        </div>
        <button
          onClick={onExit}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Exit TV View
        </button>
      </div>

      {/* Center Stage */}
      <div className="max-w-5xl w-full mx-auto">
        {state.activePlayer ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7">
              <PlayerCard player={state.activePlayer} />
            </div>
            <div className="lg:col-span-5 space-y-4">
              <div
                className={`rounded-2xl border p-6 text-center ${
                  isUrgent ? 'border-red-500 bg-red-950/30 animate-urgent' : 'border-slate-800 bg-slate-900'
                }`}
              >
                <div className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-slate-400">
                  <Clock className="h-4 w-4" />
                  {state.config.status}
                </div>
                <div className={`mt-1 text-6xl font-black tabular-nums ${isUrgent ? 'text-red-400' : 'text-white'}`}>
                  {(remainingMs / 1000).toFixed(1)}s
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-500/30 bg-slate-900 p-6 text-center">
                <div className="text-xs font-bold uppercase tracking-widest text-slate-400">
                  {hasBids ? 'Current Highest Bid' : 'Base Price'}
                </div>
                <div className="mt-1 text-6xl font-black text-emerald-400 tabular-nums">
                  ${hasBids ? state.currentBid : state.activePlayer.basePrice}M
                </div>
                {hasBids && state.currentBidderName && (
                  <div
                    className="mt-3 inline-flex items-center gap-2 rounded-full px-5 py-1.5 text-lg font-black text-slate-950"
                    style={{ backgroundColor: state.currentBidderColor ?? '#10b981' }}
                  >
                    {state.currentBidderName}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : state.lastBanner ? (
          <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-950 p-10 animate-sold-pop">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-10">
              {state.lastBanner.player && (
                <FutShieldCard player={state.lastBanner.player} size="lg" />
              )}
              <div className="text-center sm:text-left">
                <div className="text-sm font-bold uppercase tracking-widest text-slate-400">LOT RESULT</div>
                <div className="mt-2 text-4xl sm:text-5xl font-black text-white">{state.lastBanner.playerName}</div>
                {state.lastBanner.status === 'SOLD' ? (
                  <div className="mt-5">
                    <span className="text-5xl font-black text-emerald-400 tabular-nums">
                      SOLD — ${state.lastBanner.soldPrice}M
                    </span>
                    <div className="mt-2 text-2xl font-bold text-white">
                      {state.lastBanner.managerName} ({state.lastBanner.managerClub})
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 text-5xl font-black text-amber-400">UNSOLD</div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-16 text-center">
            <div className="text-4xl font-black text-white">Waiting for Next Player...</div>
          </div>
        )}
      </div>

      {/* Bottom Ticker: All Managers Budgets */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
        {state.managers.map((m) => (
          <div
            key={m.id}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 flex items-center justify-between"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                <span className="text-sm font-bold text-white truncate">{m.name}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {m.squadCount}/{state.config.maxSquadSize} plyrs
              </div>
            </div>
            <div className="text-lg font-black text-emerald-400 tabular-nums">${m.budgetRemaining}M</div>
          </div>
        ))}
      </div>
    </div>
  );
};
