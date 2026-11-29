// Ember Clash — synthesized sound effects, no audio files.
//
// A WebAudio context is created on the first user gesture (browsers forbid
// sound before one). Every effect is described once, as data, in EFFECTS:
// a list of sound specs the player below renders, so adding or tuning an
// effect means editing a table row, never the playback code. A spec is
// either a tone (an oscillator that may slide in pitch) or a noise burst
// (white noise through a band-pass filter that may sweep); `delay` staggers
// one note after the others, for the win arpeggio. No audio files are
// loaded, so the game stays a handful of static files.

export function createAudio() {
  let ctx = null; // the shared AudioContext, made lazily
  let muted = false;

  // The context, or null where the browser gives none.
  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // Render one tone spec: an oscillator fading out over spec.dur.
  function playTone(c, spec) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freq, c.currentTime);
    if (spec.slide) osc.frequency.exponentialRampToValueAtTime(spec.slide, c.currentTime + spec.dur);
    g.gain.setValueAtTime(spec.gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + spec.dur);
    osc.connect(g).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + spec.dur);
  }

  // Render one noise spec: white noise through a band-pass filter.
  function playNoise(c, spec) {
    const len = Math.max(1, Math.floor(c.sampleRate * spec.dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(spec.freq, c.currentTime);
    if (spec.slide) filter.frequency.exponentialRampToValueAtTime(spec.slide, c.currentTime + spec.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(spec.gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + spec.dur);
    src.connect(filter).connect(g).connect(c.destination);
    src.start();
  }

  // Render one spec, now or after its delay.
  function playSpec(spec) {
    const c = ensure();
    if (!c || muted) return;
    const run = () => {
      if (spec.kind === 'tone') playTone(c, spec);
      else playNoise(c, spec);
    };
    if (spec.delay) setTimeout(run, spec.delay);
    else run();
  }

  // Play every spec of a named effect.
  function play(name) {
    for (const spec of EFFECTS[name]) playSpec(spec);
  }

  return {
    // Call on the first gesture so later effects have a context to play in.
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    punch() {
      play('punch');
    },
    kick() {
      play('kick');
    },
    block() {
      play('block');
    },
    special() {
      play('special');
    },
    ko() {
      play('ko');
    },
    bell() {
      play('bell');
    },
    win() {
      play('win');
    },
  };
}

// Every effect, as data: a thump (noise) under a falling tone for the hits,
// a bright square blip for a block, a sweeping noise for the special, and a
// three-note rising arpeggio for the win.
const EFFECTS = {
  punch: [
    { kind: 'noise', dur: 0.09, freq: 900, gain: 0.5 },
    { kind: 'tone', freq: 160, dur: 0.1, type: 'sine', gain: 0.5, slide: 70 },
  ],
  kick: [
    { kind: 'noise', dur: 0.12, freq: 500, gain: 0.55 },
    { kind: 'tone', freq: 120, dur: 0.14, type: 'sine', gain: 0.55, slide: 50 },
  ],
  block: [
    { kind: 'tone', freq: 1400, dur: 0.06, type: 'square', gain: 0.12 },
    { kind: 'noise', dur: 0.05, freq: 3200, gain: 0.2 },
  ],
  special: [
    { kind: 'noise', dur: 0.35, freq: 400, gain: 0.4, slide: 2400 },
    { kind: 'tone', freq: 220, dur: 0.3, type: 'sawtooth', gain: 0.12, slide: 660 },
  ],
  ko: [
    { kind: 'noise', dur: 0.5, freq: 220, gain: 0.7, slide: 60 },
    { kind: 'tone', freq: 90, dur: 0.5, type: 'sine', gain: 0.7, slide: 30 },
  ],
  bell: [
    { kind: 'tone', freq: 880, dur: 0.5, type: 'sine', gain: 0.25 },
    { kind: 'tone', freq: 1320, dur: 0.4, type: 'sine', gain: 0.14 },
  ],
  win: [
    { kind: 'tone', freq: 523, dur: 0.16, type: 'triangle', gain: 0.25 },
    { kind: 'tone', freq: 659, dur: 0.16, type: 'triangle', gain: 0.25, delay: 140 },
    { kind: 'tone', freq: 784, dur: 0.3, type: 'triangle', gain: 0.28, delay: 280 },
  ],
};
