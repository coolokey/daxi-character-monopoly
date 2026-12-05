import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuelState, submitDuelAnswer } from '../src/duel/state.js';

const questions = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, answerIndex: i % 4 }));

test('答對取得一分並扣對手 10 HP，再進入下一題', () => {
  const before = createDuelState(questions);
  const after = submitDuelAnswer(before, 0, 0);
  assert.equal(after.questionIndex, 1);
  assert.deepEqual(after.scores, [1, 0]);
  assert.deepEqual(after.health, [50, 40]);
  assert.deepEqual(after.eligible, [true, true]);
  assert.deepEqual(before.scores, [0, 0]);
});

test('答錯交給對手；同一人不能重答，雙方答錯才換題', () => {
  let state = submitDuelAnswer(createDuelState(questions), 0, 1);
  assert.equal(state.questionIndex, 0);
  assert.deepEqual(state.eligible, [false, true]);
  assert.equal(submitDuelAnswer(state, 0, 0), state);
  state = submitDuelAnswer(state, 1, 1);
  assert.equal(state.questionIndex, 1);
  assert.deepEqual(state.scores, [0, 0]);
});

test('五題後依答對數決勝；平手不發勝者獎勵', () => {
  let state = createDuelState(questions);
  for (let i = 0; i < 5; i++) {
    state = submitDuelAnswer(state, 0, i % 4);
    if (i < 4) assert.equal(state.status, 'playing');
  }
  assert.equal(state.status, 'ended');
  assert.equal(state.winner, 0);
  assert.deepEqual(state.health, [50, 0]);
  assert.equal(submitDuelAnswer(state, 1, 0), state);

  state = createDuelState(questions);
  for (let i = 0; i < 5; i++) {
    state = submitDuelAnswer(state, 0, (i + 1) % 4);
    state = submitDuelAnswer(state, 1, (i + 1) % 4);
  }
  assert.equal(state.status, 'ended');
  assert.equal(state.winner, null);
});
