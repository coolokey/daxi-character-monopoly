import test from 'node:test';
import assert from 'node:assert/strict';
import { createMathQuestion } from '../src/minigames/math-question.js';

for (const [typeIndex, kind, symbol] of [
  [0, 'multiplication', '×'],
  [1, 'addition', '＋'],
  [2, 'subtraction', '－'],
]) {
  test(`${kind} mini-game question has one correct answer and distinct choices`, () => {
    let calls = 0;
    const question = createMathQuestion(max => {
      calls++;
      return calls === 1 ? typeIndex : Math.min(3, max - 1);
    });
    assert.equal(question.kind, kind);
    assert.match(question.action, new RegExp(symbol));
    assert.equal(question.options.length, 4);
    assert.equal(question.options.filter(option => option.good).length, 1);
    assert.equal(new Set(question.options.map(option => option.text)).size, 4);
    assert.equal(question.options.find(option => option.good).text, String(question.answer));
    if (kind === 'multiplication') {
      assert.ok(question.left >= 1 && question.left <= 9);
      assert.ok(question.right >= 1 && question.right <= 9);
      assert.equal(question.answer, question.left * question.right);
    } else {
      assert.ok(question.left >= 10 && question.left <= 99);
      assert.ok(question.right >= 10 && question.right <= 99);
      assert.equal(question.answer, kind === 'addition' ? question.left + question.right : question.left - question.right);
      assert.ok(question.answer >= 0);
    }
  });
}
