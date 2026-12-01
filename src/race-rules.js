import { ROUTE, BATTLE_SPAWNS } from './data.js';

export function raceTileCandidates() {
  return ROUTE.filter(tile =>
    ['quest', 'coin'].includes(tile.type) &&
    !tile.junction && !tile.roomId &&
    BATTLE_SPAWNS.every(spawn => Math.abs(spawn.tileIndex - tile.index) > 3)
  ).map(tile => tile.index);
}

export function raceAwards(roster, winnerId, progress) {
  if (!roster.includes(winnerId)) return {};
  const runner = roster.filter(id => id !== winnerId)
    .sort((a, b) => (progress[b] || 0) - (progress[a] || 0) || roster.indexOf(a) - roster.indexOf(b))[0];
  return Object.fromEntries(roster.map(id => [id, id === winnerId ? 60 : id === runner ? 30 : 20]));
}
