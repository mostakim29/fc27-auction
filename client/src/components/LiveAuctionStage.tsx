import React, { useState } from 'react';
import { AuctionStateSnapshot, ManagerPublic } from '../types';
import { PlayerCard, FutShieldCard } from './PlayerCard';
import { SquadPitchBuilder } from './SquadPitchBuilder';
import { playErrorBuzz } from '../utils/sound';
import { AlertCircle, CheckCircle2, Clock, Flame, Gavel, Shield, Wallet } from 'lucide-react';

interface LiveAuctionStageProps {
  state: AuctionStateSnapshot;
  me: ManagerPublic;
  remainingMs: number;
  onPlaceBid: (amount: number) => Promise<{ ok: boolean; error?: string }>;
}

export const LiveAuctionStage: React.FC<LiveAuctionStageProps> = ({
  state,
  me,
  remainingMs,
  onPlaceBid,
}) => {
  const [customBid, setCustomBid] = useState('');
  const [bidError, setBidError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isBidding = state.config.status === 'BIDDING' && state.activePlayer !== null;
  const isLeading = state.currentBidderId === me.id;
  const isUrgent = isBidding && remainingMs <= state.config.antiSnipeThreshold * 1000;
  const timerPercent = Math.min(
    100,
    Math.max(0, (remainingMs / (state.config.timerSeconds * 1000)) * 100)
  );

  const basePrice = state.activePlayer?.basePrice ?? state.config.minBasePrice;
  const hasBids = state.currentBid > 0;
  const minInc = Math.min(...(state.config.bidIncrements.length > 0 ? state.config.bidIncrements : [1]));
  const minNextBid = hasBids ? state.currentBid + minInc : basePrice;

  const sendBid = async (amount: number) => {
    setSubmitting(true);
    setBidError(null);
    const res = await onPlaceBid(amount);
    setSubmitting(false);
    if (!res.ok) {
      playErrorBuzz();
      setBidError(res.error || 'Bid rejected');
      setTimeout(() => setBidError(null), 3500);
    } else {
      setCustomBid('');
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number.parseInt(customBid, 10);
    if (!Number.isFinite(val)) return;
    sendBid(val);
  };

  return (
    <div className="space-y-4">
      {/* My Wallet & Squad Status Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-400">
            <Wallet className="h-3.5 w-3.5 text-emerald-400" />
            Remaining Budget
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-400 tabular-nums">${me.budgetRemaining}M</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Max Allowed Bid</div>
          <div className="mt-1 text-2xl font-black text-amber-300 tabular-nums">${me.maxAllowedBid}M</div>
          <div className="text-[10px] text-slate-500">Reserves ${state.config.minBasePrice}M/slot</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-400">
            <Shield className="h-3.5 w-3.5 text-sky-400" />
            My Squad
          </div>
          <div className="mt-1 text-2xl font-black text-white tabular-nums">
            {me.squadCount}
            <span className="text-sm font-semibold text-slate-400"> / {state.config.maxSquadSize}</span>
          </div>
          <div className="text-[10px] text-slate-500">Min required: {state.config.minSquadSize}</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Positions</div>
          <div className="mt-1.5 grid grid-cols-4 gap-1 text-center text-xs font-bold">
            <div className="rounded bg-amber-500/15 py-1 text-amber-300">GK {me.posCounts.GK}</div>
            <div className="rounded bg-sky-500/15 py-1 text-sky-300">DEF {me.posCounts.DEF}</div>
            <div className="rounded bg-emerald-500/15 py-1 text-emerald-300">MID {me.posCounts.MID}</div>
            <div className="rounded bg-rose-500/15 py-1 text-rose-300">FWD {me.posCounts.FWD}</div>
          </div>
        </div>
      </div>

      {/* Main Live Stage */}
      {state.activePlayer ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-4">
            <PlayerCard player={state.activePlayer} />

            {/* Countdown + Current Bid Box */}
            <div
              className={`rounded-2xl border p-5 transition ${
                isUrgent
                  ? 'border-red-500/70 bg-red-950/25 animate-urgent'
                  : isLeading
                    ? 'border-emerald-500/60 bg-emerald-950/25'
                    : 'border-slate-800 bg-slate-900'
              }`}
            >
              {/* Timer Bar */}
              <div className="flex items-center justify-between text-xs font-bold mb-2">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Clock className={`h-4 w-4 ${isUrgent ? 'text-red-400' : 'text-emerald-400'}`} />
                  {state.config.status === 'PAUSED'
                    ? 'AUCTION PAUSED'
                    : state.config.status === 'NOMINATED'
                      ? 'GET READY — STARTING SOON'
                      : isUrgent
                        ? 'GOING ONCE... GOING TWICE...'
                        : 'LIVE BIDDING OPEN'}
                </span>
                <span className={`text-lg font-black tabular-nums ${isUrgent ? 'text-red-400' : 'text-white'}`}>
                  {(remainingMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden mb-4">
                <div
                  className={`h-full transition-all duration-100 ${
                    isUrgent ? 'bg-red-500' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${timerPercent}%` }}
                />
              </div>

              {/* Current Bid Display */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-400">
                    {hasBids ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div className="text-4xl sm:text-5xl font-black text-white tabular-nums">
                    ${hasBids ? state.currentBid : basePrice}M
                  </div>
                </div>

                {hasBids && state.currentBidderName ? (
                  <div
                    className="flex items-center gap-3 rounded-xl border px-4 py-2.5"
                    style={{
                      borderColor: `${state.currentBidderColor ?? '#10b981'}66`,
                      backgroundColor: `${state.currentBidderColor ?? '#10b981'}18`,
                    }}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: state.currentBidderColor ?? '#10b981' }}
                    />
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">Leading</div>
                      <div className="text-lg font-black text-white leading-tight">
                        {state.currentBidderName} {isLeading && '(YOU)'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-700 bg-slate-950/60 px-4 py-2.5 text-sm font-semibold text-slate-400">
                    No bids placed yet
                  </div>
                )}
              </div>

              {/* Quick Bid Buttons */}
              <div className="mt-5 pt-4 border-t border-white/10 space-y-3">
                {isLeading ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 py-3.5 text-sm font-black text-emerald-300">
                    <CheckCircle2 className="h-5 w-5" />
                    You hold the highest bid! Waiting for rivals...
                  </div>
                ) : !hasBids ? (
                  <button
                    type="button"
                    disabled={!isBidding || submitting || basePrice > me.maxAllowedBid}
                    onClick={() => sendBid(basePrice)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-40 py-4 text-lg font-black text-slate-950 transition shadow-lg shadow-emerald-500/25"
                  >
                    <Gavel className="h-5 w-5" />
                    OPEN BID AT ${basePrice}M
                  </button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {state.config.bidIncrements.map((inc) => {
                      const target = state.currentBid + inc;
                      const cantAfford = target > me.maxAllowedBid;
                      return (
                        <button
                          key={inc}
                          type="button"
                          disabled={!isBidding || submitting || cantAfford}
                          onClick={() => sendBid(target)}
                          className="flex flex-col items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500 py-3 px-2 text-slate-950 transition shadow-lg shadow-emerald-500/15"
                        >
                          <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                            +${inc}M
                          </span>
                          <span className="text-xl font-black tabular-nums">${target}M</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Custom Bid Row */}
                {!isLeading && isBidding && (
                  <form onSubmit={handleCustomSubmit} className="flex gap-2">
                    <input
                      type="number"
                      min={minNextBid}
                      max={me.maxAllowedBid}
                      value={customBid}
                      onChange={(e) => setCustomBid(e.target.value)}
                      placeholder={`Custom bid ($${minNextBid}M – $${me.maxAllowedBid}M)`}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !customBid}
                      className="rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-5 py-2.5 text-sm font-black text-slate-950"
                    >
                      Bid
                    </button>
                  </form>
                )}

                {bidError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {bidError}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Live Bid Feed */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <Flame className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">Live Bid History</h3>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto max-h-96 pr-1">
              {state.recentBids.map((b, idx) => (
                <div
                  key={b.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                    idx === 0
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: b.managerColor }}
                    />
                    <span className="text-sm font-bold text-white truncate">{b.managerName}</span>
                  </div>
                  <span className="text-base font-black text-emerald-400 tabular-nums">${b.amount}M</span>
                </div>
              ))}
              {state.recentBids.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-500">
                  Be the first to place a bid on {state.activePlayer.name}!
                </div>
              )}
            </div>
          </div>
        </div>
      ) : state.lastBanner ? (
        <div
          className={`rounded-2xl border p-6 sm:p-8 animate-sold-pop ${
            state.lastBanner.status === 'SOLD'
              ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-950'
              : 'border-slate-700 bg-slate-900'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10">
            {state.lastBanner.player && (
              <FutShieldCard player={state.lastBanner.player} size="lg" />
            )}

            <div className="text-center sm:text-left">
              <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Lot Closed</div>
              <h2 className="mt-1 text-2xl sm:text-4xl font-black text-white">{state.lastBanner.playerName}</h2>
              <div className="mt-1 text-sm font-semibold text-slate-400">
                {state.lastBanner.playerOvr} OVR • {state.lastBanner.playerPosition}
                {state.lastBanner.player?.realClub ? ` • ${state.lastBanner.player.realClub}` : ''}
              </div>

              {state.lastBanner.status === 'SOLD' ? (
                <div
                  className="mt-5 inline-flex flex-col items-center sm:items-start rounded-2xl border px-7 py-4"
                  style={{
                    borderColor: `${state.lastBanner.managerColor ?? '#10b981'}66`,
                    backgroundColor: `${state.lastBanner.managerColor ?? '#10b981'}1a`,
                  }}
                >
                  <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-300">
                    SOLD FOR
                  </span>
                  <span className="text-4xl sm:text-5xl font-black text-emerald-400 tabular-nums">
                    ${state.lastBanner.soldPrice}M
                  </span>
                  <div className="mt-2 flex items-center gap-2 text-base font-black text-white">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: state.lastBanner.managerColor ?? '#10b981' }}
                    />
                    {state.lastBanner.managerName} ({state.lastBanner.managerClub})
                  </div>
                </div>
              ) : (
                <div className="mt-5 inline-block rounded-xl bg-amber-500/15 border border-amber-500/40 px-6 py-2.5 text-2xl font-black text-amber-300">
                  UNSOLD
                </div>
              )}

              <p className="mt-5 text-xs text-slate-500">Waiting for the Host to bring up the next player...</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-12 text-center">
          <Gavel className="h-12 w-12 text-emerald-400 mx-auto mb-3 opacity-80" />
          <h2 className="text-2xl font-black text-white">
            {state.config.status === 'COMPLETED' ? 'Auction Completed!' : 'Waiting in the Auction Lobby'}
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            {state.config.status === 'COMPLETED'
              ? 'Head to the FC27 Transfer Helper tab to view final squads and complete your in-game transfers.'
              : 'The Host will nominate the first player shortly. Check your budget and rival teams while you wait.'}
          </p>
        </div>
      )}

      {/* Manager's Live FUT Draft Football Field & Bench */}
      <SquadPitchBuilder
        managerId={me.id}
        managerName={me.name}
        clubName={me.clubName}
        squadCount={me.squadCount}
        soldCount={state.stats.soldCount}
      />
    </div>
  );
};
