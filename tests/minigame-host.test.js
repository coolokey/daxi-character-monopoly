import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE } from '../src/data.js';
import {
  ALL_MINIGAME_IDS,
  CARNIVAL_BOOTH_TILES,
  ENABLED_CARNIVAL_GAMES,
  MARBLE_BOOTH_TILES,
  MINIGAME_COIN_CAP,
  MINIGAME_TIERS,
  isCarnivalBoothTile,
  isMarbleBoothTile,
  nextPlayedBag,
  pickNextCarnivalGameId,
} from '../src/minigames/booth-tiles.js';
import { getMinigameAdapter } from '../src/minigames/registry.js';
import { resolveSfxCue } from '../src/minigames/sfx.js';
import { advance, createGame, resolveMarble, resolveMinigame, restore, roll, useItem } from '../src/engine.js';
import { ITEM_MAP } from '../src/items.js';

test('CARNIVAL_BOOTH_TILES selects 10 valid non-overlapping coin tiles after ROUTE[3]', () => {
  assert.equal(CARNIVAL_BOOTH_TILES.length, 10);
  const firstCoin = ROUTE.find(t => t.type === 'coin');
  const seen = new Set(MARBLE_BOOTH_TILES);
  for (const idx of CARNIVAL_BOOTH_TILES) {
    assert.ok(idx > firstCoin.index);
    assert.equal(seen.has(idx), false);
    seen.add(idx);
    const tile = ROUTE[idx];
    assert.equal(tile.type, 'coin');
    assert.equal(Boolean(tile.junction), false);
    assert.equal(Boolean(tile.roomId), false);
    assert.equal(isMarbleBoothTile(idx), false);
    assert.equal(isCarnivalBoothTile(idx), true);
  }
});

test('pickNextCarnivalGameId cycles cleanly without repeats until all enabled games are played', () => {
  const pool = ['b05', 'k08', 'b23', 'b08'];
  const p = { playedMinigames: [] };
  const picked = [];
  for (let i = 0; i < 4; i++) {
    const id = pickNextCarnivalGameId(p, pool, 1);
    assert.ok(id && !picked.includes(id));
    picked.push(id);
    p.playedMinigames = nextPlayedBag(p.playedMinigames, id, pool);
  }
  assert.deepEqual(p.playedMinigames, []);
  const fifth = pickNextCarnivalGameId(p, pool, 0);
  assert.equal(fifth, 'b05');
});

test('resolveMinigame enforces anti-inflation coin cap, gift track, and shield consumption', () => {
  const g = createGame(2);
  g.players[0].effects.shield = true;
  g.phase = 'event';
  g.queue.push({ kind: 'minigame', gameId: 'k08', zone: ROUTE[CARNIVAL_BOOTH_TILES[0]].zone, id: 'mg-1', tileIndex: CARNIVAL_BOOTH_TILES[0] });

  const startCoins = g.players[0].coins;
  const res = resolveMinigame(g, { tier: 'ace', shielded: true, consumedShield: true, label: '最高之塔' });
  assert.equal(res.coins, MINIGAME_COIN_CAP); // 55 + 10 clamped cleanly to 60
  assert.equal(res.shieldBonus, 5);
  assert.equal(g.players[0].coins, startCoins + 60);
  assert.equal(g.players[0].effects.shield, false);
  assert.equal(g.phase, 'end');

  // Gift track caps coins to gift base + shield and grants item or overflow
  g.phase = 'event';
  g.queue.push({ kind: 'minigame', gameId: 'b05', zone: ROUTE[CARNIVAL_BOOTH_TILES[1]].zone, id: 'mg-2', tileIndex: CARNIVAL_BOOTH_TILES[1] });
  const giftRes = resolveMinigame(g, { tier: 'master', shielded: true, grantItem: true, label: '黃金尋寶' });
  assert.equal(giftRes.tier, 'gift');
  assert.equal(giftRes.coins, MINIGAME_TIERS.gift + 10);
  assert.ok(giftRes.itemResult.granted || giftRes.itemResult.overflowCoins > 0);
});

test('restore validates minigame queue entries and legacy saves missing playedMinigames', () => {
  const g = createGame(2);
  delete g.players[0].playedMinigames;
  delete g.players[1].playedMinigames;
  const migrated = restore(JSON.stringify(g));
  assert.ok(migrated);
  assert.deepEqual(migrated.players[0].playedMinigames, []);

  g.phase = 'event';
  g.queue.push({ kind: 'minigame', gameId: ALL_MINIGAME_IDS[1], zone: ROUTE[12].zone, id: 'mg-ok', tileIndex: 12 });
  const okRestored = restore(JSON.stringify(g));
  assert.ok(okRestored);
  assert.equal(okRestored.queue[0]?.gameId, ALL_MINIGAME_IDS[1]);

  g.queue[0].gameId = 'invalid-game';
  assert.equal(restore(JSON.stringify(g)), null);
});

test('resolveSfxCue maps legacy minigame cues cleanly to existing audio assets', () => {
  assert.equal(resolveSfxCue('coin'), 'purchase');
  assert.equal(resolveSfxCue('wrong'), 'retry');
  assert.equal(resolveSfxCue('upgrade'), 'upgrade');
  assert.equal(resolveSfxCue('unknown-cue'), 'click');
});

test('former carnival booths now queue math duel while old adapters remain loadable for saved events', () => {
  assert.equal(ENABLED_CARNIVAL_GAMES.length, 6);
  for (const id of ALL_MINIGAME_IDS) {
    const adapter = getMinigameAdapter(id);
    assert.ok(adapter && typeof adapter.mount === 'function', `Expected adapter ${id}`);
  }

  const g = createGame(2);
  const boothIdx = CARNIVAL_BOOTH_TILES[0];
  g.players[0].position = boothIdx - 1;
  const before = g.players[0].coins;
  roll(g, 1);
  advance(g);
  assert.equal(g.phase, 'event');
  assert.equal(g.queue[0]?.kind, 'duel');
  assert.equal(g.players[0].coins, before + 20); // 擲骰補給；對決金幣只給勝者

  const restored = restore(JSON.stringify(g));
  assert.ok(restored);
  assert.equal(restored.queue[0]?.kind, 'duel');
  restored.queue[0] = { kind: 'minigame', gameId: 'b05', zone: g.queue[0].zone, id: 'legacy-minigame', tileIndex: boothIdx };
  const settled = resolveMinigame(restored, { tier: 'gold', shielded: true, label: '測試結算' });
  assert.equal(settled.coins, 45); // 35 gold + 10 shield
  assert.equal(restored.players[0].coins, before + 20 + 45);
  assert.equal(restored.phase, 'end');
});

test('umbrella item is usable during event phase (minigame and fate cards)', () => {
  assert.ok(ITEM_MAP.umbrella.phases.includes('event'));
  const g = createGame(2);
  g.players[0].items.push('umbrella');
  g.phase = 'event';
  g.queue.push({ kind: 'minigame', gameId: 'b05', zone: ROUTE[CARNIVAL_BOOTH_TILES[0]].zone, id: 'mg-u', tileIndex: CARNIVAL_BOOTH_TILES[0] });

  assert.doesNotThrow(() => useItem(g, 0));
  assert.equal(g.players[0].effects.shield, true);
  assert.equal(g.players[0].items.length, 0);
});

test('resolveMarble and resolveMinigame preserve event queue when called on mismatched event kind', () => {
  const g = createGame(2);
  g.phase = 'event';
  g.queue.push({ kind: 'quest', zone: ROUTE[1].zone, id: 'q-keep' });

  assert.throws(() => resolveMarble(g, { slotIndex: 2 }), /彈珠競速/);
  assert.equal(g.queue.length, 1);
  assert.equal(g.queue[0].id, 'q-keep');

  assert.throws(() => resolveMinigame(g, { tier: 'gold' }), /嘉年華攤位/);
  assert.equal(g.queue.length, 1);
  assert.equal(g.queue[0].id, 'q-keep');
});

test('minerAdapter declares b05-stage.jpg backdrop and fishingAdapter fallback preserves shield bonus', () => {
  const miner = getMinigameAdapter('b05');
  assert.equal(miner.stageBgPath, 'art/minigames/b05-stage.jpg');

  const fishing = getMinigameAdapter('b08');
  let fallbackReason = null;
  const inst = fishing.mount(null, null, null, {
    getShielded: () => true,
    reportFallback: reason => { fallbackReason = reason; },
  });
  assert.equal(fallbackReason, 'missing_mount_containers');
  const reward = inst.fastSolve();
  assert.equal(reward.shieldBonus, 10);
  assert.equal(reward.coins, 25);
});
