import { ROUTE } from '../data.js';
import { MARBLE_BOOTH_TILES, isMarbleBoothTile } from '../marble-physics.js';

export { MARBLE_BOOTH_TILES, isMarbleBoothTile };

export const CARNIVAL_GAME_IDS = Object.freeze(['b05', 'k08', 'b23', 'b08', 'b20', 'b21']);
export const ALL_MINIGAME_IDS = Object.freeze(['k13', ...CARNIVAL_GAME_IDS]);
export const DUEL_GAME_IDS = Object.freeze(['duel', 'tug', 'tank']);

export function normalizeBattleDuelTiles(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const normalized = {};
  const seen = new Set();
  for (const gameId of DUEL_GAME_IDS) {
    const idx = raw[gameId];
    if (!Number.isInteger(idx) || idx <= 0 || idx >= ROUTE.length || seen.has(idx)) {
      return null;
    }
    const tile = ROUTE[idx];
    if (!tile || tile.junction || tile.roomId) return null;
    seen.add(idx);
    normalized[gameId] = idx;
  }
  return normalized;
}

export function getBattleDuelCandidateTiles(excludeIndices = []) {
  const excludeSet = new Set(
    Array.isArray(excludeIndices) || excludeIndices instanceof Set ? excludeIndices : [],
  );
  return ROUTE
    .filter(
      t => (t.type === 'coin' || t.type === 'quest') && !t.junction && !t.roomId && t.index > 0 && !excludeSet.has(t.index),
    )
    .map(t => t.index);
}

export function pickBattleDuelTiles(candidatesOrExclude = [], random = Math.random) {
  let input = candidatesOrExclude;
  let rng = random;
  if (typeof input === 'function') {
    rng = input;
    input = [];
  }

  let pool = [];
  if (input && typeof input === 'object' && !Array.isArray(input) && !(input instanceof Set)) {
    if (Array.isArray(input.candidates) && input.candidates.length >= 3) {
      pool = input.candidates;
    } else {
      pool = getBattleDuelCandidateTiles(input.exclude || []);
    }
  } else if (input instanceof Set) {
    pool = getBattleDuelCandidateTiles(input);
  } else if (Array.isArray(input)) {
    if (input.length === 0) {
      pool = getBattleDuelCandidateTiles();
    } else if (input.length < 3) {
      pool = getBattleDuelCandidateTiles(input);
    } else {
      const validCustom = [...new Set(input)]
        .filter(idx => Number.isInteger(idx) && idx > 0 && idx < ROUTE.length && ROUTE[idx] && !ROUTE[idx].junction && !ROUTE[idx].roomId)
        .sort((a, b) => a - b);
      pool = validCustom.length >= 3 ? validCustom : getBattleDuelCandidateTiles(input);
    }
  } else {
    pool = getBattleDuelCandidateTiles();
  }

  const cleanPool = [...new Set(pool)]
    .filter(idx => Number.isInteger(idx) && idx > 0 && idx < ROUTE.length && ROUTE[idx] && !ROUTE[idx].junction && !ROUTE[idx].roomId)
    .sort((a, b) => a - b);
  const finalPool = cleanPool.length >= 3 ? cleanPool : getBattleDuelCandidateTiles();

  const picked = [];
  for (let slot = 0; slot < 3; slot++) {
    const start = Math.floor((slot * finalPool.length) / 3);
    const end = Math.floor(((slot + 1) * finalPool.length) / 3);
    const span = Math.max(1, end - start);
    const offset = Math.min(span - 1, Math.max(0, Math.floor(rng() * span)));
    picked.push(finalPool[start + offset]);
  }

  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(rng() * (i + 1))));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  return {
    [DUEL_GAME_IDS[0]]: picked[0],
    [DUEL_GAME_IDS[1]]: picked[1],
    [DUEL_GAME_IDS[2]]: picked[2],
  };
}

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
