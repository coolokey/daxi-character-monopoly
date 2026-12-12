import { tankDistance } from './tank.js';

export const FEEDBACK_HOLD_MS = 1200;
export const TANK_SHOT_HOLD_MS = 1600;
export const DUEL_TOTAL_QUESTIONS = 5;
const STARTING_METER = 50;

const RIGHT_ENCOURAGEMENTS = Object.freeze([
  '算得又穩又準，繼續保持好手感！',
  '專注力滿分，這個節奏非常棒！',
  '思考清晰不慌張，漂亮拿下一分！',
]);

const WRONG_ADVANCE_ENCOURAGEMENTS = Object.freeze([
  '看過正解就多記住一題，下一題一定行！',
  '每次練習都在累積實力，我們繼續往前！',
  '把這題的小技巧記下來，下回馬上答中！',
]);

/**
 * Resolves the display choice string for a math duel question once an answer may be revealed.
 */
export function resolveQuestionAnswer(question) {
  if (!question) return null;
  if (Number.isInteger(question.answerIndex) && question.choices?.[question.answerIndex] !== undefined) {
    return String(question.choices[question.answerIndex]);
  }
  const match = String(question.prompt || '').match(/^\s*(\d+)\s*([×＋+*xX])\s*(\d+)\s*[＝=]\s*[？?]\s*$/);
  if (!match) return null;
  const lhs = Number(match[1]);
  const op = match[2];
  const rhs = Number(match[3]);
  const computed = op === '×' || op === '*' || op === 'x' || op === 'X' ? lhs * rhs : lhs + rhs;
  if (Array.isArray(question.choices)) {
    const found = question.choices.find(c => Number(c) === computed);
    if (found !== undefined) return String(found);
  }
  return String(computed);
}

/**
 * Generates a concise 1-line calculation breakdown so students learn immediately after a miss.
 */
export function buildMathExplanation(question) {
  if (!question) return null;
  if (question.explain) return String(question.explain);
  const prompt = String(question.prompt || '');
  const m = prompt.match(/^\s*(\d+)\s*([×＋+*xX])\s*(\d+)\s*[＝=]\s*[？?]\s*$/);
  if (!m) {
    const ans = resolveQuestionAnswer(question);
    return ans !== null ? `正確答案是 ${ans}，核對正負號與計算順序。` : null;
  }
  const left = Number(m[1]);
  const op = m[2];
  const right = Number(m[3]);
  if (op === '×' || op === '*' || op === 'x' || op === 'X') {
    return `${left} × ${right} 代表 ${left} 個 ${right} 相加 ＝ ${left * right}`;
  }
  if (left >= 10 && right >= 10) {
    const tL = Math.floor(left / 10) * 10;
    const oL = left % 10;
    const tR = Math.floor(right / 10) * 10;
    const oR = right % 10;
    return `十位 ${tL}＋${tR}＝${tL + tR}，個位 ${oL}＋${oR}＝${oL + oR} → ${left + right}`;
  }
  return `從 ${left} 往上加 ${right} ＝ ${left + right}`;
}

/**
 * Builds performance-tailored end-of-match headline and subline copy.
 */
export function buildResultSummaryCopy({ state, mode, mySeat = 0, localMode = false, stats = {} } = {}) {
  const challenger = state?.challenger;
  const opponent = state?.opponent;
  const myUserId = mySeat === 0 ? challenger?.id : mySeat === 1 ? opponent?.id : challenger?.id;
  const iWon = Boolean(state?.winner && state.winner === myUserId);
  const isDraw = !state?.winner && state?.status === 'ended';

  if (state?.status === 'cancelled') {
    return { headline: '對決先結束了', subline: '隨時可以再回來挑戰一場！' };
  }
  if (localMode) {
    const winnerName = state?.winner === challenger?.id ? challenger?.name : opponent?.name;
    return {
      headline: state?.winner ? `🏆 ${winnerName} 獲勝！` : '🤝 精彩平手！勢均力敵！',
      subline: state?.kind === 'formal' && state?.winner
        ? '🪙 勝者贏得 30 枚金幣，敗者不扣金幣！'
        : '同場切磋最棒了，一起再挑戰一局吧！',
    };
  }
  if (iWon) {
    return {
      headline: '🏆 太棒了！贏得本場勝利！',
      subline: state?.kind === 'formal'
        ? '🪙 本場獲得 30 枚金幣獎勵，繼續保持專注！'
        : '答題節奏很穩喔，表現太精彩了！',
    };
  }
  if (isDraw) {
    return {
      headline: '🤝 勢均力敵・精彩平手！',
      subline: '雙方實力不相上下，再來一局分高下吧！',
    };
  }

  const seatIdx = mySeat === 1 ? 1 : 0;
  const scores = state?.scores || [0, 0];
  const health = state?.health || [50, 50];
  const myScore = Math.max(0, Number(stats?.myCorrect ?? scores[seatIdx] ?? 0));
  const oppScore = Math.max(0, Number(scores[1 - seatIdx] ?? 0));
  const closeMargin = (oppScore - Number(scores[seatIdx] || 0)) <= 1
    || (mode === 'duel' && (health[seatIdx] === 0 && (health[1 - seatIdx] || 50) <= 10));

  if (closeMargin) {
    return {
      headline: '🌟 就差一點點，下局很有機會！',
      subline: state?.kind === 'formal'
        ? `這場答對 ${myScore} 題且不扣金幣，下回再衝一步就能反超！`
        : `這場答對 ${myScore} 題，只差 1 步就能追平或拿下勝利！`,
    };
  }
  if (myScore === 0) {
    return {
      headline: '🌱 完成挑戰！先記住題型與節奏',
      subline: '看看底下的錯題解析，下一局先挑戰答對 1 題！',
    };
  }
  const nextGoal = Math.min(DUEL_TOTAL_QUESTIONS, myScore + 1);
  return {
    headline: `💪 這次答對 ${myScore} 題，下次挑戰 ${nextGoal} 題！`,
    subline: state?.kind === 'formal'
      ? '這場不扣金幣，每一次作答都讓你越來越熟悉！'
      : '每次練習都在累積實力，看懂解析後再來一局吧！',
  };
}

/**
 * Computes tug-of-war ruler markers, lead counts, and encouraging progress copy.
 */
export function computeTugProgress(scores = [0, 0], questionIndex = 0, mySeat = -1) {
  const s0 = Math.max(0, Number(scores?.[0]) || 0);
  const s1 = Math.max(0, Number(scores?.[1]) || 0);
  const diffLeft = s0 - s1;
  const remaining = Math.max(0, DUEL_TOTAL_QUESTIONS - (Number(questionIndex) || 0));
  const absDiff = Math.abs(diffLeft);
  const nearWin = remaining > 0 && absDiff >= 1 && (remaining <= 2 || Math.ceil((remaining + 1 - absDiff) / 2) === 1);
  // Visual displacement percent (-22%..+22%), where + is toward right side to match tugPosition sign.
  const visualOffsetPct = Math.max(-22, Math.min(22, (s1 - s0) * 7.5));

  let stepsText = '';
  if (mySeat === 0 || mySeat === 1) {
    const myLead = mySeat === 0 ? diffLeft : -diffLeft;
    if (myLead === 0) {
      stepsText = remaining > 0 ? `中線均勢・答對就先拉進 1 步！（剩 ${remaining} 題）` : '雙方勢均力敵！';
    } else if (myLead > 0) {
      const needToClinch = Math.ceil((remaining + 1 - myLead) / 2);
      if (needToClinch <= 0) {
        stepsText = `領先 ${myLead} 步・已鎖定勝局！`;
      } else if (remaining <= 0) {
        stepsText = `領先 ${myLead} 步！`;
      } else {
        stepsText = `領先 ${myLead} 步・還差 ${needToClinch} 題穩穩拿下！`;
      }
    } else {
      const deficit = Math.abs(myLead);
      if (remaining === 0) {
        stepsText = `差 ${deficit} 步・很努力了！`;
      } else if (deficit > remaining) {
        stepsText = `差 ${deficit} 步・先拿下一題縮短距離！`;
      } else {
        stepsText = `還差 ${deficit} 步追平・剩 ${remaining} 題有機會！`;
      }
    }
  } else {
    if (diffLeft === 0) {
      stepsText = `旗幟在中線・還剩 ${remaining} 題`;
    } else {
      const leaderLabel = diffLeft > 0 ? '左方' : '右方';
      stepsText = `${leaderLabel}領先 ${absDiff} 步・剩 ${remaining} 題`;
    }
  }

  return {
    diffLeft,
    absDiff,
    remaining,
    nearWin,
    visualOffsetPct,
    stepsText,
  };
}

/**
 * Builds normalized shared answer/shot feedback metadata across all 3 duel minigames.
 */
export function buildDuelFeedback({ mode, prevState, nextState, event, myUserId, localMode = false, streak = 1 }) {
  if (!nextState || !event) return null;
  const comboStreak = Math.max(1, Number(streak) || 1);
  const challenger = nextState.challenger || prevState?.challenger;
  const opponent = nextState.opponent || prevState?.opponent;
  const actorSeat = event.player && event.player === challenger?.id ? 0 : event.player && event.player === opponent?.id ? 1 : -1;
  const targetSeat = actorSeat === 0 ? 1 : 0;
  const actorName = (actorSeat === 0 ? challenger?.name : opponent?.name) || (actorSeat === 0 ? '左方玩家' : '右方玩家');
  const targetName = (targetSeat === 0 ? challenger?.name : opponent?.name) || (targetSeat === 0 ? '左方玩家' : '右方玩家');
  const isMine = !localMode && Boolean(myUserId && event.player === myUserId);
  const isCpuMatch = opponent?.id === 'cpu';
  const prevQIdx = Number(prevState?.questionIndex ?? event.questionIndex ?? 0);
  const nextQIdx = Number(nextState.questionIndex ?? prevQIdx);
  const advanced = nextQIdx !== prevQIdx || nextState.status === 'ended' || Boolean(event.advanced);
  const prevQuestion = prevState?.question || null;
  const revealed = resolveQuestionAnswer(prevQuestion);
  const canRevealAnswer = Boolean(revealed && (advanced || isCpuMatch));
  const explain = canRevealAnswer ? buildMathExplanation(prevQuestion) : null;

  if (event.kind === 'shot') {
    const hpBefore = prevState?.health?.[targetSeat] ?? STARTING_METER;
    const hpAfter = nextState.health?.[targetSeat] ?? hpBefore;
    const damage = Number(event.damage ?? Math.max(0, hpBefore - hpAfter));
    const landing = Math.round(Number(event.landing) || 0);
    const distance = Math.round(Number(event.distance) || tankDistance(prevQIdx));
    const missM = Math.round(Math.abs(landing - distance));

    if (damage >= 10) {
      return {
        kind: 'shot',
        correct: true,
        icon: '✓',
        tone: isMine || localMode || actorSeat === 0 ? 'good' : 'rival',
        holdMs: TANK_SHOT_HOLD_MS,
        actorSeat,
        questionIndex: prevQIdx,
        clickedIndex: null,
        correctAnswer: null,
        title: isMine ? '✓ 直接命中！💥 命中中心' : `✓ ${actorName} 直接命中！💥`,
        encourage: '角度與火力配合得天衣無縫，漂亮一擊！',
        statusDelta: `${targetName} 護盾 ${hpBefore} → ${hpAfter}（↓ −10 盾） · 落點 ${landing}m（目標 ${distance}m）`,
      };
    }
    if (damage > 0) {
      return {
        kind: 'shot',
        correct: true,
        icon: '✓',
        tone: isMine || localMode || actorSeat === 0 ? 'good' : 'rival',
        holdMs: TANK_SHOT_HOLD_MS,
        actorSeat,
        questionIndex: prevQIdx,
        clickedIndex: null,
        correctAnswer: null,
        title: isMine ? '✓ 擦邊命中！⚡ 震動護盾' : `✓ ${actorName} 擦邊命中！⚡`,
        encourage: '成功造成傷害！再微調一點點就能正中紅心。',
        statusDelta: `${targetName} 護盾 ${hpBefore} → ${hpAfter}（↓ −${damage} 盾） · 落點 ${landing}m（誤差 ${missM}m）`,
      };
    }
    return {
      kind: 'shot',
      correct: false,
      icon: '✗',
      tone: 'wrong',
      holdMs: TANK_SHOT_HOLD_MS,
      actorSeat,
      questionIndex: prevQIdx,
      clickedIndex: null,
      correctAnswer: null,
      title: isMine ? '✗ 差一點點！💨 快打中了' : `✗ ${actorName} 差一點點！💨`,
      encourage: '別急！看清楚地面落點標記，微調角度或火力一定中！',
      statusDelta: `${targetName} 護盾維持 ${hpAfter} · 落點 ${landing}m（目標 ${distance}m，差 ${missM}m）`,
    };
  }

  if (event.kind === 'aim') {
    return {
      kind: 'aim',
      correct: true,
      streak: comboStreak,
      icon: '✓',
      tone: isMine || localMode || actorSeat === 0 ? 'good' : 'rival',
      holdMs: FEEDBACK_HOLD_MS,
      actorSeat,
      questionIndex: prevQIdx,
      clickedIndex: Number.isInteger(event.answerIndex) ? event.answerIndex : null,
      correctAnswer: revealed,
      title: isMine ? '✓ 答對！獲得校門砲彈！' : `✓ ${actorName} 答對！裝填砲彈中`,
      encourage: isMine ? '準備調整角度與火力，瞄準地面標記發射！' : '看看對手的瞄準方向，下一題馬上輪到你反擊！',
      statusDelta: `已裝填砲彈（目標距離 ${tankDistance(prevQIdx)}m）`,
    };
  }

  if (event.correct) {
    const tone = isMine || localMode || actorSeat === 0 ? 'good' : 'rival';
    const encourage = isMine || localMode || actorSeat === 0
      ? RIGHT_ENCOURAGEMENTS[prevQIdx % RIGHT_ENCOURAGEMENTS.length]
      : '對手搶先一步了，穩住呼吸準備下一題再追回來！';

    if (mode === 'tug') {
      const sBefore = prevState?.scores || [0, 0];
      const sAfter = nextState.scores || [0, 0];
      const sideWord = actorSeat === 0 ? '左側' : '右側';
      return {
        kind: 'answer',
        correct: true,
        streak: comboStreak,
        icon: '✓',
        tone,
        holdMs: FEEDBACK_HOLD_MS,
        actorSeat,
        questionIndex: prevQIdx,
        clickedIndex: Number.isInteger(event.answerIndex) ? event.answerIndex : null,
        correctAnswer: revealed,
        title: isMine ? '✓ 答對！拉近一步！' : `✓ ${actorName} 答對！往${sideWord}拉近一步！`,
        encourage,
        statusDelta: `比分 ${sBefore[0]}:${sBefore[1]} → ${sAfter[0]}:${sAfter[1]}（旗幟向${sideWord}推進 1 步）`,
      };
    }

    const hpBefore = prevState?.health?.[targetSeat] ?? STARTING_METER;
    const hpAfter = nextState.health?.[targetSeat] ?? hpBefore;
    const delta = Math.max(0, hpBefore - hpAfter) || 10;
    const callout = event.callout ? `「${event.callout}」` : '發動攻勢';
    return {
      kind: 'answer',
      correct: true,
      streak: comboStreak,
      icon: '✓',
      tone,
      holdMs: FEEDBACK_HOLD_MS,
      actorSeat,
      questionIndex: prevQIdx,
      clickedIndex: Number.isInteger(event.answerIndex) ? event.answerIndex : null,
      correctAnswer: revealed,
      title: isMine ? `✓ 答對！${callout}！` : `✓ ${actorName} 答對！${callout}！`,
      encourage,
      statusDelta: `${targetName} HP ${hpBefore} → ${hpAfter}（↓ −${delta} HP）`,
    };
  }

  // Wrong answer path: clear X icon, non-blaming encouragement, show correct answer when safe.
  const wrongEncourage = canRevealAnswer
    ? WRONG_ADVANCE_ENCOURAGEMENTS[prevQIdx % WRONG_ADVANCE_ENCOURAGEMENTS.length]
    : `沒關係！這題不扣分，先換 ${targetName} 作答看看。`;

  const statusDelta = mode === 'tug'
    ? (advanced ? `第 ${prevQIdx + 1} 題雙方均未答中，旗幟回中準備第 ${Math.min(DUEL_TOTAL_QUESTIONS, nextQIdx + 1)} 題` : `旗幟輕微晃動後穩住 · 換 ${targetName} 試答`)
    : (advanced ? `第 ${prevQIdx + 1} 題雙方均未得分，進入第 ${Math.min(DUEL_TOTAL_QUESTIONS, nextQIdx + 1)} 題` : `HP 維持不變 · 換 ${targetName} 作答`);

  return {
    kind: 'answer',
    correct: false,
    icon: '✗',
    tone: 'wrong',
    holdMs: FEEDBACK_HOLD_MS,
    actorSeat,
    questionIndex: prevQIdx,
    clickedIndex: Number.isInteger(event.answerIndex) ? event.answerIndex : null,
    correctAnswer: canRevealAnswer ? revealed : null,
    title: isMine ? '✗ 這題還沒答對' : `✗ ${actorName} 這題還沒答對`,
    encourage: wrongEncourage,
    explain,
    statusDelta,
  };
}

/**
 * Generates up to 3 concise highlight badges for the end-of-match summary card.
 */
export function buildMatchHighlights({ mode, stats = {}, state, mySeat = 0 }) {
  const seatIdx = mySeat === 1 ? 1 : 0;
  const playedQuestions = Math.max(
    stats.questionsSeen || 0,
    Math.min(DUEL_TOTAL_QUESTIONS, Number(state?.questionIndex || 0) || (state?.status === 'ended' ? DUEL_TOTAL_QUESTIONS : 0))
  );
  const myCorrect = stats.myCorrect || state?.scores?.[seatIdx] || 0;
  const maxStreak = stats.maxStreak || 0;
  const highlights = [
    { icon: '📝', label: '本局完成', value: `${playedQuestions}／${DUEL_TOTAL_QUESTIONS} 題` },
    { icon: '⚡', label: '最佳連對', value: maxStreak > 0 ? `連續 ${maxStreak} 題` : `答對 ${myCorrect} 題` },
  ];

  if (mode === 'tank') {
    if (stats.bestMiss !== null && Number.isFinite(stats.bestMiss)) {
      const label = stats.directHits > 0 ? '正中靶心' : '最佳準度';
      highlights.push({ icon: '🎯', label, value: `誤差 ${Math.round(stats.bestMiss)}m` });
    } else {
      highlights.push({ icon: '🛡️', label: '剩餘護盾', value: `${state?.health?.[seatIdx] ?? 0} 盾` });
    }
  } else if (mode === 'tug') {
    const maxLead = Math.max(0, stats.maxLead || 0);
    highlights.push({
      icon: '⚑',
      label: maxLead > 0 ? '最大領先' : '全場拉鋸',
      value: maxLead > 0 ? `領先 ${maxLead} 步` : `答對 ${myCorrect} 題`,
    });
  } else {
    highlights.push({ icon: '💚', label: '剩餘體力', value: `${state?.health?.[seatIdx] ?? 0} HP` });
  }
  return highlights;
}
