import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattleGame, createGame, createPracticeGame, recoverInterruptedTurn, restore, roll } from '../src/engine.js';
import { ROUTE } from '../src/data.js';
import { DESTINY } from '../src/content.js';

test('rescue from an unanswered room forfeits purchase and gives the next player a roll', () => {
  const game = createGame(2);
  const roomIndex = ROUTE.findIndex(tile => tile.roomId);
  game.players[0].position = roomIndex;
  game.phase = 'room';
  const beforeCoins = game.players[0].coins;
  const result = recoverInterruptedTurn(game);
  assert.equal(result.fromPhase, 'room');
  assert.equal(game.phase, 'roll');
  assert.equal(game.current, 1);
  assert.equal(game.permit, null);
  assert.equal(game.players[0].coins, beforeCoins);
  assert.deepEqual(game.queue, []);
  assert.ok(restore(JSON.stringify(game)));
});

test('rescue from a queued event skips rewards and cannot be claimed twice', () => {
  const game = createPracticeGame();
  game.phase = 'event';
  game.queue.push({ kind: 'quest', zone: ROUTE[0].zone, eventIndex: 0, id: 'quest-test' });
  const beforeCoins = game.players[0].coins;
  const result = recoverInterruptedTurn(game);
  assert.equal(result.skippedEvents, 1);
  assert.equal(game.phase, 'roll');
  assert.equal(game.players[0].coins, beforeCoins);
  assert.deepEqual(game.queue, []);
  assert.equal(recoverInterruptedTurn(game).skippedEvents, 0);
  assert.ok(restore(JSON.stringify(game)));
});

test('rescue settles a destiny card so a negative card cannot be evaded', () => {
  const game = createPracticeGame();
  const cardIndex = DESTINY.findIndex(card => card.coins < 0 && !card.bonusItem);
  assert.ok(cardIndex >= 0);
  game.phase = 'event';
  game.queue = [{ kind: 'destiny', zone: ROUTE[0].zone, id: 'destiny-rescue', cardId: DESTINY[cardIndex].id }];
  const before = game.players[0].coins;
  recoverInterruptedTurn(game);
  assert.equal(game.players[0].coins, Math.max(0, before + DESTINY[cardIndex].coins));
  assert.equal(game.phase, 'roll');
  assert.ok(restore(JSON.stringify(game)));
});

test('rescue completes every already rolled step and leaves a valid save', () => {
  const game = createPracticeGame();
  roll(game, 6);
  const result = recoverInterruptedTurn(game);
  assert.equal(result.movedSteps, 6);
  assert.equal(game.remaining, 0);
  assert.equal(game.phase, 'roll');
  assert.ok(game.players[0].position > 0);
  assert.ok(restore(JSON.stringify(game)));
});

test('rescue chooses an unvisited branch and never teleports over rolled steps', () => {
  const game = createPracticeGame();
  const junction = ROUTE.findIndex(tile => tile.junction);
  game.players[0].position = junction;
  roll(game, 3);
  const result = recoverInterruptedTurn(game);
  assert.equal(result.movedSteps, 3);
  assert.equal(game.remaining, 0);
  assert.equal(game.pendingJunction, null);
  assert.ok(game.players[0].activeBranch);
  assert.ok(restore(JSON.stringify(game)));
});

test('real-time rescue keeps the same player and opens exactly one new roll', () => {
  const game = createBattleGame({ mode: 'battle-realtime', players: [
    { nickname: '甲', heroId: 'basketball-ace', userId: 'player-a' },
    { nickname: '乙', heroId: 'track-sprinter', userId: 'player-b' },
  ], roomCode: 'TEST1', localIndex: 0 });
  game.phase = 'event';
  game.queue = [{ kind: 'minigame', gameId: 'b08', zone: ROUTE[0].zone, id: 'rescue-event', tileIndex: 0 }];
  const before = { current: game.current, turn: game.turn, coins: game.players[0].coins };
  recoverInterruptedTurn(game);
  assert.equal(game.current, before.current);
  assert.equal(game.turn, before.turn + 1);
  assert.equal(game.phase, 'roll');
  assert.equal(game.players[0].coins, before.coins);
  assert.deepEqual(game.queue, []);
  recoverInterruptedTurn(game);
  assert.equal(game.turn, before.turn + 1);
});
