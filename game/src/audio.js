// Sound, 100% synthesised with WebAudio: no audio files, no network. The context is created
// on the first user gesture; every call before that is a no-op.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return context;
    }
    try {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(now);
  }

  return {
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
    kick() {
      tone(140, 0.09, 'sine', 0.5, 60);
      noise(0.05, 0.25, 900);
    },
    shoot() {
      tone(180, 0.12, 'sine', 0.55, 70);
      noise(0.08, 0.3, 1400);
    },
    whistle(long) {
      const ctx = ensure();
      if (muted || !ctx) return;
      const now = ctx.currentTime;
      const bursts = long ? [0, 0.28, 0.56] : [0];
      for (const offset of bursts) {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2350, now + offset);
        osc.frequency.linearRampToValueAtTime(2550, now + offset + 0.1);
        osc.frequency.linearRampToValueAtTime(2350, now + offset + 0.2);
        amp.gain.setValueAtTime(0.12, now + offset);
        amp.gain.setValueAtTime(0.12, now + offset + 0.2);
        amp.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.26);
      }
    },
    goal() {
      noise(1.4, 0.4, 2400);
      tone(523, 0.5, 'triangle', 0.25);
      tone(659, 0.5, 'triangle', 0.25);
      tone(784, 0.7, 'triangle', 0.3);
    },
    click() {
      tone(660, 0.05, 'square', 0.12);
    },
  };
}
