import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_MAP, MAX_BAG_SIZE, OVERFLOW_COINS, getItemPrice } from '../src/items.js';
import { ROUTE, ROOMS, DECORATIONS } from '../src/data.js';
import { CHANCE, DESTINY } from '../src/content.js';
import {
  createGame,
  roll,
  advance,
  answerRoom,
  buyRoom,
  resolveEvent,
  endTurn,
  drawCard,
  grantItem,
  buyItem,
  useItem,
  restore,
} from '../src/engine.js';

function landOnRoom(g, roomId) {
  const index = ROUTE.findIndex(t => t.roomId === roomId);
  g.players[g.current].position = index - 1;
  roll(g, 1);
  while (g.phase === 'moving') advance(g);
  return index;
}

test('item catalog metadata and co-op district discount behave consistently', () => {
  assert.equal(ITEMS.length, 6);
  for (const item of ITEMS) {
    assert.ok(item.id && item.name && item.icon && item.price > 0);
    assert.equal(getItemPrice(item.id, 'admin'), item.price);
    assert.equal(getItemPrice(item.id, 'health'), Math.max(5, item.price - 5));
  }
  assert.throws(() => getItemPrice('unknown', 'admin'));
});

test('bag cap is enforced and overflow grants coins instead of dropping rewards', () => {
  const g = createGame(2);
  grantItem(g, 0, 'umbrella');
  grantItem(g, 0, 'chicken-soup');
  const third = grantItem(g, 0, 'magnifier');
  assert.equal(third.granted, 'magnifier');
  assert.equal(g.players[0].items.length, MAX_BAG_SIZE);

  const coinsBefore = g.players[0].coins;
  const overflow = grantItem(g, 0, 'toolkit');
  assert.equal(overflow.granted, null);
  assert.equal(overflow.overflowCoins, OVERFLOW_COINS);
  assert.equal(g.players[0].items.length, MAX_BAG_SIZE);
  assert.equal(g.players[0].coins, coinsBefore + OVERFLOW_COINS);
});

test('remote-dice moves step-by-step along the fixed route and visits checkpoints without skipping', () => {
  const g = createGame(2);
  const cpIndex = ROUTE.findIndex(t => t.checkpoint);
  g.players[0].position = cpIndex - 2;
  grantItem(g, 0, 'remote-dice');

  const res = useItem(g, 0, { step: 4 });
  assert.equal(res.effect, 'roll');
  assert.equal(g.phase, 'moving');
  assert.deepEqual(g.diceValues, [4]);
  assert.equal(g.players[0].items.length, 0);

  while (g.phase === 'moving') advance(g);
  assert.equal(g.players[0].position, cpIndex + 2);
  assert.ok(g.players[0].visited.includes(ROUTE[cpIndex].checkpoint));
  assert.equal(g.players[0].items.length, 1);

  const gInvalid = createGame(2);
  grantItem(gInvalid, 0, 'remote-dice');
  assert.throws(() => useItem(gInvalid, 0, { step: 7 }));
  assert.throws(() => useItem(gInvalid, 0, { step: 0 }));
  assert.equal(gInvalid.players[0].items.length, 1);
});

test('umbrella shield blocks negative destiny card and opponent classroom fee once with +15 bonus', () => {
  const g = createGame(2);
  grantItem(g, 0, 'umbrella');
  useItem(g, 0);
  assert.equal(g.players[0].effects.shield, true);
  assert.equal(g.players[0].items.length, 0);

  const penaltyCard = DESTINY.find(c => c.coins < 0);
  const before = g.players[0].coins;
  const cardRes = drawCard(g, penaltyCard);
  assert.equal(cardRes.shielded, true);
  assert.equal(cardRes.coinsDelta, 15);
  assert.equal(g.players[0].coins, before + 15);
  assert.equal(g.players[0].effects.shield, false);

  const roomId = ROOMS[0].id;
  landOnRoom(g, roomId);
  answerRoom(g, true);
  buyRoom(g, roomId);
  endTurn(g);

  grantItem(g, 1, 'umbrella');
  useItem(g, 0);
  const p1CoinsBefore = g.players[1].coins;
  const p0CoinsBefore = g.players[0].coins;
  landOnRoom(g, roomId);
  assert.equal(g.phase, 'end');
  assert.equal(g.players[1].effects.shield, false);
  assert.equal(g.players[1].coins, p1CoinsBefore + 20 + 15);
  assert.equal(g.players[0].coins, p0CoinsBefore);
});

test('chicken-soup doubles first-time question coins without affecting repeat completions', () => {
  const g = createGame(2);
  grantItem(g, 0, 'chicken-soup');
  landOnRoom(g, ROOMS[1].id);
  useItem(g, g.players[0].items.indexOf('chicken-soup'));
  assert.equal(g.players[0].effects.doubleReward, true);

  const coinsBefore = g.players[0].coins;
  answerRoom(g, true);
  assert.equal(g.players[0].coins, coinsBefore + 60);
  assert.equal(g.players[0].effects.doubleReward, false);

  const questTile = ROUTE.find(t => t.type === 'quest');
  g.players[0].position = questTile.index - 1;
  g.phase = 'roll';
  g.players[0].items = [];
  grantItem(g, 0, 'chicken-soup');
  useItem(g, 0);
  roll(g, 1);
  while (g.phase === 'moving') advance(g);
  assert.equal(g.phase, 'event');
  const qCoins = g.players[0].coins;
  resolveEvent(g);
  assert.equal(g.players[0].coins, qCoins + 60);
});

test('toolkit upgrades own classroom for free up to level 3 and rejects invalid phases', () => {
  const g = createGame(2);
  grantItem(g, 0, 'toolkit');
  assert.throws(() => useItem(g, 0, { roomId: ROOMS[0].id, style: DECORATIONS[0].id }));
  assert.equal(g.players[0].items.length, 1);

  landOnRoom(g, ROOMS[0].id);
  answerRoom(g, true);
  buyRoom(g, ROOMS[0].id);
  const coinsBefore = g.players[0].coins;
  const res = useItem(g, 0, { roomId: ROOMS[0].id, style: 'studio' });
  assert.equal(res.effect, 'decorate');
  assert.equal(res.level, 1);
  assert.equal(g.properties[ROOMS[0].id].style, 'studio');
  assert.equal(g.properties[ROOMS[0].id].level, 1);
  assert.equal(g.players[0].coins, coinsBefore);
});

test('megaphone rewards both players and grants underdog bonus when cheering a behind partner', () => {
  const g = createGame(2);
  g.players[0].position = 20;
  g.players[0].coins = 700;
  g.players[1].position = 5;
  g.players[1].coins = 600;
  grantItem(g, 0, 'megaphone');

  const res = useItem(g, 0, { targetId: 1 });
  assert.equal(res.underdog, true);
  assert.equal(res.selfCoins, 35);
  assert.equal(res.targetCoins, 35);
  assert.equal(g.players[0].coins, 735);
  assert.equal(g.players[1].coins, 635);

  // Non-underdog cheer grants base +25/+35 without runaway net exploit against shop cost (40)
  g.current = 1;
  grantItem(g, 1, 'megaphone');
  const res2 = useItem(g, 0, { targetId: 0 });
  assert.equal(res2.underdog, false);
  assert.equal(res2.selfCoins, 25);
  assert.equal(res2.targetCoins, 35);
});

test('magnifier can only be used in room/event phase and chance bonusItem cards grant items', () => {
  const g = createGame(2);
  grantItem(g, 0, 'magnifier');
  assert.throws(() => useItem(g, 0));
  landOnRoom(g, ROOMS[1].id);
  const res = useItem(g, g.players[0].items.indexOf('magnifier'));
  assert.equal(res.effect, 'hint');
  assert.equal(g.players[0].items.length, 0);

  const bonusCard = CHANCE.find(c => c.bonusItem);
  assert.ok(bonusCard);
  const cardRes = drawCard(g, bonusCard);
  assert.ok(ITEM_MAP[cardRes.grantedItem]);
  assert.equal(g.players[0].items.length, 1);
});

test('co-op shop limits one purchase per turn, enforces bag cap, and applies health-zone discount', () => {
  const g = createGame(2);
  const healthTile = ROUTE.find(t => t.zone === 'health');
  g.players[0].position = healthTile.index;

  const res = buyItem(g, 'umbrella');
  assert.equal(res.price, 15);
  assert.equal(g.players[0].coins, 585);
  assert.deepEqual(g.players[0].items, ['umbrella']);
  assert.throws(() => buyItem(g, 'chicken-soup'));

  g.phase = 'end';
  endTurn(g);
  g.phase = 'end';
  endTurn(g);
  assert.equal(g.current, 0);
  assert.throws(() => buyItem(g, 'unknown'));
  const second = buyItem(g, 'chicken-soup');
  assert.equal(second.price, 20);
});

test('restore validates item fields and upgrades legacy v4 saves without item properties', () => {
  const g = createGame(2);
  grantItem(g, 0, 'umbrella');
  useItem(g, 0);
  grantItem(g, 0, 'magnifier');
  const restored = restore(JSON.stringify(g));
  assert.deepEqual(restored, g);

  const legacyV4 = createGame(2);
  for (const p of legacyV4.players) {
    delete p.items;
    delete p.effects;
    delete p.shopBoughtTurn;
  }
  const migrated = restore(JSON.stringify(legacyV4));
  assert.ok(migrated);
  assert.deepEqual(migrated.players[0].items, []);
  assert.deepEqual(migrated.players[0].effects, { shield: false, doubleReward: false });
  assert.equal(migrated.players[0].shopBoughtTurn, 0);

  const badItem = createGame(2);
  badItem.players[0].items = ['not-an-item'];
  assert.equal(restore(JSON.stringify(badItem)), null);

  const badOverflow = createGame(2);
  badOverflow.players[0].items = ['umbrella', 'umbrella', 'umbrella', 'umbrella'];
  assert.equal(restore(JSON.stringify(badOverflow)), null);

  const badEffects = createGame(2);
  badEffects.players[0].effects = { shield: 'yes', doubleReward: false };
  assert.equal(restore(JSON.stringify(badEffects)), null);
});

test('megaphone pricing and summary stay consistent between standard price and co-op district', () => {
  assert.equal(ITEM_MAP.megaphone.price, 40);
  assert.equal(getItemPrice('megaphone', 'admin'), 40);
  assert.equal(getItemPrice('megaphone', 'health'), 35);
  assert.ok(ITEM_MAP.megaphone.summary.includes('40'));
  assert.ok(ITEM_MAP.megaphone.summary.includes('35'));
  assert.ok(!ITEM_MAP.megaphone.summary.includes('不虧本'));
});
