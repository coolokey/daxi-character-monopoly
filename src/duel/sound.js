export const SETTINGS_STORAGE_KEY = 'daxi-settings';
export const DEFAULT_SFX_VOLUME = 0.28;
const MAX_SYNTH_VOICES = 4;
const ANSWER_COOLDOWN_MS = 220;
const AIM_TICK_THROTTLE_MS = 48;

function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage || null : null;
  } catch {
    return null;
  }
}

export function readStoredMute(customStorage = null) {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.muted);
  } catch {
    return false;
  }
}

export function persistStoredMute(muted, customStorage = null) {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next = {
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
      muted: Boolean(muted),
      volume: Number.isFinite(Number(parsed?.volume)) ? Number(parsed.volume) : DEFAULT_SFX_VOLUME,
      musicVolume: Number.isFinite(Number(parsed?.musicVolume)) ? Number(parsed.musicVolume) : 0.4,
      reduced: typeof parsed?.reduced === 'boolean' ? parsed.reduced : false,
    };
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/**
 * Shared pure-WebAudio synthesizer for the three duel minigames.
 * Lazily unlocks AudioContext only after an explicit user gesture, respects mute persistence,
 * enforces low gentle default gain, and prevents multi-click / drag audio spam.
 */
export function createDuelSoundManager({
  getAudioContextClass = () => globalThis.AudioContext ?? globalThis.webkitAudioContext,
  storage = null,
  now = () => Date.now(),
  onMuteSync = null,
  initialMuted = null,
  initialVolume = DEFAULT_SFX_VOLUME,
} = {}) {
  let ctx = null;
  let masterGain = null;
  let unlocked = false;
  let muted = typeof initialMuted === 'boolean' ? initialMuted : readStoredMute(storage);
  let volume = (() => {
    const n = Number(initialVolume);
    if (!Number.isFinite(n)) return DEFAULT_SFX_VOLUME;
    if (n <= 0) return 0;
    return Math.min(0.6, n);
  })();
  const activeVoices = new Set();
  const lastCueTime = new Map();

  function ensureContext() {
    if (!unlocked) return null;
    const AudioCtx = getAudioContextClass?.();
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }
    if (!masterGain && typeof ctx.createGain === 'function') {
      masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);
    }
    if (masterGain?.gain) {
      masterGain.gain.value = muted || volume <= 0 ? 0 : volume;
    }
    return ctx;
  }

  function silenceAll() {
    for (const osc of activeVoices) {
      try { osc.stop(); } catch { /* Already stopped */ }
    }
    activeVoices.clear();
  }

  function scheduleTone(context, {
    type = 'sine',
    freqStart = 440,
    freqEnd = freqStart,
    delay = 0,
    duration = 0.12,
    peak = 0.2,
  }) {
    if (!context || typeof context.createOscillator !== 'function' || !masterGain) return;
    while (activeVoices.size >= MAX_SYNTH_VOICES) {
      const oldest = activeVoices.values().next().value;
      try { oldest.stop(); } catch { /* Already ended */ }
      activeVoices.delete(oldest);
    }
    const osc = context.createOscillator();
    const env = context.createGain();
    const t0 = (Number(context.currentTime) || 0) + Math.max(0, delay);
    const tEnd = t0 + Math.max(0.03, duration);
    osc.type = type;
    if (typeof osc.frequency?.setValueAtTime === 'function') {
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd !== freqStart && typeof osc.frequency?.exponentialRampToValueAtTime === 'function') {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), tEnd);
      }
    } else if (osc.frequency) {
      osc.frequency.value = freqStart;
    }

    if (typeof env.gain?.setValueAtTime === 'function') {
      env.gain.setValueAtTime(0.0001, t0);
      if (typeof env.gain.linearRampToValueAtTime === 'function') {
        env.gain.linearRampToValueAtTime(Math.max(0.01, peak), t0 + 0.012);
      }
      if (typeof env.gain.exponentialRampToValueAtTime === 'function') {
        env.gain.exponentialRampToValueAtTime(0.0008, tEnd);
      }
    }

    osc.connect(env);
    env.connect(masterGain);
    osc.onended = () => {
      activeVoices.delete(osc);
      try { osc.disconnect(); env.disconnect(); } catch { /* ignore */ }
    };
    activeVoices.add(osc);
    osc.start(t0);
    osc.stop(tEnd + 0.015);
  }

  function unlock() {
    unlocked = true;
    if (!muted) ensureContext();
    return unlocked;
  }

  function isMuted() {
    return muted;
  }

  function isSilent() {
    return muted || volume <= 0;
  }

  function isUnlocked() {
    return unlocked;
  }

  function setMuted(nextMuted, { notify = true } = {}) {
    muted = Boolean(nextMuted);
    persistStoredMute(muted, storage);
    if (muted) {
      silenceAll();
      if (masterGain?.gain) masterGain.gain.value = 0;
    } else if (unlocked) {
      ensureContext();
    }
    if (notify) onMuteSync?.(muted);
    return muted;
  }

  function toggleMuted() {
    unlock();
    return setMuted(!muted);
  }

  function syncExternalMute(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) silenceAll();
    if (masterGain?.gain) masterGain.gain.value = muted || volume <= 0 ? 0 : volume;
  }

  function setVolume(nextVol) {
    const n = Number(nextVol);
    if (!Number.isFinite(n)) return volume;
    if (n <= 0) {
      volume = 0;
      silenceAll();
    } else {
      // Scale board SFX setting nicely into gentle minigame ceiling
      volume = Math.min(0.48, n * 0.65);
    }
    if (masterGain?.gain) masterGain.gain.value = muted || volume <= 0 ? 0 : volume;
    return volume;
  }

  function getVolume() {
    return volume;
  }

  function play(cue, opts = {}) {
    if (opts.gesture) unlocked = true;
    if (!unlocked || muted || volume <= 0) return false;

    const ts = now();
    const prev = lastCueTime.get(cue) || 0;
    if ((cue === 'correct' || cue === 'wrong' || cue === 'answerLock') && ts - prev < ANSWER_COOLDOWN_MS) {
      return false;
    }
    if (cue === 'aimTick' && ts - prev < AIM_TICK_THROTTLE_MS) {
      return false;
    }
    lastCueTime.set(cue, ts);

    const context = ensureContext();
    if (!context) return false;

    if (cue === 'click') {
      scheduleTone(context, { type: 'sine', freqStart: 620, freqEnd: 460, duration: 0.05, peak: 0.16 });
      return true;
    }

    if (cue === 'correct') {
      const streak = Math.max(1, Math.min(5, Number(opts.streak) || 1));
      const mult = 1 + (streak - 1) * 0.085;
      scheduleTone(context, { type: 'triangle', freqStart: 523.25 * mult, freqEnd: 523.25 * mult, delay: 0, duration: 0.11, peak: 0.22 });
      scheduleTone(context, { type: 'sine', freqStart: 659.25 * mult, freqEnd: 659.25 * mult, delay: 0.075, duration: 0.14, peak: 0.24 });
      if (streak >= 2) {
        scheduleTone(context, { type: 'sine', freqStart: 783.99 * mult, freqEnd: 783.99 * mult, delay: 0.145, duration: 0.18, peak: 0.22 });
      }
      return true;
    }

    if (cue === 'wrong') {
      // Soft, warm, non-harsh muted marimba dip
      scheduleTone(context, { type: 'sine', freqStart: 220, freqEnd: 170, delay: 0, duration: 0.12, peak: 0.15 });
      scheduleTone(context, { type: 'sine', freqStart: 175, freqEnd: 145, delay: 0.085, duration: 0.14, peak: 0.12 });
      return true;
    }

    if (cue === 'charge') {
      scheduleTone(context, { type: 'triangle', freqStart: 350, freqEnd: 690, delay: 0, duration: 0.13, peak: 0.18 });
      return true;
    }

    if (cue === 'hit') {
      const heavy = opts.heavy !== false;
      scheduleTone(context, { type: 'triangle', freqStart: heavy ? 280 : 340, freqEnd: 120, delay: 0, duration: 0.15, peak: heavy ? 0.25 : 0.18 });
      scheduleTone(context, { type: 'sine', freqStart: heavy ? 740 : 620, freqEnd: heavy ? 880 : 700, delay: 0.03, duration: 0.12, peak: 0.15 });
      return true;
    }

    if (cue === 'tugPull') {
      scheduleTone(context, { type: 'triangle', freqStart: 240, freqEnd: 330, delay: 0, duration: 0.1, peak: 0.18 });
      scheduleTone(context, { type: 'sine', freqStart: 587.33, freqEnd: 783.99, delay: 0.07, duration: 0.15, peak: 0.18 });
      return true;
    }

    if (cue === 'tugNearWin') {
      scheduleTone(context, { type: 'sine', freqStart: 138, freqEnd: 92, delay: 0, duration: 0.09, peak: 0.13 });
      scheduleTone(context, { type: 'sine', freqStart: 148, freqEnd: 98, delay: 0.16, duration: 0.09, peak: 0.15 });
      return true;
    }

    if (cue === 'aimTick') {
      const pwr = Math.max(30, Math.min(75, Number(opts.power) || 48));
      const freq = 420 + ((pwr - 30) / 45) * 440;
      scheduleTone(context, { type: 'sine', freqStart: freq, freqEnd: freq * 1.05, delay: 0, duration: 0.035, peak: 0.11 });
      return true;
    }

    if (cue === 'cannonLaunch') {
      // Celebration party-popper launch + ascending flight whistle
      scheduleTone(context, { type: 'triangle', freqStart: 220, freqEnd: 110, delay: 0, duration: 0.13, peak: 0.24 });
      scheduleTone(context, { type: 'sine', freqStart: 420, freqEnd: 790, delay: 0.04, duration: 0.36, peak: 0.11 });
      return true;
    }

    if (cue === 'confettiHit') {
      const direct = opts.damage >= 10;
      scheduleTone(context, { type: 'triangle', freqStart: direct ? 587 : 523, freqEnd: direct ? 880 : 659, delay: 0, duration: 0.14, peak: 0.22 });
      scheduleTone(context, { type: 'sine', freqStart: direct ? 1046.5 : 783.99, freqEnd: direct ? 1174.66 : 880, delay: 0.06, duration: 0.22, peak: 0.2 });
      return true;
    }

    if (cue === 'groundTap') {
      // Gentle playful sand puff + soft hopeful upward tail
      scheduleTone(context, { type: 'sine', freqStart: 165, freqEnd: 78, delay: 0, duration: 0.13, peak: 0.16 });
      scheduleTone(context, { type: 'sine', freqStart: 392, freqEnd: 440, delay: 0.09, duration: 0.1, peak: 0.09 });
      return true;
    }

    if (cue === 'victory') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        scheduleTone(context, { type: 'triangle', freqStart: f, freqEnd: f, delay: idx * 0.085, duration: 0.24, peak: 0.2 });
      });
      return true;
    }

    if (cue === 'matchClose') {
      scheduleTone(context, { type: 'sine', freqStart: 392, freqEnd: 440, delay: 0, duration: 0.15, peak: 0.15 });
      scheduleTone(context, { type: 'sine', freqStart: 493.88, freqEnd: 523.25, delay: 0.12, duration: 0.2, peak: 0.16 });
      return true;
    }

    return false;
  }

  return {
    unlock,
    isMuted,
    isSilent,
    isUnlocked,
    setMuted,
    toggleMuted,
    syncExternalMute,
    setVolume,
    getVolume,
    silenceAll,
    play,
  };
}
