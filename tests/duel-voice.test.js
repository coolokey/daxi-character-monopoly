import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDuelVoice } from '../src/duel/voice.js';
import { HERO_VOICES, speakHero, stopHeroVoice, syncHeroVoiceVolume } from '../src/voices.js';

test('all hurt recordings keep each hero original Ondoku voice and matching script', () => {
  const source = JSON.parse(fs.readFileSync('public/audio/voices/hurt-sources.json', 'utf8'));
  assert.equal(source.characters.length, 12);
  for (const row of source.characters) {
    assert.equal(row.voiceName, HERO_VOICES[row.hero].voiceName);
    assert.equal(row.text, HERO_VOICES[row.hero].lines.hurt);
    assert.ok(fs.statSync(`public/audio/voices/${row.file}`).size > 1500);
  }
});

test('correct answers play target hurt on a separate channel and wait before winner voice', async () => {
  const calls = [];
  let impact, finishAttack, finishHurt;
  const finishedAttack = new Promise(resolve => { finishAttack = resolve; });
  const finishedHurt = new Promise(resolve => { finishHurt = resolve; });
  const voice = createDuelVoice({ settings: {}, stop: () => {}, schedule: fn => { impact = fn; return 1; },
    speak: (hero, cue, settings, callback, options) => {
      calls.push({ hero, cue, channel: options?.channel || 'main' });
      return { finished: cue === 'special' ? finishedAttack : finishedHurt };
    } });
  const playback = voice.play({ actor: 'basketball-ace', target: 'track-sprinter', correct: true, winner: 'basketball-ace' });
  assert.deepEqual(calls, [{ hero: 'basketball-ace', cue: 'special', channel: 'main' }]);
  impact();
  assert.deepEqual(calls[1], { hero: 'track-sprinter', cue: 'hurt', channel: 'reaction' });
  finishAttack();
  await Promise.resolve();
  assert.equal(calls.length, 2);
  finishHurt(); await playback;
  assert.equal(calls[2].cue, 'win');
});

test('wrong answers never hurt opponent; leaving cancels delayed reactions and victory', async () => {
  const calls = [], scheduled = new Map(); let id = 0;
  const voice = createDuelVoice({ settings: {}, speak: (hero, cue) => calls.push(cue), stop: () => {},
    schedule: fn => { scheduled.set(++id, fn); return id; }, cancelSchedule: key => scheduled.delete(key) });
  await voice.play({ actor: 'a', target: 'b', correct: false });
  assert.deepEqual(calls, ['oops']);
  const result = voice.play({ actor: 'a', target: 'b', correct: true, winner: 'a' });
  voice.cancel(); await result;
  assert.equal(scheduled.size, 0);
  assert.deepEqual(calls, ['oops', 'special']);
});

test('reaction audio preserves attacker playback and mute stops both channels', async t => {
  const audios = [];
  const original = globalThis.Audio;
  globalThis.Audio = class {
    constructor(src) { this.src = src; this.paused = false; audios.push(this); }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
  };
  t.after(() => { stopHeroVoice(); globalThis.Audio = original; });
  const attack = speakHero('science-maker', 'special');
  const hit = speakHero('code-maker', 'hurt', {}, null, { channel: 'reaction' });
  assert.equal(audios.length, 2);
  assert.equal(audios[0].paused, false);
  assert.match(audios[1].src, /code-maker\/hurt.mp3$/);
  syncHeroVoiceVolume({ muted: true });
  assert.ok(audios.every(audio => audio.paused));
  await Promise.all([attack.finished, hit.finished]);
});
