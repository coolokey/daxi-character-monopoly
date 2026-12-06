export const DUEL_STARTING_HEALTH = 50;

import { tankWinner } from './tank.js';
export function createDuelState(questions, {gameMode='duel'} = {}) {
  if (!Array.isArray(questions) || questions.length !== 5) throw new Error('對決需要 5 題');
  return {
    questions,
    questionIndex: 0,
    scores: [0, 0],
    health: [DUEL_STARTING_HEALTH, DUEL_STARTING_HEALTH],
    eligible: [true, true],
    status: 'playing',
    winner: null,
    lastAnswer: null,
    gameMode, pendingShot:null,
  };
}

export function submitDuelAnswer(state, seat, answerIndex) {
  if (state?.status !== 'playing' || ![0, 1].includes(seat) || !state.eligible[seat]
      || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) return state;
  const correct = answerIndex === state.questions[state.questionIndex].answerIndex;
  if (correct && state.gameMode === 'tank') return {...state,eligible:[false,false],pendingShot:{seat},
    lastAnswer:{seat,answerIndex,correct:true,kind:'aim',questionIndex:state.questionIndex}};
  const scores = [...state.scores];
  const health = [...state.health];
  const eligible = [...state.eligible];
  let questionIndex = state.questionIndex;
  if (correct) {
    scores[seat] += 1;
    health[1 - seat] = Math.max(0, health[1 - seat] - 10);
    questionIndex += 1;
  } else {
    eligible[seat] = false;
    if (!eligible[0] && !eligible[1]) questionIndex += 1;
  }
  const ended = health.includes(0) || questionIndex >= 5;
  const winner = !ended ? null : state.gameMode==='tank' ? tankWinner(health,scores)
    : health[0] === 0 ? 1
    : health[1] === 0 ? 0
    : scores[0] === scores[1] ? null
    : scores[0] > scores[1] ? 0 : 1;
  return {
    ...state,
    questionIndex,
    scores,
    health,
    eligible: questionIndex !== state.questionIndex ? [true, true] : eligible,
    status: ended ? 'ended' : 'playing',
    winner,
    lastAnswer: { seat, answerIndex, correct, questionIndex: state.questionIndex },
  };
}
