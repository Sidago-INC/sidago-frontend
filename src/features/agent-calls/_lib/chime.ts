/**
 * A short two-note chime when a dialer call connects, so an agent looking at
 * another window still notices (dialers commonly sound an alert on connect).
 * No audio file: two sine tones from the Web Audio API. Silently does nothing
 * where audio is unavailable or blocked.
 */
export function playChime(): void {
  try {
    const Ctx: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const tone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + start;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    };
    tone(880, 0, 0.18);
    tone(1320, 0.2, 0.28);
    setTimeout(() => void ctx.close(), 900);
  } catch {
    // No audio available: the visual pop is enough.
  }
}
