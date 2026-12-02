import { marbleAdapter } from './adapters/marble.js';
import { minerAdapter } from './adapters/miner.js';
import { towerAdapter } from './adapters/tower.js';
import { clawAdapter } from './adapters/claw.js';
import { fishingAdapter } from './adapters/fishing.js';
import { poolAdapter } from './adapters/pool.js';
import { brickAdapter } from './adapters/brick.js';

export const MINIGAME_REGISTRY = Object.freeze({
  k13: marbleAdapter,
  b05: minerAdapter,
  k08: towerAdapter,
  b23: clawAdapter,
  b08: fishingAdapter,
  b20: poolAdapter,
  b21: brickAdapter,
});

export function getMinigameAdapter(gameId) {
  return MINIGAME_REGISTRY[gameId] || null;
}
