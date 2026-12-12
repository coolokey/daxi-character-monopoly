export const DUEL_DIFFICULTIES = Object.freeze({
  basic: { id: 'basic', label: '基礎心算', desc: '九九乘法、二位數加法，適合暖身快答' },
  junior: { id: 'junior', label: '國中進階', desc: '正負數四則、一次方程式與分數計算' },
});

const FIVE_QUESTION_KINDS = Object.freeze([
  'multiplication', 'multiplication',
  'two-digit-addition', 'two-digit-addition',
  'small-addition',
]);

const JUNIOR_QUESTION_KINDS = Object.freeze([
  'neg-multiply',
  'neg-addition',
  'neg-subtraction',
  'simple-equation',
  'fraction-calc',
]);

const FRACTION_BANK = Object.freeze([
  { prompt: '1/2 ＋ 1/4 ＝ ？', ans: '3/4', wrong: ['2/6', '1/3', '5/4'], explain: '通分為 2/4 ＋ 1/4 ＝ 3/4' },
  { prompt: '3/4 − 1/2 ＝ ？', ans: '1/4', wrong: ['2/2', '1/2', '3/8'], explain: '通分為 3/4 − 2/4 ＝ 1/4' },
  { prompt: '2/3 ＋ 1/6 ＝ ？', ans: '5/6', wrong: ['3/9', '1/2', '4/6'], explain: '通分為 4/6 ＋ 1/6 ＝ 5/6' },
  { prompt: '5/6 − 1/3 ＝ ？', ans: '1/2', wrong: ['4/3', '2/6', '1/6'], explain: '5/6 − 2/6 ＝ 3/6，約分為 1/2' },
  { prompt: '1/2 × 3/4 ＝ ？', ans: '3/8', wrong: ['4/6', '2/3', '5/8'], explain: '分子乘分子、分母乘分母：(1×3)/(2×4) ＝ 3/8' },
  { prompt: '2/5 ＋ 3/10 ＝ ？', ans: '7/10', wrong: ['5/15', '1/2', '9/10'], explain: '通分為 4/10 ＋ 3/10 ＝ 7/10' },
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

function createNumericChoices(answer, random, { allowNegative = false } = {}) {
  const distractors = new Set();
  const candidates = allowNegative
    ? [1, -1, 2, -2, 3, -3, 10, -10, 5, -5, -answer, -(answer + 2), -(answer - 2)]
    : [1, -1, 2, -2, 10, -10, 5, -5, 3, -3];
  for (const delta of candidates) {
    const cand = delta === -answer || delta === -(answer + 2) || delta === -(answer - 2)
      ? delta
      : answer + delta;
    if ((allowNegative || cand >= 0) && cand !== answer) distractors.add(cand);
  }
  const picked = shuffle([...distractors], random).slice(0, 3);
  while (picked.length < 3) {
    const extra = answer + (picked.length + 4);
    if (extra !== answer && !picked.includes(extra)) picked.push(extra);
  }
  const choices = [answer, ...picked];
  shuffle(choices, random);
  return { choices, answerIndex: choices.indexOf(answer) };
}

function buildBasicExplanation(kind, left, right, answer) {
  if (kind === 'multiplication') {
    return `${left} × ${right} 代表 ${left} 個 ${right} 相加 ＝ ${answer}`;
  }
  if (kind === 'two-digit-addition') {
    const tL = Math.floor(left / 10) * 10;
    const oL = left % 10;
    const tR = Math.floor(right / 10) * 10;
    const oR = right % 10;
    return `十位 ${tL}＋${tR}＝${tL + tR}，個位 ${oL}＋${oR}＝${oL + oR}，合起來 ＝ ${answer}`;
  }
  return `從 ${left} 往上加 ${right} ＝ ${answer}`;
}

export function createDuelQuestionSet(seed, { difficulty = 'basic' } = {}) {
  const random = seededRandom(seed);
  const diff = difficulty === 'junior' ? 'junior' : 'basic';

  if (diff === 'junior') {
    const kinds = shuffle([...JUNIOR_QUESTION_KINDS], random);
    const seen = new Set();
    return kinds.map((kind, index) => {
      if (kind === 'fraction-calc') {
        const picked = FRACTION_BANK[Math.floor(random() * FRACTION_BANK.length)];
        const choices = shuffle([picked.ans, ...picked.wrong.slice(0, 3)], random);
        return {
          id: index + 1,
          kind,
          difficulty: diff,
          prompt: picked.prompt,
          choices,
          answerIndex: choices.indexOf(picked.ans),
          explain: picked.explain,
        };
      }
      let prompt;
      let answer;
      let explain;
      do {
        if (kind === 'neg-multiply') {
          const a = -(2 + Math.floor(random() * 8));
          const bothNeg = random() < 0.45;
          const b = bothNeg ? -(2 + Math.floor(random() * 7)) : (2 + Math.floor(random() * 8));
          answer = a * b;
          const bStr = b < 0 ? `(${b})` : `${b}`;
          prompt = `(${a}) × ${bStr} ＝ ？`;
          explain = bothNeg
            ? `負負得正：${Math.abs(a)} × ${Math.abs(b)} ＝ ${answer}`
            : `負正得負：−(${Math.abs(a)} × ${Math.abs(b)}) ＝ ${answer}`;
        } else if (kind === 'neg-addition') {
          const a = -(5 + Math.floor(random() * 18));
          const b = 4 + Math.floor(random() * 24);
          answer = a + b;
          prompt = `(${a}) ＋ ${b} ＝ ？`;
          explain = answer >= 0
            ? `正數較大，抵銷後剩 ${b} − ${Math.abs(a)} ＝ ${answer}`
            : `負數較大，抵銷後為 −(${Math.abs(a)} − ${b}) ＝ ${answer}`;
        } else if (kind === 'neg-subtraction') {
          const a = 3 + Math.floor(random() * 12);
          const b = a + 4 + Math.floor(random() * 14);
          answer = a - b;
          prompt = `${a} − ${b} ＝ ？`;
          explain = `小數減大數為負，差值為 ${b} − ${a} ＝ ${b - a} → ${answer}`;
        } else {
          // simple-equation
          if (random() < 0.5) {
            const x = 3 + Math.floor(random() * 15);
            const k = 4 + Math.floor(random() * 12);
            const rhs = x + k;
            answer = x;
            prompt = `x ＋ ${k} ＝ ${rhs}，x ＝ ？`;
            explain = `等號兩邊同減 ${k}：x ＝ ${rhs} − ${k} ＝ ${x}`;
          } else {
            const m = 2 + Math.floor(random() * 6);
            const x = 2 + Math.floor(random() * 11);
            const rhs = m * x;
            answer = x;
            prompt = `${m}x ＝ ${rhs}，x ＝ ？`;
            explain = `等號兩邊同除以 ${m}：x ＝ ${rhs} ÷ ${m} ＝ ${x}`;
          }
        }
      } while (seen.has(prompt));
      seen.add(prompt);
      return {
        id: index + 1,
        kind,
        difficulty: diff,
        prompt,
        explain,
        ...createNumericChoices(answer, random, { allowNegative: true }),
      };
    });
  }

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
    return {
      id: index + 1,
      kind,
      difficulty: diff,
      left,
      right,
      prompt,
      explain: buildBasicExplanation(kind, left, right, answer),
      ...createNumericChoices(answer, random),
    };
  });
}
