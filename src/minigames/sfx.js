export const SFX_MAP = Object.freeze({
  roll: 'roll',
  click: 'click',
  step: 'step',
  purchase: 'purchase',
  correct: 'correct',
  retry: 'retry',
  build: 'build',
  upgrade: 'upgrade',
  card: 'card',
  turn: 'turn',
  victory: 'victory',
  land: 'land',
  success: 'success',
  // Semantic minigame aliases mapped cleanly to audio.js verified cues
  coin: 'purchase',
  hit: 'purchase',
  boost: 'upgrade',
  splash: 'step',
  wrong: 'retry',
  oops: 'retry',
  win: 'victory',
});

export function resolveSfxCue(cue) {
  return SFX_MAP[cue] || 'click';
}

export function playMinigameCue(playFn, settings, cue) {
  if (typeof playFn !== 'function') return;
  playFn(resolveSfxCue(cue), settings);
}
