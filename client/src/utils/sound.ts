let audioCtx: AudioContext | null = null;
let muted = false;

export function setSoundMuted(isMuted: boolean) {
  muted = isMuted;
}

export function isSoundMuted(): boolean {
  return muted;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) audioCtx = new AudioCtx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  ctx: AudioContext,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number | null,
  startOffset: number,
  duration: number,
  volume = 0.14
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
  }
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Dramatic walkout sting when a new player enters the block (extra hype for 88+ Marquee!) */
export function playPlayerWalkout(ovr: number) {
  const ctx = getCtx();
  if (!ctx) return;
  // Stadium bass drop
  tone(ctx, 'sine', 130, 58, 0, 0.35, 0.22);
  if (ovr >= 88) {
    // Golden TOTY/Marquee rising chord arpeggio
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, i) => tone(ctx, 'triangle', f, null, 0.06 + i * 0.055, 0.32, 0.13));
  } else {
    // Crisp broadcast intro triad
    [392, 493.88, 587.33].forEach((f, i) => tone(ctx, 'triangle', f, null, 0.05 + i * 0.06, 0.25, 0.11));
  }
}

/** Confident double lock-in chime when YOU become the highest bidder */
export function playMyBidSound() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'triangle', 587.33, 783.99, 0, 0.09, 0.15);
  tone(ctx, 'triangle', 880, 1174.66, 0.08, 0.14, 0.16);
}

/** Urgent two-tone alert when a rival OUTBIDS YOU */
export function playOutbidAlert() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'sawtooth', 740, 520, 0, 0.11, 0.11);
  tone(ctx, 'sawtooth', 580, 390, 0.12, 0.16, 0.13);
}

/** Clean broadcast chime when another manager bids (and you weren't leading) */
export function playBidChime() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'triangle', 660, 920, 0, 0.12, 0.12);
}

/** Rising synth pulse when a last-second bid triggers Anti-Snipe timer reset */
export function playAntiSnipeReset() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'sine', 420, 1040, 0, 0.18, 0.12);
}

/** Escalating countdown ticks for final 5 seconds */
export function playCountdownTick(secondsLeft = 3) {
  const ctx = getCtx();
  if (!ctx) return;
  const freq = secondsLeft <= 1 ? 1240 : secondsLeft === 2 ? 1040 : secondsLeft === 3 ? 880 : 720;
  const vol = secondsLeft <= 3 ? 0.13 : 0.08;
  tone(ctx, 'sine', freq, null, 0, 0.075, vol);
}

/** Triumphant stadium fanfare when YOU win the player */
export function playYouWonFanfare() {
  const ctx = getCtx();
  if (!ctx) return;
  // Gavel strike + bright victory chord
  tone(ctx, 'sine', 160, 65, 0, 0.14, 0.22);
  const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  fanfare.forEach((f, idx) => tone(ctx, 'triangle', f, null, 0.05 + idx * 0.065, 0.42, 0.16));
}

/** Auctioneer gavel double-knock + chord when another manager wins */
export function playSoldGavel() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'sine', 180, 75, 0, 0.1, 0.2);
  tone(ctx, 'sine', 180, 75, 0.13, 0.12, 0.22);
  [523.25, 659.25, 783.99].forEach((f, idx) => tone(ctx, 'triangle', f, null, 0.22 + idx * 0.05, 0.3, 0.12));
}

/** Subtle error thud if your bid is rejected */
export function playErrorBuzz() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'square', 200, 140, 0, 0.12, 0.07);
}

/** Descending muted tone when a player goes unsold */
export function playUnsoldTone() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 'sawtooth', 280, 175, 0, 0.28, 0.09);
}
