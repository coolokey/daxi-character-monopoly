import { speakHero, stopHeroVoice } from '../voices.js';

export function createDuelVoice({ settings, speak = speakHero, stop = stopHeroVoice, onSpeak = null,
  schedule = setTimeout, cancelSchedule = clearTimeout } = {}) {
  let generation = 0;
  const pending = new Map();
  function cancel() {
    generation++;
    for (const [timer, resolve] of pending) { cancelSchedule(timer); resolve(); }
    pending.clear();
    stop();
  }
  function play({ actor, target, correct, winner = null }) {
    cancel();
    const run = generation;
    const attack = speak(actor, correct ? 'special' : 'oops', settings, onSpeak);
    const hit = correct && target ? new Promise(resolve => {
      const timer = schedule(() => {
        pending.delete(timer);
        if (run !== generation || settings.muted) { resolve(); return; }
        const reaction = speak(target, 'hurt', settings, onSpeak, { channel: 'reaction' });
        Promise.resolve(reaction?.finished).then(resolve);
      }, 250);
      pending.set(timer, resolve);
    }) : Promise.resolve();
    return Promise.all([attack?.finished, hit]).then(() => {
      if (run === generation && winner && !settings.muted) speak(winner, 'win', settings, onSpeak);
    });
  }
  return { play, cancel };
}
