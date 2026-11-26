// Synthesized short broadcast auction sound effects using Web Audio API.
// Zero external asset dependencies; respects browser audio autoplay restrictions.

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAuctionAudio(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return true;
}

/**
 * Plays a short, crisp IPL-style gavel tap + warm championship chime (~0.75s) for SOLD.
 */
export function playSoldSound(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  const now = ctx.currentTime;

  // 1. Short crisp gavel impact (low-mid percussive thump)
  const gavelOsc = ctx.createOscillator();
  const gavelGain = ctx.createGain();
  gavelOsc.type = "triangle";
  gavelOsc.frequency.setValueAtTime(190, now);
  gavelOsc.frequency.exponentialRampToValueAtTime(62, now + 0.09);
  gavelGain.gain.setValueAtTime(0.32, now);
  gavelGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  gavelOsc.connect(gavelGain);
  gavelGain.connect(ctx.destination);
  gavelOsc.start(now);
  gavelOsc.stop(now + 0.13);

  // 2. Clean 3-note golden celebration chime (C5 -> E5 -> G5)
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((freq, idx) => {
    const start = now + 0.08 + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.48);
  });
}

/**
 * Plays a subtle, short two-note descending broadcast tone (~0.42s) for UNSOLD.
 */
export function playUnsoldSound(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  const now = ctx.currentTime;
  const notes = [330, 247];
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.26);
  });
}
