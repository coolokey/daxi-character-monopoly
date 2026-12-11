import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  createPracticeGame,
  CLASSROOM_GOAL_PRESETS,
  evaluateClassroomGoal,
  computeCoopProgress,
  advanceTutorialState,
  dismissTutorial,
  skipTeacherQuestion,
  forceFinishClassroomGame,
  computeConclusionInsights,
  roll,
  advance,
  answerRoom,
  buyRoom,
  decorateRoom,
  endTurn,
  restore,
  log,
} from '../src/engine.js';
import { ROUTE, ROOMS } from '../src/data.js';

test('Classroom 15-min / 20-turn goal ends cleanly on turn limit or time expiry and restores validly', () => {
  assert.equal(CLASSROOM_GOAL_PRESETS.length, 4);
  const startMs = 1700000000000;
  const g = createGame(4, undefined, { classroomGoal: 'time', nowMs: startMs });
  assert.equal(g.classroomGoal.kind, 'time');
  assert.equal(g.classroomGoal.maxTurns, 20);
  assert.equal(g.classroomGoal.durationMinutes, 15);

  const midEval = evaluateClassroomGoal(g, startMs + 5 * 60000);
  assert.equal(midEval.active, true);
  assert.equal(midEval.reached, false);
  assert.equal(midEval.remainingMs, 10 * 60000);

  // Turn 19 -> turn 20 still continues
  g.turn = 19;
  g.phase = 'end';
  endTurn(g, { nowMs: startMs + 5 * 60000 });
  assert.equal(g.phase, 'roll');
  assert.equal(g.turn, 20);

  // Finishing turn 20 ends the short session cleanly
  g.phase = 'end';
  endTurn(g, { nowMs: startMs + 6 * 60000 });
  assert.equal(g.phase, 'finished');
  assert.equal(g.finishedReason, 'turn-limit');

  const restored = restore(JSON.stringify(g));
  assert.ok(restored, 'Finished classroom game without full-map completion must restore cleanly');
  assert.equal(restored.phase, 'finished');

  // Time expiry also ends cleanly on endTurn or forceFinishClassroomGame
  const gTimed = createGame(4, undefined, { classroomGoal: 'time', nowMs: startMs });
  gTimed.phase = 'end';
  endTurn(gTimed, { nowMs: startMs + 15 * 60000 + 100 });
  assert.equal(gTimed.phase, 'finished');
  assert.equal(gTimed.finishedReason, 'time-up');

  const gForced = createGame(4, undefined, { classroomGoal: 'time', nowMs: startMs });
  assert.equal(forceFinishClassroomGame(gForced, 'time-up'), true);
  assert.equal(gForced.phase, 'finished');
});

test('Classroom 5-actions and coop 30-stars goals finish on exact thresholds', () => {
  const gActions = createGame(3, undefined, { classroomGoal: 'actions' });
  gActions.players[1].stars = 4;
  gActions.phase = 'end';
  endTurn(gActions);
  assert.equal(gActions.phase, 'roll');

  gActions.players[1].stars = 5;
  gActions.phase = 'end';
  endTurn(gActions);
  assert.equal(gActions.phase, 'finished');
  assert.equal(gActions.finishedReason, 'target-actions');

  const gCoop = createGame(4, undefined, { classroomGoal: 'coop-stars' });
  gCoop.players[0].stars = 10;
  gCoop.players[1].stars = 10;
  gCoop.players[2].stars = 9;
  gCoop.players[3].stars = 0; // total 29
  gCoop.phase = 'end';
  endTurn(gCoop);
  assert.equal(gCoop.phase, 'roll');

  gCoop.players[3].stars = 1; // struggling student gets 30th star!
  gCoop.phase = 'end';
  endTurn(gCoop);
  assert.equal(gCoop.phase, 'finished');
  assert.equal(gCoop.finishedReason, 'coop-stars');
});

test('30-second tutorial progresses through roll -> answer -> buy -> decorate -> badge reward once', () => {
  const g = createGame(2, undefined, { tutorial: true });
  assert.equal(advanceTutorialState(g).step, 'roll');

  const roomTileIdx = ROUTE.findIndex(t => t.roomId === ROOMS[0].id);
  g.players[0].position = roomTileIdx - 1;
  roll(g, 1);
  assert.equal(advanceTutorialState(g).step, 'answer');

  while (g.phase === 'moving') advance(g);
  assert.equal(g.phase, 'room');
  answerRoom(g, true);
  assert.equal(advanceTutorialState(g).step, 'buy');

  buyRoom(g, ROOMS[0].id);
  assert.equal(advanceTutorialState(g).step, 'decorate');

  const beforeCoins = g.players[0].coins;
  decorateRoom(g, ROOMS[0].id, 'library');
  const fin = advanceTutorialState(g);
  assert.equal(fin.step, 'done');
  assert.equal(fin.completed, true);
  assert.equal(fin.justCompleted, true);
  assert.equal(fin.coinsBonus, 25);
  assert.equal(g.players[0].coins, beforeCoins - 40 + 25);

  // Subsequent ticks never grant double bonus coins
  assert.equal(advanceTutorialState(g), null);
  assert.equal(g.players[0].coins, beforeCoins - 40 + 25);
  assert.ok(restore(JSON.stringify(g)));

  const gDismissed = createPracticeGame(undefined, { tutorial: true });
  dismissTutorial(gDismissed);
  assert.equal(advanceTutorialState(gDismissed), null);
  assert.ok(restore(JSON.stringify(gDismissed)));
});

test('Shared cooperative progress credits struggling students helping peers and visiting zones without requiring coins', () => {
  const g = createGame(4);
  const base = computeCoopProgress(g);
  assert.equal(base.current, 0);

  // Coin-poor player 3 helps teammates and completes an action
  g.players[3].coins = 0;
  g.players[3].stars = 2;
  g.players[3].helperCount = 3;
  g.players[3].visited.push('admin', 'gym');
  const next = computeCoopProgress(g);
  assert.equal(next.totalStars, 2);
  assert.equal(next.totalHelpers, 3);
  assert.equal(next.litBuildings, 2);
  assert.ok(next.current >= 7);
  assert.ok(next.pct > 0);
});

test('skipTeacherQuestion resolves active room or quest without awarding coins or stars', () => {
  const g = createGame(2);
  const roomIdx = ROUTE.findIndex(t => t.roomId === ROOMS[0].id);
  g.players[0].position = roomIdx - 1;
  roll(g, 1);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.phase, 'room');

  const coinsBefore = g.players[0].coins;
  const starsBefore = g.players[0].stars;
  const skipRes = skipTeacherQuestion(g);
  assert.equal(skipRes.kind, 'room');
  assert.equal(g.phase, 'end');
  assert.equal(g.permit, null);
  assert.equal(g.players[0].coins, coinsBefore);
  assert.equal(g.players[0].stars, starsBefore);
  assert.throws(() => skipTeacherQuestion(g));
});

test('computeConclusionInsights highlights buildings, helpers, stars, and best kindness deed without coin ranking', () => {
  const g = createGame(2, undefined, { classroomGoal: 'actions' });
  g.players[0].stars = 5;
  g.players[0].helperCount = 4;
  g.players[0].visited.push('admin', 'health', 'gym');
  log(g, '練習「扶助低年級同學」：協助整理器材真暖心！');
  const res = computeConclusionInsights(g);
  assert.equal(res.players.length, 2);
  assert.equal(res.players[0].buildingsVisited, 3);
  assert.equal(res.players[0].helperCount, 4);
  assert.equal(res.players[0].stars, 5);
  assert.match(res.players[0].bestDeed, /協助整理器材真暖心/);
  assert.equal(res.coop.litBuildings, 3);
});
