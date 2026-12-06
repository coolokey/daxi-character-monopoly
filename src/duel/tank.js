export const tankDistance = round => 240 + (Math.max(0, Number(round) || 0) % 3) * 30;
export function calculateTankShot(angle, power, round = 0) {
  if (!Number.isFinite(angle) || !Number.isFinite(power) || angle < 15 || angle > 75 || power < 30 || power > 75) throw Error('角度或火力超出範圍');
  const distance = tankDistance(round);
  const landing = power * power * Math.sin(angle * Math.PI / 90) / 9.8;
  const miss = Math.abs(landing - distance);
  const damage = miss <= 14 ? 10 : miss <= 32 ? 5 : 0;
  return { angle, power, distance, landing, damage, hit: damage > 0 };
}
export function tankWinner(health, scores) {
  return health[0] !== health[1] ? (health[0] > health[1] ? 0 : 1)
    : scores[0] !== scores[1] ? (scores[0] > scores[1] ? 0 : 1) : null;
}
export function fireLocalTank(state, seat, angle, power) {
  if (state.status !== 'playing' || state.pendingShot?.seat !== seat) return state;
  const shot = calculateTankShot(angle, power, state.questionIndex);
  const health = [...state.health], scores = [...state.scores];
  health[1-seat] = Math.max(0, health[1-seat] - shot.damage);
  if (shot.hit) scores[seat]++;
  const questionIndex = state.questionIndex + 1;
  const ended = questionIndex >= 5 || health.includes(0);
  return {...state, health, scores, questionIndex, pendingShot:null, eligible:[true,true],status:ended?'ended':'playing',
    winner:ended?tankWinner(health,scores):null,
    lastAnswer:{seat,correct:shot.hit,answeredCorrect:true,kind:'shot',questionIndex:state.questionIndex,...shot}};
}
