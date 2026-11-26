// Synthesised sound, no audio files: a WebAudio engine hum that follows the
// throttle, a chime for each ring, a thud for a crash and a short fanfare
// for a landing. Everything is created lazily on the first user gesture,
// because browsers will not start audio before one.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 70;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 140;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function note(frequency, at, duration, type, volume) {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  return {
    /** Call from any user gesture: unlocks audio and starts the engine hum. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
    },
    setMuted(value) {
      muted = value;
      if (engineGain) engineGain.gain.value = muted ? 0 : 0.05;
    },
    isMuted() {
      return muted;
    },
    /** Engine hum follows throttle and speed; silent before unlock. */
    engine(throttle, speed, running) {
      if (!started || !context || muted) return;
      const target = running ? 0.028 + throttle * 0.045 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.1);
      const freq = 55 + throttle * 65 + speed * 0.25;
      engineOsc.frequency.setTargetAtTime(freq, context.currentTime, 0.1);
      engineOsc2.frequency.setTargetAtTime(freq * 2.02, context.currentTime, 0.1);
    },
    ring() {
      if (!context || muted) return;
      const now = context.currentTime;
      note(880, now, 0.28, 'sine', 0.22);
      note(1318, now + 0.09, 0.35, 'sine', 0.18);
    },
    crash() {
      if (!context || muted) return;
      const now = context.currentTime;
      const length = Math.floor(context.sampleRate * 0.5);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      gain.gain.value = 0.5;
      source.connect(gain);
      gain.connect(context.destination);
      source.start(now);
      note(55, now, 0.5, 'sine', 0.4);
    },
    fanfare() {
      if (!context || muted) return;
      const now = context.currentTime;
      [523, 659, 784, 1046].forEach((freq, i) => note(freq, now + i * 0.11, 0.4, 'triangle', 0.2));
    },
    click() {
      if (!context || muted) return;
      note(660, context.currentTime, 0.08, 'square', 0.08);
    },
  };
}
