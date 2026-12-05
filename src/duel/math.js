const FIVE_QUESTION_KINDS = Object.freeze([
  'multiplication', 'multiplication',
  'two-digit-addition', 'two-digit-addition',
  'small-addition',
]);

function seededRandom(seed) {
  let value = (Number(seed) || 1) >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function createChoices(answer, random) {
  const distractors = new Set();
  for (const delta of [1, -1, 2, -2, 10, -10, 5, -5, 3, -3]) {
    if (answer + delta >= 0 && answer + delta !== answer) distractors.add(answer + delta);
  }
  const choices = [answer, ...shuffle([...distractors], random).slice(0, 3)];
  shuffle(choices, random);
  return { choices, answerIndex: choices.indexOf(answer) };
}

export function createDuelQuestionSet(seed) {
  const random = seededRandom(seed);
  const kinds = shuffle([...FIVE_QUESTION_KINDS], random);
  const seen = new Set();
  return kinds.map((kind, index) => {
    let left;
    let right;
    let prompt;
    do {
      const minimum = kind === 'two-digit-addition' ? 10 : 1;
      const maximum = kind === 'two-digit-addition' ? 99 : 9;
      left = minimum + Math.floor(random() * (maximum - minimum + 1));
      right = minimum + Math.floor(random() * (maximum - minimum + 1));
      prompt = `${left} ${kind === 'multiplication' ? '×' : '＋'} ${right} ＝ ？`;
    } while (seen.has(prompt));
    seen.add(prompt);
    const answer = kind === 'multiplication' ? left * right : left + right;
    return { id: index + 1, kind, left, right, prompt, ...createChoices(answer, random) };
  });
}
