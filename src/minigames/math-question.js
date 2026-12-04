import { randomInt } from '../engine.js';

const KINDS = ['multiplication', 'addition', 'subtraction'];
const SYMBOLS = { multiplication: '×', addition: '＋', subtraction: '－' };

export function createMathQuestion(pick = randomInt) {
  const kind = KINDS[pick(KINDS.length)];
  let left = kind === 'multiplication' ? pick(9) + 1 : pick(90) + 10;
  let right = kind === 'multiplication' ? pick(9) + 1 : pick(90) + 10;
  if (kind === 'subtraction' && right > left) [left, right] = [right, left];
  const answer = kind === 'multiplication' ? left * right : kind === 'addition' ? left + right : left - right;
  const alternatives = [answer];
  for (const delta of [1, -1, 10, -10, 2, -2, 5, -5]) {
    if (answer + delta >= 0 && alternatives.length < 4) alternatives.push(answer + delta);
  }
  for (let i = alternatives.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [alternatives[i], alternatives[j]] = [alternatives[j], alternatives[i]];
  }
  return {
    kind, left, right, answer,
    title: '數學快問快答',
    action: `${left} ${SYMBOLS[kind]} ${right} ＝ ？`,
    options: alternatives.map(value => ({
      text: String(value), good: value === answer,
      feedback: value === answer ? '算對了！' : `正確答案是 ${answer}。`,
    })),
  };
}
