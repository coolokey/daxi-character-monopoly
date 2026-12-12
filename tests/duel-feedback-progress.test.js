import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_HOLD_MS,
  TANK_SHOT_HOLD_MS,
  resolveQuestionAnswer,
  buildMathExplanation,
  buildResultSummaryCopy,
  computeTugProgress,
  buildDuelFeedback,
  buildMatchHighlights,
} from '../src/duel/feedback.js';
import { createDuelQuestionSet, DUEL_DIFFICULTIES } from '../src/duel/math.js';
import {
  MINIGAME_PROGRESS_KEY,
  DAILY_MINIGAME_GOAL,
  loadMinigameProgress,
  recordMinigameCompletion,
} from '../src/duel/progress.js';
import { buildSharedStatusBar, buildMiniArena, tugPosition } from '../src/duel/modes.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => map.set(key, String(val)),
    removeItem: key => map.delete(key),
  };
}

const sampleHeroes = [
  { id: 'basketball-ace', name: '溪羽', color: '#f47935', accent: '#fff4df', portrait: 'portraits/basketball-ace.webp', hair: '#6f3820', eyes: '#b8541c', style: 'ponytail' },
  { id: 'track-sprinter', name: '崁迅', color: '#2092d4', accent: '#5de4ef', portrait: 'portraits/track-sprinter.webp', hair: '#332522', eyes: '#267fc6', style: 'spiky' },
];

test('shared duel feedback produces explicit icons, answers, encouragement, and deltas across modes', () => {
  assert.equal(FEEDBACK_HOLD_MS, 1200);
  assert.ok(TANK_SHOT_HOLD_MS >= 1500);

  const q = { id: 1, prompt: '6 × 7 ＝ ？', choices: ['40', '42', '48', '36'], answerIndex: 1 };
  assert.equal(resolveQuestionAnswer(q), '42');
  assert.equal(resolveQuestionAnswer({ prompt: '14 ＋ 29 ＝ ？', choices: ['42', '43', '44', '53'] }), '43');

  const prev = {
    questionIndex: 0,
    question: q,
    challenger: { id: 'p1', name: '練習玩家', hero: 'basketball-ace' },
    opponent: { id: 'cpu', name: '練習電腦', hero: 'track-sprinter' },
    scores: [0, 0],
    health: [50, 50],
    eligible: ['p1', 'cpu'],
    status: 'playing',
  };

  // Correct duel answer
  const duelHit = buildDuelFeedback({
    mode: 'duel',
    prevState: prev,
    nextState: { ...prev, questionIndex: 1, scores: [1, 0], health: [50, 40] },
    event: { player: 'p1', correct: true, answerIndex: 1, callout: '灌籃光波', questionIndex: 0 },
    myUserId: 'p1',
  });
  assert.equal(duelHit.icon, '✓');
  assert.equal(duelHit.correct, true);
  assert.equal(duelHit.tone, 'good');
  assert.ok(duelHit.statusDelta.includes('50 → 40'));
  assert.ok(duelHit.statusDelta.includes('−10 HP'));

  // Wrong answer vs CPU reveals correct answer gently without blame
  const duelMissCpu = buildDuelFeedback({
    mode: 'duel',
    prevState: prev,
    nextState: { ...prev, eligible: ['cpu'] },
    event: { player: 'p1', correct: false, answerIndex: 0, questionIndex: 0 },
    myUserId: 'p1',
  });
  assert.equal(duelMissCpu.icon, '✗');
  assert.equal(duelMissCpu.correct, false);
  assert.equal(duelMissCpu.tone, 'wrong');
  assert.equal(duelMissCpu.correctAnswer, '42');
  assert.ok(duelMissCpu.encourage.length > 0);

  // Wrong answer in local 2P while 2P is still eligible does NOT leak answer before 2P answers
  const prev2p = { ...prev, opponent: { id: 'p2', name: '玩家二', hero: 'track-sprinter' }, eligible: ['p1', 'p2'] };
  const missLocal2p = buildDuelFeedback({
    mode: 'duel',
    prevState: prev2p,
    nextState: { ...prev2p, eligible: ['p2'] },
    event: { player: 'p1', correct: false, answerIndex: 0, questionIndex: 0 },
    myUserId: 'p1',
    localMode: true,
  });
  assert.equal(missLocal2p.icon, '✗');
  assert.equal(missLocal2p.correctAnswer, null);

  // Tank direct hit & miss feedback
  const tankDirect = buildDuelFeedback({
    mode: 'tank',
    prevState: prev,
    nextState: { ...prev, questionIndex: 1, scores: [1, 0], health: [50, 40] },
    event: { player: 'p1', kind: 'shot', correct: true, damage: 10, landing: 242, distance: 240, questionIndex: 0 },
    myUserId: 'p1',
  });
  assert.equal(tankDirect.icon, '✓');
  assert.ok(tankDirect.statusDelta.includes('50 → 40'));

  const tankMiss = buildDuelFeedback({
    mode: 'tank',
    prevState: prev,
    nextState: { ...prev, questionIndex: 1 },
    event: { player: 'p1', kind: 'shot', correct: false, damage: 0, landing: 185, distance: 240, questionIndex: 0 },
    myUserId: 'p1',
  });
  assert.equal(tankMiss.icon, '✗');
  assert.ok(tankMiss.statusDelta.includes('185m'));
  assert.ok(tankMiss.statusDelta.includes('差 55m'));
});

test('tug progress helper computes clear step visuals and match highlights stay structured', () => {
  const tied = computeTugProgress([0, 0], 0, 0);
  assert.equal(tied.visualOffsetPct, 0);
  assert.ok(tied.stepsText.includes('中線'));

  const lead2 = computeTugProgress([2, 0], 2, 0);
  assert.ok(lead2.visualOffsetPct < -10);
  assert.ok(lead2.stepsText.includes('領先 2 步'));

  const trail1 = computeTugProgress([0, 1], 2, 0);
  assert.ok(trail1.visualOffsetPct > 5);
  assert.ok(trail1.stepsText.includes('還差 1 步追平'));

  const tankHighlights = buildMatchHighlights({
    mode: 'tank',
    stats: { questionsSeen: 5, myCorrect: 4, maxStreak: 3, directHits: 2, bestMiss: 3.4 },
    state: { scores: [4, 1], health: [40, 20], status: 'ended' },
    mySeat: 0,
  });
  assert.equal(tankHighlights.length, 3);
  assert.equal(tankHighlights[2].value, '誤差 3m');
});

test('guest local minigame progress saves daily plays, streaks, and badges across Taipei days', () => {
  const storage = memoryStorage();
  const day1 = new Date('2026-12-10T10:00:00+08:00');
  const day2 = new Date('2026-12-11T10:00:00+08:00');
  const day3 = new Date('2026-12-12T10:00:00+08:00');

  const r1 = recordMinigameCompletion({ profileId: 'guest', mode: 'duel', won: true, maxAnswerStreak: 3 }, day1, storage);
  assert.equal(r1.progress.todayPlays, 1);
  assert.equal(r1.progress.streakDays, 1);
  assert.ok(r1.progress.badges.includes('first-action'));
  assert.ok(r1.progress.badges.includes('streak-3'));

  recordMinigameCompletion({ profileId: 'guest', mode: 'tug', won: false, maxAnswerStreak: 1 }, day1, storage);
  const r3 = recordMinigameCompletion({ profileId: 'guest', mode: 'tank', won: true, maxAnswerStreak: 2, directTankHit: true }, day1, storage);
  assert.equal(r3.progress.todayPlays, DAILY_MINIGAME_GOAL);
  assert.ok(r3.progress.badges.includes('three-plays'));
  assert.ok(r3.progress.badges.includes('all-three'));
  assert.ok(r3.progress.badges.includes('tank-bullseye'));

  recordMinigameCompletion({ profileId: 'guest', mode: 'duel', won: false }, day2, storage);
  const loadedDay2 = loadMinigameProgress('guest', day2, storage);
  assert.equal(loadedDay2.todayPlays, 1);
  assert.equal(loadedDay2.streakDays, 2);

  const rDay3 = recordMinigameCompletion({ profileId: 'guest', mode: 'tug', won: true }, day3, storage);
  assert.equal(rDay3.progress.streakDays, 3);
  assert.ok(rDay3.progress.badges.includes('habit-3days'));
  assert.ok(storage.getItem(MINIGAME_PROGRESS_KEY));
});

test('shared HUD matches numbers 1:1, removes ROUND, shows dynamic tank target, and avoids basketball in tug', () => {
  const state = {
    challenger: { id: 'me', hero: 'basketball-ace', name: '小溪' },
    opponent: { id: 'cpu', hero: 'track-sprinter', name: '練習電腦' },
    questionIndex: 2,
    scores: [2, 1],
    health: [40, 30],
    status: 'playing',
  };

  const duelHud = buildSharedStatusBar({ mode: 'duel', state, myUserId: 'me', base: './', heroes: sampleHeroes });
  assert.ok(duelHud.includes('★ 你'));
  assert.ok(duelHud.includes('HP 40／50'));
  assert.ok(duelHud.includes('width:80%'));
  assert.ok(duelHud.includes('width:60%'));
  assert.ok(!duelHud.includes('ROUND'));
  assert.ok(duelHud.includes('第 3／5 題'));
  assert.ok(duelHud.includes('剩 3 題'));

  const tugArena = buildMiniArena('tug', state, null, './', sampleHeroes, 'https://example.org/bg.webp', { myUserId: 'me' });
  assert.ok(!tugArena.includes('basketball-ace/idle.webp'));
  assert.ok(tugArena.includes('basketball-ace/tug.webp'));
  assert.ok(tugArena.includes('tug-scale'));
  assert.equal(tugPosition([2, 1]), -5);

  const svgFallbackTug = buildMiniArena(
    'tug',
    { ...state, challenger: { id: 'me', hero: 'chess-tactician', name: '小棋' } },
    null,
    './',
    [...sampleHeroes, { id: 'chess-tactician', name: '溪策', color: '#4287d6', portrait: 'portraits/chess-tactician.webp' }],
    'https://example.org/bg.webp',
    { myUserId: 'me' }
  );
  assert.ok(svgFallbackTug.includes('tug-athlete-svg'));

  const tankArena = buildMiniArena('tank', state, null, './', sampleHeroes, 'https://example.org/bg.webp', { myUserId: 'me' });
  assert.ok(tankArena.includes('🎯 目標 300m'));
  assert.ok(tankArena.includes('30 盾值'));
});

test('junior-high math set, 1-line explanations, and score-aware result copy work cleanly', () => {
  assert.ok(DUEL_DIFFICULTIES.basic && DUEL_DIFFICULTIES.junior);
  const basicSet = createDuelQuestionSet(12345);
  assert.equal(basicSet.length, 5);
  assert.ok(basicSet.every(q => typeof q.explain === 'string' && q.explain.length > 0 && q.choices.length === 4));

  const juniorSet = createDuelQuestionSet(54321, { difficulty: 'junior' });
  assert.equal(juniorSet.length, 5);
  const kinds = new Set(juniorSet.map(q => q.kind));
  assert.deepEqual([...kinds].sort(), ['fraction-calc', 'neg-addition', 'neg-multiply', 'neg-subtraction', 'simple-equation']);
  assert.ok(juniorSet.every(q => typeof q.explain === 'string' && q.explain.length > 0 && q.choices[q.answerIndex] !== undefined));

  assert.ok(buildMathExplanation({ prompt: '24 ＋ 35 ＝ ？' }).includes('59'));

  // Score-aware loss copy avoids saying "差一點" for 1:4 loss
  const heavyLoss = buildResultSummaryCopy({
    state: {
      status: 'ended',
      kind: 'practice',
      challenger: { id: 'p1', name: '你' },
      opponent: { id: 'cpu', name: '電腦' },
      scores: [1, 4],
      health: [10, 40],
      winner: 'cpu',
    },
    mode: 'tug',
    mySeat: 0,
    stats: { myCorrect: 1 },
  });
  assert.ok(!heavyLoss.headline.includes('差一點'));
  assert.ok(heavyLoss.headline.includes('答對 1 題'));
  assert.ok(heavyLoss.headline.includes('挑戰 2 題'));

  const closeLoss = buildResultSummaryCopy({
    state: {
      status: 'ended',
      kind: 'practice',
      challenger: { id: 'p1', name: '你' },
      opponent: { id: 'cpu', name: '電腦' },
      scores: [2, 3],
      health: [20, 30],
      winner: 'cpu',
    },
    mode: 'tug',
    mySeat: 0,
    stats: { myCorrect: 2 },
  });
  assert.ok(closeLoss.headline.includes('差一點'));
});
