import React, { useState } from 'react';
import { AuctionStateSnapshot } from '../types';
import { Crown, Monitor, Shield, Trophy, Users, Wifi } from 'lucide-react';

interface JoinScreenProps {
  state: AuctionStateSnapshot;
  onJoinManager: (managerId: number, pin: string) => Promise<string | null>;
  onJoinHost: (pin: string) => Promise<string | null>;
  onOpenTV: () => void;
}

export const JoinScreen: React.FC<JoinScreenProps> = ({
  state,
  onJoinManager,
  onJoinHost,
  onOpenTV,
}) => {
  const [tab, setTab] = useState<'manager' | 'host'>('manager');
  const [selectedManagerId, setSelectedManagerId] = useState<number | null>(
    state.managers[0]?.id ?? null
  );
  const [pin, setPin] = useState('');
  const [hostPin, setHostPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleManagerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManagerId) return;
    setLoading(true);
    setError(null);
    const err = await onJoinManager(selectedManagerId, pin);
    setLoading(false);
    if (err) setError(err);
  };

  const handleHostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const err = await onJoinHost(hostPin);
    setLoading(false);
    if (err) setError(err);
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/50 via-slate-950 to-slate-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">
            <Trophy className="h-3.5 w-3.5" />
            Live Multiplayer Auction
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
            {state.config.name}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Budget: <strong className="text-emerald-400">${state.config.startingBudget}M</strong> •
            Squad: <strong className="text-slate-200">{state.config.minSquadSize}–{state.config.maxSquadSize}</strong> players •
            Pool: <strong className="text-slate-200">{state.stats.totalPlayers}</strong> players
          </p>
        </div>

        {/* Role Switcher */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 backdrop-blur p-6 shadow-2xl">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950/80 border border-slate-800 mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('manager');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                tab === 'manager'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              Join as Manager
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('host');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                tab === 'host'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Crown className="h-4 w-4" />
              Host / Auctioneer
            </button>
          </div>

          {tab === 'manager' ? (
            <form onSubmit={handleManagerSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Select Your Team
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {state.managers.map((m) => {
                    const selected = m.id === selectedManagerId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedManagerId(m.id)}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                          selected
                            ? 'border-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-400/50'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="h-9 w-9 rounded-lg flex items-center justify-center font-black text-slate-950 shrink-0"
                            style={{ backgroundColor: m.color }}
                          >
                            <Shield className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{m.name}</div>
                            <div className="text-xs text-slate-400 truncate">{m.clubName}</div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <div className="text-xs font-bold text-emerald-400">${m.budgetRemaining}M</div>
                          <div className="flex items-center justify-end gap-1 text-[10px] text-slate-400">
                            <Wifi
                              className={`h-3 w-3 ${m.isConnected ? 'text-emerald-400' : 'text-slate-600'}`}
                            />
                            {m.squadCount} plyr
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Personal PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter your 4-digit PIN (e.g. 1001)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  required
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !selectedManagerId}
                className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 py-3.5 text-base font-black text-slate-950 transition shadow-lg shadow-emerald-500/20"
              >
                {loading ? 'Joining...' : 'Enter Auction Room'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleHostSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Host Password
                </label>
                <input
                  type="password"
                  value={hostPin}
                  onChange={(e) => setHostPin(e.target.value)}
                  placeholder="Enter Host Password"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  required
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 py-3.5 text-base font-black text-slate-950 transition shadow-lg shadow-amber-400/20"
              >
                {loading ? 'Verifying...' : 'Open Host Command Center'}
              </button>
            </form>
          )}

          {/* Big Screen / TV Button */}
          <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-400">
              Casting to a TV or projector in the room?
            </span>
            <button
              type="button"
              onClick={onOpenTV}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 transition"
            >
              <Monitor className="h-4 w-4 text-sky-400" />
              Big Screen View
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
