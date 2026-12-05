import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {HEROES} from '../src/characters.js';
import {HERO_VOICES, VOICE_CUES, getVoiceLine, getVoiceUrl, speakHero, stopHeroVoice, syncHeroVoiceVolume} from '../src/voices.js';

const VOICES_DIR = path.resolve(process.cwd(), 'public/audio/voices');

test('every hero has all 7 voice cues and matching Ondoku MP3 clips', () => {
  assert.equal(HEROES.length, 12);
  assert.equal(VOICE_CUES.length, 7);
  for (const hero of HEROES) {
    assert.ok(HERO_VOICES[hero.id], `missing voice entry for ${hero.id}`);
    assert.ok(HERO_VOICES[hero.id].voiceName, `missing Ondoku voiceName for ${hero.id}`);
    for (const cue of VOICE_CUES) {
      const line = getVoiceLine(hero.id, cue);
      assert.ok(typeof line === 'string' && line.trim().length >= 4, `empty voice line for ${hero.id}/${cue}`);
      const mp3Path = path.join(VOICES_DIR, hero.id, `${cue}.mp3`);
      assert.ok(fs.existsSync(mp3Path), `missing MP3 file ${mp3Path}`);
      const stat = fs.statSync(mp3Path);
      assert.ok(stat.size > 1500, `MP3 too small (${stat.size} bytes): ${mp3Path}`);
    }
  }
});

test('speakHero and stopHeroVoice run safely in Node without DOM Audio', () => {
  let spoken = null;
  const res = speakHero('basketball-ace', 'turn', {muted: false, volume: 0.5}, payload => {
    spoken = payload;
  });
  assert.equal(res.heroId, 'basketball-ace');
  assert.equal(res.cue, 'turn');
  assert.equal(res.text, '該我上場囉～熱身完畢！');
  assert.equal(res.played, false);
  assert.deepEqual(spoken, {heroId: 'basketball-ace', cue: 'turn', text: '該我上場囉～熱身完畢！'});
  assert.ok(getVoiceUrl('basketball-ace', 'turn').endsWith('audio/voices/basketball-ace/turn.mp3'));
  assert.doesNotThrow(() => syncHeroVoiceVolume({muted: true, volume: 0.4}));
  assert.doesNotThrow(() => syncHeroVoiceVolume({muted: false, volume: 0.8}));
  assert.doesNotThrow(() => stopHeroVoice());
});
