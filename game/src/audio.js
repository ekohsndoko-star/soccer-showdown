// All sound is synthesised with WebAudio: no audio files, no network.
// The context is created lazily on the first user gesture, so a page that
// is only being screenshotted never needs one.

export function createAudio() {
  let ctx = null;
  let noiseBuf = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function tone(freqFrom, freqTo, seconds, type, gain) {
    const c = ensure();
    if (!c) return;
    const osc = c.createOscillator();
    const amp = c.createGain();
    const now = c.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + seconds);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(amp);
    amp.connect(c.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, gain, filterFreq) {
    const c = ensure();
    if (!c) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const amp = c.createGain();
    const now = c.currentTime;
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(c.destination);
    src.start(now);
    src.stop(now + seconds + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    kick() {
      tone(160, 45, 0.14, 'sine', 0.5);
      noise(0.06, 0.18, 900);
    },
    pass() {
      tone(320, 180, 0.08, 'triangle', 0.25);
    },
    bounce() {
      tone(220, 110, 0.07, 'sine', 0.18);
    },
    whistle(times) {
      const c = ensure();
      if (!c) return;
      for (let i = 0; i < times; i += 1) {
        const at = c.currentTime + i * 0.28;
        const osc = c.createOscillator();
        const amp = c.createGain();
        osc.type = 'square';
        osc.frequency.value = 2350;
        amp.gain.setValueAtTime(0.12, at);
        amp.gain.setValueAtTime(0.12, at + 0.18);
        amp.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
        osc.connect(amp);
        amp.connect(c.destination);
        osc.start(at);
        osc.stop(at + 0.24);
      }
    },
    cheer() {
      // A rising crowd swell: filtered noise plus a little three-note lift.
      noise(1.4, 0.3, 1100);
      tone(523, 523, 0.16, 'triangle', 0.2);
      setTimeout(() => tone(659, 659, 0.16, 'triangle', 0.2), 110);
      setTimeout(() => tone(784, 784, 0.3, 'triangle', 0.22), 220);
    },
    click() {
      tone(660, 520, 0.05, 'square', 0.12);
    },
  };
}
