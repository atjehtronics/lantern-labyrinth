// audio.js — tiny WebAudio synth: soft footsteps, key chimes, gate fanfare.
// No audio files, no network; everything is oscillators and envelopes.

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** One soft note with a bell-like decay. */
function note(freq, { at = 0, dur = 0.35, gain = 0.12, type = "sine" } = {}) {
  if (!enabled) return;
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playStep() { note(190 + Math.random() * 40, { dur: 0.07, gain: 0.025, type: "triangle" }); }
export function playBump() { note(95, { dur: 0.12, gain: 0.07, type: "square" }); }
export function playThorn() {
  note(320, { dur: 0.16, gain: 0.09, type: "sawtooth" });
  note(210, { at: 0.09, dur: 0.22, gain: 0.09, type: "sawtooth" });
}
export function playFirefly() {
  note(1318, { dur: 0.3, gain: 0.08 });
  note(1760, { at: 0.08, dur: 0.4, gain: 0.07 });
}
export function playKey() {
  [880, 1174, 1568].forEach((f, i) => note(f, { at: i * 0.09, dur: 0.5, gain: 0.1 }));
}
export function playFlare() {
  note(523, { dur: 0.5, gain: 0.06, type: "triangle" });
  note(784, { at: 0.1, dur: 0.6, gain: 0.06, type: "triangle" });
  note(1046, { at: 0.2, dur: 0.7, gain: 0.05, type: "triangle" });
}
export function playGateLocked() {
  note(220, { dur: 0.25, gain: 0.09, type: "square" });
  note(185, { at: 0.16, dur: 0.35, gain: 0.09, type: "square" });
}
export function playWin() {
  [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
    note(f, { at: i * 0.13, dur: 0.65, gain: 0.11, type: "triangle" }));
}
