import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuelQuestionSet } from '../src/duel/math.js';

test('五題快打只使用指定的三類算式，且每類至少一題', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const questions = createDuelQuestionSet(seed);
    assert.equal(questions.length, 5);
    assert.deepEqual(new Set(questions.map(q => q.kind)), new Set(['multiplication', 'two-digit-addition', 'small-addition']));
    assert.equal(new Set(questions.map(q => q.prompt)).size, 5);
    for (const question of questions) {
      const { kind, left, right, choices, answerIndex } = question;
      assert.equal(choices.length, 4);
      assert.equal(new Set(choices).size, 4);
      assert.ok(choices.every(Number.isInteger));
      assert.ok(answerIndex >= 0 && answerIndex < 4);
      if (kind === 'multiplication') {
        assert.ok(left >= 1 && left <= 9 && right >= 1 && right <= 9);
        assert.equal(choices[answerIndex], left * right);
      } else if (kind === 'two-digit-addition') {
        assert.ok(left >= 10 && left <= 99 && right >= 10 && right <= 99);
        assert.equal(choices[answerIndex], left + right);
      } else {
        assert.ok(left >= 1 && left <= 9 && right >= 1 && right <= 9);
        assert.equal(choices[answerIndex], left + right);
      }
    }
  }
});

test('相同種子產生相同題組，不同種子有不同題組', () => {
  assert.deepEqual(createDuelQuestionSet(1234), createDuelQuestionSet(1234));
  assert.notDeepEqual(createDuelQuestionSet(1234), createDuelQuestionSet(5678));
});
