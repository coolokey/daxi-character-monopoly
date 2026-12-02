import { ROUTE } from '../data.js';
import { MARBLE_BOOTH_TILES, isMarbleBoothTile } from '../marble-physics.js';

export { MARBLE_BOOTH_TILES, isMarbleBoothTile };

export const CARNIVAL_GAME_IDS = Object.freeze(['b05', 'k08', 'b23', 'b08', 'b20', 'b21']);
export const ALL_MINIGAME_IDS = Object.freeze(['k13', ...CARNIVAL_GAME_IDS]);

export function normalizeBattleMinigameIds(ids) {
  return Array.isArray(ids) && ids.length === 3 && new Set(ids).size === 3 && ids.every(id => ALL_MINIGAME_IDS.includes(id))
    ? [...ids] : [];
}

export function pickBattleMinigameIds(random = Math.random) {
  const pool = [...ALL_MINIGAME_IDS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

/**
 * Progressively enabled across Batch 1 -> Batch 2 -> Batch 3 so every checkpoint
 * never routes players into an unimplemented game stub.
 */
export const ENABLED_CARNIVAL_GAMES = Object.freeze(['b05', 'k08', 'b23', 'b08', 'b20', 'b21']);

export const MINIGAME_TIERS = Object.freeze({
  bronze: 15,
  gift: 20,
  silver: 25,
  gold: 35,
  master: 50,
  ace: 55,
});

export const MINIGAME_COIN_CAP = 60;
export const MINIGAME_SHIELD_BONUS = 10;

function pickCarnivalBoothTiles(count = 10) {
  const marbleSet = new Set(MARBLE_BOOTH_TILES);
  const candidates = ROUTE.filter(
    t => t.type === 'coin' && !t.junction && !t.roomId && t.index > 10 && !marbleSet.has(t.index),
  );
  if (candidates.length <= count) return candidates.map(t => t.index);

  const chosen = [];
  const chosenSet = new Set();
  for (let slot = 0; slot < count; slot++) {
    const targetPos = Math.floor(((slot + 0.5) / count) * candidates.length);
    let bestTile = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const tile = candidates[i];
      if (chosenSet.has(tile.index)) continue;
      let nearest = Infinity;
      for (const m of MARBLE_BOOTH_TILES) nearest = Math.min(nearest, Math.abs(tile.index - m));
      for (const c of chosen) nearest = Math.min(nearest, Math.abs(tile.index - c));
      const spacingPenalty = nearest < 12 ? (12 - nearest) * 25 : 0;
      const distPenalty = Math.abs(i - targetPos);
      const score = distPenalty + spacingPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestTile = tile;
      }
    }
    if (bestTile) {
      chosen.push(bestTile.index);
      chosenSet.add(bestTile.index);
    }
  }
  return chosen.sort((a, b) => a - b);
}

export const CARNIVAL_BOOTH_TILES = Object.freeze(pickCarnivalBoothTiles(10));
export const ALL_BOOTH_TILES = Object.freeze(
  [...MARBLE_BOOTH_TILES, ...CARNIVAL_BOOTH_TILES].sort((a, b) => a - b),
);

export function isCarnivalBoothTile(tileIndex) {
  return CARNIVAL_BOOTH_TILES.includes(tileIndex);
}

export function isAnyBoothTile(tileIndex) {
  return isMarbleBoothTile(tileIndex) || isCarnivalBoothTile(tileIndex);
}

export function pickNextCarnivalGameId(player, enabledIds = ENABLED_CARNIVAL_GAMES, seed = 0) {
  const pool = Array.isArray(enabledIds) ? enabledIds.filter(id => CARNIVAL_GAME_IDS.includes(id)) : [];
  if (!pool.length) return null;
  const played = Array.isArray(player?.playedMinigames) ? player.playedMinigames : [];
  const unplayed = pool.filter(id => !played.includes(id));
  const bag = unplayed.length ? unplayed : pool;
  const idx = Math.abs(Number(seed) || 0) % bag.length;
  return bag[idx];
}

export function nextPlayedBag(played = [], gameId, enabledIds = ENABLED_CARNIVAL_GAMES) {
  const clean = Array.isArray(played) ? played.filter(id => ALL_MINIGAME_IDS.includes(id)) : [];
  const updated = clean.includes(gameId) ? [...clean] : [...clean, gameId];
  const activePool = Array.isArray(enabledIds) && enabledIds.length ? enabledIds : CARNIVAL_GAME_IDS;
  const allCovered = activePool.every(id => updated.includes(id));
  return allCovered ? [] : updated;
}
