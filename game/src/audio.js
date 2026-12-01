// audio.js — tiny WebAudio synth: every sound is made from oscillators and noise,
// no samples, no network. Sounds are short and readable so danger can be heard:
// a rustle before the stalker lunges, a knock for building, a hiss for the flare.

let ctx = null;
let rainGain = null;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Rain: looped filtered noise, gain driven by the weather.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 900;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    src.connect(filt).connect(rainGain).connect(ctx.destination);
    src.start();
  } catch { ctx = null; }
}

export function setRain(level) {
  if (rainGain && ctx) rainGain.gain.setTargetAtTime(level * 0.05, ctx.currentTime, 0.4);
}

function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.1, freq = 1200, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  gather() { tone(520, 0.08, 'triangle', 0.08, 160); noise(0.06, 0.05, 2400); },
  eat() { tone(140, 0.1, 'sine', 0.14, -40); tone(120, 0.1, 'sine', 0.12, -30, 0.13); },
  feed() { tone(300, 0.12, 'sine', 0.1, 90); tone(380, 0.14, 'sine', 0.09, 60, 0.1); },
  build() { noise(0.05, 0.16, 700); tone(180, 0.07, 'square', 0.07, -60, 0.02); noise(0.05, 0.14, 700, 0.16); tone(170, 0.07, 'square', 0.07, -60, 0.18); noise(0.06, 0.18, 650, 0.32); },
  error() { tone(110, 0.16, 'sawtooth', 0.06, -30); },
  flare() { noise(0.5, 0.16, 3000); tone(900, 0.3, 'sine', 0.05, 500); },
  rustle() { noise(0.35, 0.1, 1800); noise(0.3, 0.08, 1500, 0.2); },
  screech() { tone(1150, 0.28, 'sawtooth', 0.07, -700); },
  hit() { noise(0.09, 0.2, 500); tone(90, 0.12, 'sine', 0.16, -30); },
  kill() { noise(0.12, 0.22, 380); tone(70, 0.22, 'sine', 0.2, -25); tone(196, 0.1, 'triangle', 0.06, -60, 0.02); },
  calm() { tone(196, 0.5, 'sine', 0.045, -20); tone(147, 0.6, 'sine', 0.038, -10, 0.18); },
  jab() { noise(0.07, 0.1, 2600); },
  hurt() { tone(220, 0.18, 'triangle', 0.12, -120); },
  dawn() { tone(660, 0.1, 'sine', 0.06, 120); tone(880, 0.12, 'sine', 0.06, 80, 0.12); },
  win() { tone(523, 0.16, 'triangle', 0.1); tone(659, 0.16, 'triangle', 0.1, 0, 0.14); tone(784, 0.3, 'triangle', 0.1, 0, 0.28); },
  lose() { tone(300, 0.4, 'triangle', 0.1, -140); tone(190, 0.6, 'triangle', 0.09, -80, 0.3); },
};
