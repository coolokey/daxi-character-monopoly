const audioNames = {
  ...Object.fromEntries(['tug-start','tug-pull','tug-win','tank-start','tank-fire','tank-hit','tank-win'].map(name=>[name,`duel/${name}.wav`])),
  roll: 'dice-shake-1.ogg', click: 'card-place-1.ogg', step: 'chip-lay-1.ogg',
  ...Object.fromEntries(['purchase','correct','retry','build','upgrade','card','turn','victory','land'].map(name=>[name,`casper/${name}.mp3`])),
  success: 'casper/correct.mp3',
};
const base = import.meta.env?.BASE_URL ?? './';
const pool = new Map();
const activeEffects = new Set();
const synthVoices = new Set();
let context;
let synthOutput;
let music;
let musicWanted = false;
let musicDucked = false;
let current = { muted: false, volume: .45, musicVolume: .28 };

function musicTargetVolume() {
  return current.musicVolume * .56 * (musicDucked ? .35 : 1);
}

function clamp(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value)) : fallback;
}

function updateSettings(settings = {}) {
  current = {
    muted: settings.muted ?? current.muted,
    volume: clamp(settings.volume, current.volume),
    musicVolume: clamp(settings.musicVolume, current.musicVolume),
  };
}

function stopSynth() {
  for (const oscillator of synthVoices) {
    try { oscillator.stop(); } catch { /* It may already have ended. */ }
  }
  synthVoices.clear();
}

/** Short, original wooden plock and dice bounce tones. */
function playPercussion(name, step = 0) {
  const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContext) return;
  context ??= new AudioContext();
  context.resume().catch(() => {});
  if (!synthOutput) {
    synthOutput = context.createGain();
    synthOutput.connect(context.destination);
  }
  synthOutput.gain.value = current.volume;
  const start = context.currentTime;
  const osc = context.createOscillator();
  const envelope = context.createGain();
  const hop = name === 'hop';
  const hopFreq = 530 + (Math.max(0, Number(step) || 0) % 8) * 16;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hop ? hopFreq : 190, start);
  osc.frequency.exponentialRampToValueAtTime(hop ? Math.max(220, hopFreq * 0.47) : 85, start + (hop ? .105 : .18));
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(hop ? .2 : .34, start + .008);
  envelope.gain.exponentialRampToValueAtTime(.001, start + (hop ? .13 : .22));
  osc.connect(envelope); envelope.connect(synthOutput);
  osc.onended = () => { synthVoices.delete(osc); osc.disconnect(); envelope.disconnect(); };
  synthVoices.add(osc);
  osc.start(start); osc.stop(start + (hop ? .14 : .23));
}

function silenceEffects() {
  for (const audio of activeEffects) {
    audio.pause();
    audio.currentTime = 0;
  }
  activeEffects.clear();
  stopSynth();
}

function resumeMusic() {
  if (!musicWanted || current.muted || current.musicVolume === 0) return;
  try {
    music ??= new Audio(`${base}audio/kindness-parade.mp3`);
    music.loop = true;
    music.preload = 'auto';
    music.volume = musicTargetVolume();
    // Called directly by a start/unmute gesture. A rejected autoplay attempt is optional.
    if (music.paused) music.play().catch(() => {});
  } catch { /* Audio support must never prevent a game from starting. */ }
}

/** Temporarily lower BGM while character speech plays. */
export function setMusicDuck(ducked) {
  musicDucked = Boolean(ducked);
  if (music) music.volume = musicTargetVolume();
}

/** Start from the game's user-initiated start/resume button. */
export function startMusic(settings = {}) {
  updateSettings(settings);
  musicWanted = true;
  syncMusic(settings);
}

/** Apply settings immediately; call from the unmute gesture to resume playback. */
export function syncMusic(settings = {}) {
  updateSettings(settings);
  if (music) {
    music.volume = musicTargetVolume();
    if (current.muted || current.musicVolume === 0 || !musicWanted) music.pause();
  }
  if (current.muted || current.volume === 0) silenceEffects();
  for (const [name, audio] of pool) {
    audio.volume = current.volume * (name === 'step' ? .35 : .8);
  }
  if (synthOutput) synthOutput.gain.value = current.muted ? 0 : current.volume;
  resumeMusic();
}

/** Stop and rewind when leaving the game; changing volume does not restart it. */
export function stopMusic() {
  musicWanted = false;
  if (music) {
    music.pause();
    music.currentTime = 0;
  }
  silenceEffects();
}

/** SFX volume and music volume are independent; at most three clips can overlap. */
export function play(name, settings = {}) {
  updateSettings(settings);
  if (current.muted || current.volume === 0) {
    silenceEffects();
    return;
  }
  try {
    if (name === 'hop' || name === 'diceBounce') {
      playPercussion(name, settings.step);
      return;
    }
    if (audioNames[name]) {
      let audio = pool.get(name);
      if (!audio) {
        audio = new Audio(`${base}audio/${audioNames[name]}`);
        audio.addEventListener('ended', () => activeEffects.delete(audio));
        pool.set(name, audio);
      }
      audio.pause();
      audio.currentTime = 0;
      activeEffects.delete(audio);
      while (activeEffects.size >= 3) {
        const oldest = activeEffects.values().next().value;
        oldest.pause();
        oldest.currentTime = 0;
        activeEffects.delete(oldest);
      }
      audio.volume = current.volume * (name === 'step' ? .35 : .8);
      activeEffects.add(audio);
      audio.play().catch(() => activeEffects.delete(audio));
      return;
    }
    if (name !== 'success') return;
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioContext) return;
    context ??= new AudioContext();
    context.resume().catch(() => {});
    if (!synthOutput) {
      synthOutput = context.createGain();
      synthOutput.connect(context.destination);
    }
    synthOutput.gain.value = current.volume;
    stopSynth();
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const start = context.currentTime + index * .09;
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(.08, start + .015);
      envelope.gain.exponentialRampToValueAtTime(.001, start + .28);
      oscillator.connect(envelope);
      envelope.connect(synthOutput);
      oscillator.onended = () => {
        synthVoices.delete(oscillator);
        oscillator.disconnect();
        envelope.disconnect();
      };
      synthVoices.add(oscillator);
      oscillator.start(start);
      oscillator.stop(start + .3);
    });
  } catch { /* Sound is optional; unsupported audio must not stop a turn. */ }
}
