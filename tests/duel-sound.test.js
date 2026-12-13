import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SETTINGS_STORAGE_KEY,
  DEFAULT_SFX_VOLUME,
  createDuelSoundManager,
  readStoredMute,
  persistStoredMute,
} from '../src/duel/sound.js';
import { computeTugProgress, buildDuelFeedback } from '../src/duel/feedback.js';
import { buildMiniArena } from '../src/duel/modes.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => map.set(key, String(val)),
    removeItem: key => map.delete(key),
  };
}

function createMockAudioContextHarness() {
  const instances = [];
  class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = { id: 'dest' };
      this.gains = [];
      this.oscillators = [];
      instances.push(this);
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    createGain() {
      const node = {
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
      this.gains.push(node);
      return node;
    }
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          startVal: 0,
          endVal: 0,
          setValueAtTime(v) { this.startVal = v; },
          exponentialRampToValueAtTime(v) { this.endVal = v; },
        },
        started: false,
        stopped: false,
        onended: null,
        connect() {},
        disconnect() {},
        start() { this.started = true; },
        stop() {
          this.stopped = true;
          this.onended?.();
        },
      };
      this.oscillators.push(osc);
      return osc;
    }
  }
  return { MockAudioContext, instances };
}

test('sound manager stays locked until user gesture and defaults to low gentle volume', () => {
  const storage = memoryStorage();
  const { MockAudioContext, instances } = createMockAudioContextHarness();
  const mgr = createDuelSoundManager({
    getAudioContextClass: () => MockAudioContext,
    storage,
  });

  // Never unlocks or constructs AudioContext automatically on load
  assert.equal(mgr.isUnlocked(), false);
  assert.equal(mgr.play('correct'), false);
  assert.equal(instances.length, 0);

  // Unlocks lazily only on explicit user gesture
  assert.equal(mgr.play('click', { gesture: true }), true);
  assert.equal(mgr.isUnlocked(), true);
  assert.equal(instances.length, 1);
  assert.ok(DEFAULT_SFX_VOLUME <= 0.3);
  assert.ok(instances[0].gains[0].gain.value <= 0.3);
});

test('mute toggle persists to localStorage and blocks playback across reload', () => {
  const storage = memoryStorage();
  persistStoredMute(false, storage);
  const { MockAudioContext, instances } = createMockAudioContextHarness();
  const synced = [];

  const mgr1 = createDuelSoundManager({
    getAudioContextClass: () => MockAudioContext,
    storage,
    onMuteSync: m => synced.push(m),
  });
  mgr1.unlock();
  assert.equal(mgr1.isMuted(), false);

  const nowMuted = mgr1.toggleMuted();
  assert.equal(nowMuted, true);
  assert.equal(readStoredMute(storage), true);
  assert.deepEqual(synced, [true]);
  assert.equal(mgr1.play('correct', { gesture: true }), false);
  assert.ok(storage.getItem(SETTINGS_STORAGE_KEY).includes('"muted":true'));

  // Simulate page reload into a fresh manager instance
  const mgr2 = createDuelSoundManager({
    getAudioContextClass: () => MockAudioContext,
    storage,
  });
  assert.equal(mgr2.isMuted(), true);
  mgr2.unlock();
  assert.equal(mgr2.play('click', { gesture: true }), false);
  assert.equal(instances.length, 1);
});

test('cooldown prevents repeated answer sounds on rapid double clicks and throttles aim ticks', () => {
  const storage = memoryStorage();
  const { MockAudioContext, instances } = createMockAudioContextHarness();
  let t = 1000;
  const mgr = createDuelSoundManager({
    getAudioContextClass: () => MockAudioContext,
    storage,
    now: () => t,
  });
  mgr.unlock();

  assert.equal(mgr.play('correct', { streak: 1 }), true);
  assert.equal(mgr.play('correct', { streak: 2 }), false); // blocked by cooldown
  t += 260;
  assert.equal(mgr.play('correct', { streak: 3 }), true);

  // Slider ticks are throttled within 48ms and scale pitch by power
  assert.equal(mgr.play('aimTick', { gesture: true, power: 30 }), true);
  assert.equal(mgr.play('aimTick', { gesture: true, power: 75 }), false);
  t += 60;
  assert.equal(mgr.play('aimTick', { gesture: true, power: 75 }), true);

  const ticks = instances[0].oscillators.filter(o => o.type === 'sine' && o.frequency.startVal >= 420 && o.frequency.startVal <= 900);
  const lowTick = ticks.find(o => Math.round(o.frequency.startVal) === 420);
  const highTick = ticks.find(o => Math.round(o.frequency.startVal) === 860);
  assert.ok(lowTick, 'Expected 420Hz aimTick at min power 30');
  assert.ok(highTick, 'Expected 860Hz aimTick at max power 75');

  // Wrong answer stays soft and low-frequency
  assert.equal(mgr.play('wrong'), true);
  const wrongOsc = instances[0].oscillators[instances[0].oscillators.length - 1];
  assert.ok(wrongOsc.frequency.startVal <= 220);
});

test('tug nearWin, combo streak feedback, and tank camera layer behave as expected', () => {
  const near = computeTugProgress([3, 1], 3, 0);
  assert.equal(near.nearWin, true);
  const tied = computeTugProgress([1, 1], 2, 0);
  assert.equal(tied.nearWin, false);

  const sampleHeroes = [
    { id: 'basketball-ace', name: '溪羽', color: '#f47935', portrait: 'portraits/basketball-ace.webp' },
    { id: 'track-sprinter', name: '崁迅', color: '#2092d4', portrait: 'portraits/track-sprinter.webp' },
  ];
  const prev = {
    questionIndex: 1,
    question: { id: 2, prompt: '9 × 8 ＝ ？', choices: ['72', '64', '81', '56'], answerIndex: 0 },
    challenger: { id: 'p1', name: '練習玩家', hero: 'basketball-ace' },
    opponent: { id: 'cpu', name: '練習電腦', hero: 'track-sprinter' },
    scores: [1, 0],
    health: [50, 40],
    eligible: ['p1', 'cpu'],
    status: 'playing',
  };

  const comboFb = buildDuelFeedback({
    mode: 'duel',
    prevState: prev,
    nextState: { ...prev, questionIndex: 2, scores: [2, 0], health: [50, 30] },
    event: { player: 'p1', correct: true, answerIndex: 0, questionIndex: 1 },
    myUserId: 'p1',
    streak: 3,
  });
  assert.equal(comboFb.streak, 3);

  const tankMissHtml = buildMiniArena('tank', prev, {
    kind: 'shot',
    correct: false,
    player: 'p1',
    damage: 0,
    landing: 195,
    distance: 240,
  }, './', sampleHeroes, 'https://example.org/bg.webp', { myUserId: 'p1' });
  assert.ok(tankMissHtml.includes('tank-camera-layer'));
  assert.ok(tankMissHtml.includes('is-following-from-left'));
  assert.ok(tankMissHtml.includes('差一點'));
});

test('setting sound volume to 0 produces true zero gain and prevents oscillator playback', () => {
  const storage = memoryStorage();
  const { MockAudioContext, instances } = createMockAudioContextHarness();

  // Case 1: initialVolume === 0 starts completely silent even when unlocked & unmuted
  const zeroInitMgr = createDuelSoundManager({
    getAudioContextClass: () => MockAudioContext,
    storage,
    initialMuted: false,
    initialVolume: 0,
  });
  assert.equal(zeroInitMgr.getVolume(), 0);
  assert.equal(zeroInitMgr.isSilent(), true);
  assert.equal(zeroInitMgr.play('click', { gesture: true }), false);
  assert.equal(instances.length, 0);

  // Case 2: lowering active manager volume to 0 silences master gain & rejects cues
  const mgr = createDuelSoundManager({
    getAudioContextClass: () => MockAudioContext,
    storage,
    initialMuted: false,
    initialVolume: 0.4,
  });
  assert.equal(mgr.play('click', { gesture: true }), true);
  assert.ok(mgr.getVolume() > 0);
  assert.equal(mgr.setVolume(0), 0);
  assert.equal(mgr.isSilent(), true);
  assert.equal(instances[0].gains[0].gain.value, 0);
  assert.equal(mgr.play('correct', { streak: 2 }), false);

  // Case 3: raising volume above 0 restores audio cleanly without mute
  assert.ok(mgr.setVolume(0.5) > 0);
  assert.equal(mgr.isSilent(), false);
  assert.ok(mgr.getVolume() <= 0.48);
  assert.equal(mgr.play('wrong'), true);
});
