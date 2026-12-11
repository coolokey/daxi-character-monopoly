import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattleGame, createGame, createPracticeGame, endTurn, recoverInterruptedTurn, restore, roll, setDiceCount } from '../src/engine.js';
import { ROUTE } from '../src/data.js';
import { CHANCE, DESTINY } from '../src/content.js';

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

test('rescue settles a positive destiny card accurately and prevents double claiming', () => {
  const game = createGame(2);
  const posCard = DESTINY.find(c => (c.coins || 0) > 0 && !c.to && !c.shield);
  assert.ok(posCard, 'expected a positive coin destiny card');
  game.phase = 'event';
  game.queue = [{ kind: 'destiny', zone: ROUTE[0].zone, id: 'destiny-positive', cardId: posCard.id }];
  const beforeCoins = game.players[0].coins;
  const summary = recoverInterruptedTurn(game);

  assert.equal(summary.settledCards.length, 1);
  assert.equal(summary.settledCards[0].kind, 'destiny');
  assert.equal(summary.settledCards[0].title, posCard.title);
  assert.equal(summary.settledCards[0].coinsDelta, posCard.coins);
  assert.equal(game.players[0].coins, beforeCoins + posCard.coins);
  assert.equal(game.current, 1);
  assert.equal(game.turn, 2);
  assert.equal(game.phase, 'roll');

  // Re-running rescue immediately must not double-grant the card reward
  recoverInterruptedTurn(game);
  assert.equal(game.players[0].coins, beforeCoins + posCard.coins);
});

test('rescue settles a positive chance card accurately and resets dice for next player', () => {
  const game = createGame(2);
  const posChance = CHANCE.find(c => (c.coins || 0) > 0 && !c.to && !c.item && !c.landmarkCard);
  assert.ok(posChance, 'expected a positive coin chance card');
  setDiceCount(game, 2);
  roll(game);
  const coinsAfterRoll = game.players[0].coins;
  game.phase = 'event';
  game.remaining = 0;
  game.queue = [{ kind: 'chance', zone: ROUTE[0].zone, id: 'chance-positive', cardId: posChance.id }];
  const summary = recoverInterruptedTurn(game);

  assert.equal(summary.settledCards.length, 1);
  assert.equal(summary.settledCards[0].kind, 'chance');
  assert.equal(summary.settledCards[0].coinsDelta, posChance.coins);
  assert.equal(game.players[0].coins, coinsAfterRoll + posChance.coins);
  assert.equal(game.current, 1);
  assert.equal(game.phase, 'roll');
  assert.equal(game.diceCount, 1);
  assert.deepEqual(game.diceValues, [1]);
  assert.equal(game.dice, 1);
});

test('endTurn resets dice count and values for the next turn across non-realtime modes', () => {
  const local = createGame(2);
  setDiceCount(local, 2);
  roll(local);
  local.phase = 'end';
  endTurn(local);
  assert.equal(local.current, 1);
  assert.equal(local.phase, 'roll');
  assert.equal(local.diceCount, 1);
  assert.deepEqual(local.diceValues, [1]);
  assert.equal(local.dice, 1);

  const practice = createPracticeGame();
  setDiceCount(practice, 2);
  roll(practice);
  practice.phase = 'end';
  endTurn(practice);
  assert.equal(practice.phase, 'roll');
  assert.equal(practice.diceCount, 1);
  assert.deepEqual(practice.diceValues, [1]);
  assert.equal(practice.dice, 1);

  const turnBattle = createBattleGame({
    mode: 'battle-turn',
    players: [
      { nickname: '甲', heroId: 'basketball-ace', userId: 'u1' },
      { nickname: '乙', heroId: 'track-sprinter', userId: 'u2' },
    ],
    roomCode: 'TURN1',
    localIndex: 0,
  });
  setDiceCount(turnBattle, 2);
  roll(turnBattle);
  turnBattle.phase = 'end';
  endTurn(turnBattle);
  assert.equal(turnBattle.current, 1);
  assert.equal(turnBattle.phase, 'roll');
  assert.equal(turnBattle.diceCount, 1);
  assert.deepEqual(turnBattle.diceValues, [1]);
  assert.equal(turnBattle.dice, 1);
});
