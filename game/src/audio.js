// Sound, synthesized live with WebAudio: no audio files, nothing to load.
// Every sound is a short oscillator blip, so the game stays silent until the
// pilot's first keypress unlocks the audio context.

/** Create the sound board. Call `unlock()` from a user gesture. */
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function blip(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    /** Unlock the audio context (call from a keypress or click). */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    discovery() {
      blip(660, 0.35, 'sine', 0.12, 990);
      setTimeout(() => blip(990, 0.3, 'sine', 0.08, 1320), 90);
    },
    anomaly() {
      blip(440, 0.5, 'triangle', 0.1, 220);
    },
    collision() {
      blip(120, 0.25, 'square', 0.12, 60);
    },
    docked() {
      blip(520, 0.2, 'sine', 0.09, 780);
    },
    win() {
      [523, 659, 784, 1046].forEach((note, i) => {
        setTimeout(() => blip(note, 0.4, 'sine', 0.1), i * 130);
      });
    },
    lose() {
      blip(330, 0.7, 'sawtooth', 0.08, 110);
    },
  };
}
