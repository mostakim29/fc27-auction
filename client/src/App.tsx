import React, { useEffect, useRef, useState } from 'react';
import { socket } from './socket';
import { AuctionStateSnapshot } from './types';
import { JoinScreen } from './components/JoinScreen';
import { LiveAuctionStage } from './components/LiveAuctionStage';
import { HostDashboard } from './components/HostDashboard';
import { SquadsDrawer } from './components/SquadsDrawer';
import { TransferHelper } from './components/TransferHelper';
import { BigScreenView } from './components/BigScreenView';
import {
  isSoundMuted,
  playAntiSnipeReset,
  playBidChime,
  playCountdownTick,
  playMyBidSound,
  playOutbidAlert,
  playPlayerWalkout,
  playSoldGavel,
  playUnsoldTone,
  playYouWonFanfare,
  setSoundMuted,
} from './utils/sound';
import {
  ArrowLeftRight,
  Crown,
  Gavel,
  LogOut,
  Monitor,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

type SessionRole =
  | { kind: 'none' }
  | { kind: 'manager'; managerId: number; pin: string }
  | { kind: 'host'; pin: string }
  | { kind: 'tv' };

const SESSION_KEY = 'fc27_auction_session_v1';

export default function App() {
  const [state, setState] = useState<AuctionStateSnapshot | null>(null);
  const [role, setRole] = useState<SessionRole>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) return JSON.parse(saved) as SessionRole;
    } catch {
      // ignore
    }
    return { kind: 'none' };
  });
  const [navTab, setNavTab] = useState<'stage' | 'squads' | 'transfers'>('stage');
  const [muted, setMuted] = useState(isSoundMuted());
  const [remainingMs, setRemainingMs] = useState(0);

  const serverOffsetRef = useRef(0);
  const prevBidIdRef = useRef<number | null>(null);
  const prevBidderIdRef = useRef<number | null>(null);
  const prevActivePlayerIdRef = useRef<number | null>(null);
  const prevTimerEndsAtRef = useRef<number | null>(null);
  const prevBannerTsRef = useRef<number | null>(null);
  const lastTickSecRef = useRef<number | null>(null);

  // Persist session role
  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(role));
    } catch {
      // ignore
    }
  }, [role]);

  // Connect & listen to state updates
  useEffect(() => {
    const onState = (snapshot: AuctionStateSnapshot) => {
      serverOffsetRef.current = snapshot.serverTime - Date.now();
      setState(snapshot);

      const myId = role.kind === 'manager' ? role.managerId : null;

      // 1. New player walkout fanfare
      const activeId = snapshot.activePlayer?.id ?? null;
      if (activeId !== null && prevActivePlayerIdRef.current !== null && activeId !== prevActivePlayerIdRef.current) {
        playPlayerWalkout(snapshot.activePlayer?.ovr ?? 80);
      }
      prevActivePlayerIdRef.current = activeId;

      // 2. Bid sound effects (My Bid vs Outbid Alert vs Rival Bid + Anti-Snipe reset)
      const latestBid = snapshot.recentBids[0];
      if (latestBid && prevBidIdRef.current !== null && latestBid.id !== prevBidIdRef.current) {
        if (myId !== null && latestBid.managerId === myId) {
          playMyBidSound();
        } else if (myId !== null && prevBidderIdRef.current === myId && latestBid.managerId !== myId) {
          playOutbidAlert();
        } else {
          playBidChime();
        }

        // Detect anti-snipe timer extension
        if (
          snapshot.timerEndsAt !== null &&
          prevTimerEndsAtRef.current !== null &&
          snapshot.timerEndsAt > prevTimerEndsAtRef.current + 1200
        ) {
          setTimeout(() => playAntiSnipeReset(), 110);
        }
      }
      prevBidIdRef.current = latestBid ? latestBid.id : null;
      prevBidderIdRef.current = latestBid ? latestBid.managerId : null;
      prevTimerEndsAtRef.current = snapshot.timerEndsAt;

      // 3. SOLD / UNSOLD fanfare (extra victory fanfare if YOU won!)
      if (snapshot.lastBanner && snapshot.lastBanner.timestamp !== prevBannerTsRef.current) {
        if (prevBannerTsRef.current !== null) {
          if (snapshot.lastBanner.status === 'SOLD') {
            if (myId !== null && snapshot.lastBanner.player?.managerId === myId) {
              playYouWonFanfare();
            } else {
              playSoldGavel();
            }
          } else {
            playUnsoldTone();
          }
        }
        prevBannerTsRef.current = snapshot.lastBanner.timestamp;
      }
    };

    const reauthOnConnect = () => {
      if (role.kind === 'manager') {
        socket.emit('auth:manager', { managerId: role.managerId, pin: role.pin });
      } else if (role.kind === 'host') {
        socket.emit('auth:host', { pin: role.pin });
      }
    };

    socket.on('state:update', onState);
    socket.on('connect', reauthOnConnect);

    // Fetch initial state immediately via REST as fallback
    fetch('/api/state')
      .then((r) => r.json())
      .then((s) => onState(s))
      .catch(() => {});

    if (socket.connected) reauthOnConnect();

    // Keep-alive HTTP ping every 5 minutes while any tab is open (prevents Render free-tier sleep mid-auction)
    const keepAlive = setInterval(() => {
      fetch('/api/health').catch(() => {});
    }, 5 * 60 * 1000);

    return () => {
      clearInterval(keepAlive);
      socket.off('state:update', onState);
      socket.off('connect', reauthOnConnect);
    };
  }, [role]);

  // Smooth local countdown synced to server clock
  useEffect(() => {
    const interval = setInterval(() => {
      if (!state) return;
      if (state.config.status === 'BIDDING' && state.timerEndsAt !== null) {
        const syncedNow = Date.now() + serverOffsetRef.current;
        const ms = Math.max(0, state.timerEndsAt - syncedNow);
        setRemainingMs(ms);

        const sec = Math.ceil(ms / 1000);
        if (sec <= 5 && sec > 0 && sec !== lastTickSecRef.current) {
          playCountdownTick(sec);
          lastTickSecRef.current = sec;
        } else if (sec > 5) {
          lastTickSecRef.current = null;
        }
      } else {
        setRemainingMs(state.timerRemainingMs);
        lastTickSecRef.current = null;
      }
    }, 100);
    return () => clearInterval(interval);
  }, [state]);

  const handleJoinManager = (managerId: number, pin: string): Promise<string | null> => {
    return new Promise((resolve) => {
      socket.emit('auth:manager', { managerId, pin }, (res: { ok: boolean; error?: string }) => {
        if (res?.ok) {
          setRole({ kind: 'manager', managerId, pin });
          setNavTab('stage');
          resolve(null);
        } else {
          resolve(res?.error || 'Incorrect PIN');
        }
      });
    });
  };

  const handleJoinHost = (pin: string): Promise<string | null> => {
    return new Promise((resolve) => {
      socket.emit('auth:host', { pin }, (res: { ok: boolean; error?: string }) => {
        if (res?.ok) {
          setRole({ kind: 'host', pin });
          setNavTab('stage');
          resolve(null);
        } else {
          resolve(res?.error || 'Incorrect Host PIN');
        }
      });
    });
  };

  const handlePlaceBid = (amount: number): Promise<{ ok: boolean; error?: string }> => {
    return new Promise((resolve) => {
      socket.emit('bid:place', { amount }, (res: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false, error: 'Connection error' });
      });
    });
  };

  const handleEmitHost = (event: string, payload?: unknown): Promise<{ ok: boolean; error?: string }> => {
    return new Promise((resolve) => {
      socket.emit(event, payload ?? {}, (res: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false, error: 'Connection error' });
      });
    });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  if (!state) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Connecting to FC27 Auction Server...
      </div>
    );
  }

  if (role.kind === 'none') {
    return (
      <JoinScreen
        state={state}
        onJoinManager={handleJoinManager}
        onJoinHost={handleJoinHost}
        onOpenTV={() => setRole({ kind: 'tv' })}
      />
    );
  }

  if (role.kind === 'tv') {
    return <BigScreenView state={state} remainingMs={remainingMs} onExit={() => setRole({ kind: 'none' })} />;
  }

  const currentManager =
    role.kind === 'manager' ? state.managers.find((m) => m.id === role.managerId) ?? null : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="h-5 w-5 text-emerald-400 shrink-0" />
            <span className="font-black text-white truncate">{state.config.name}</span>
            {role.kind === 'host' && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                <Crown className="h-3 w-3" /> HOST
              </span>
            )}
            {currentManager && (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-black text-slate-950"
                style={{ backgroundColor: currentManager.color }}
              >
                {currentManager.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setNavTab('stage')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                navTab === 'stage' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Gavel className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{role.kind === 'host' ? 'Host Console' : 'Live Stage'}</span>
            </button>
            <button
              onClick={() => setNavTab('squads')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                navTab === 'squads' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Squads</span>
            </button>
            <button
              onClick={() => setNavTab('transfers')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                navTab === 'transfers' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">FC27 Transfers</span>
            </button>

            <button
              onClick={() => setRole({ kind: 'tv' })}
              title="Big Screen TV Mode"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Monitor className="h-4 w-4" />
            </button>
            <button
              onClick={toggleMute}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setRole({ kind: 'none' })}
              title="Switch User / Logout"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5">
        {navTab === 'stage' && role.kind === 'host' && (
          <HostDashboard
            state={state}
            hostPin={role.pin}
            remainingMs={remainingMs}
            onEmitHost={handleEmitHost}
            onOpenTransfers={() => setNavTab('transfers')}
          />
        )}
        {navTab === 'stage' && role.kind === 'manager' && currentManager && (
          <LiveAuctionStage
            state={state}
            me={currentManager}
            remainingMs={remainingMs}
            onPlaceBid={handlePlaceBid}
          />
        )}
        {navTab === 'squads' && (
          <SquadsDrawer state={state} highlightManagerId={currentManager?.id ?? null} />
        )}
        {navTab === 'transfers' && <TransferHelper state={state} />}
      </main>
    </div>
  );
}
