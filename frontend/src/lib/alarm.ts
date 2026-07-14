let audioCtx: AudioContext | null = null;

// Synthesized two-tone siren beep — no external audio file needed.
export function playAlarmSound() {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.connect(gain);
    gain.connect(ctx.destination);

    gain.gain.setValueAtTime(0.12, now);
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(660, now + 0.15);
    osc.frequency.setValueAtTime(880, now + 0.3);
    osc.frequency.setValueAtTime(660, now + 0.45);
    gain.gain.setValueAtTime(0.12, now + 0.55);
    gain.gain.linearRampToValueAtTime(0, now + 0.7);

    osc.start(now);
    osc.stop(now + 0.75);
  } catch {
    // Audio might be blocked by browser autoplay policy — this is a demo nicety, not core functionality.
  }
}
