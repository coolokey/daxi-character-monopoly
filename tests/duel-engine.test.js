import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, roll, advance, resolveDuel, restore } from '../src/engine.js';
import { ALL_BOOTH_TILES } from '../src/minigames/booth-tiles.js';

test('攤位格改為指定對手對決事件，原有存檔可回到此事件', () => {
  const game = createGame(2);
  game.players[0].position = ALL_BOOTH_TILES[0] - 1;
  roll(game, 1);
  advance(game);
  assert.equal(game.phase, 'event');
  assert.equal(game.queue[0].kind, 'duel');
  assert.equal(game.queue[0].tileIndex, ALL_BOOTH_TILES[0]);
  assert.ok(restore(JSON.stringify(game)));
});

test('同機對決只給勝者 30 金幣，正式網路房由伺服器發獎', () => {
  const game = createGame(2);
  game.phase = 'event';
  game.queue = [{ kind: 'duel', zone: 'admin', id: 'duel-test', tileIndex: ALL_BOOTH_TILES[0] }];
  const before = game.players.map(p => p.coins);
  resolveDuel(game, { winnerPlayerIndex: 1 });
  assert.deepEqual(game.players.map(p => p.coins), [before[0], before[1] + 30]);
  assert.equal(game.phase, 'end');

  game.phase = 'event';
  game.queue = [{ kind: 'duel', zone: 'admin', id: 'duel-server', tileIndex: ALL_BOOTH_TILES[0] }];
  const after = game.players.map(p => p.coins);
  resolveDuel(game, { winnerPlayerIndex: 0, serverAwarded: true });
  assert.deepEqual(game.players.map(p => p.coins), after);
});
