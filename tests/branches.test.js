import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, roll, advance, chooseBranch, getAvailableBranches, answerRoom, resolveEvent, endTurn, restore } from '../src/engine.js';
import { ROUTE, ROUTE_EDGES, JUNCTIONS, JUNCTION_MAP, ROOMS, ZONES } from '../src/data.js';

function stepLoop(g, pickBranchFn, onWrap) {
  let guard = 0;
  while (g.players.some(p => p.laps < 1) && guard++ < 2000) {
    if (g.phase === 'roll') roll(g, 6);
    while (g.phase === 'moving') {
      const p = g.players[g.current];
      const prevLap = p.laps;
      const prevBranches = structuredClone(p.completedBranches);
      advance(g);
      if (p.laps > prevLap && onWrap) onWrap(p, prevBranches);
    }
    if (g.phase === 'branch') {
      const avail = getAvailableBranches(g);
      assert.ok(avail.length >= 2);
      chooseBranch(g, pickBranchFn(g, avail));
      continue;
    }
    if (g.phase === 'room') answerRoom(g, true);
    while (g.phase === 'event') resolveEvent(g);
    if (g.phase === 'end') endTurn(g);
  }
  return g;
}

test('campus route closes back to gate with zero dead-end nodes', () => {
  const out = new Array(ROUTE.length).fill(0);
  const inc = new Array(ROUTE.length).fill(0);
  for (const [from, to] of ROUTE_EDGES) {
    out[from]++;
    inc[to]++;
  }
  for (const tile of ROUTE) {
    assert.ok(out[tile.index] > 0, `tile ${tile.index} has out=0`);
    assert.ok(inc[tile.index] > 0, `tile ${tile.index} has inc=0`);
  }
  assert.equal(ROUTE.at(-1).next, 0);
});

test('first arrival at a junction pauses to choose a branch while preserving remaining steps', () => {
  const g = createGame(2);
  const j1 = JUNCTION_MAP['junc-courtyard'];
  g.players[0].position = j1.tileIndex - 1;
  roll(g, 4);
  advance(g); // lands on j1 with 3 steps remaining
  assert.equal(g.players[0].position, j1.tileIndex);
  assert.equal(g.remaining, 3);
  assert.equal(g.phase, 'moving');
  advance(g); // triggers branch prompt before stepping off junction
  assert.equal(g.phase, 'branch');
  assert.equal(g.pendingJunction, 'junc-courtyard');
  assert.equal(g.remaining, 3);
  assert.equal(getAvailableBranches(g).length, 2);

  // Restore validation works mid-branch and rejects corrupted pendingJunction.
  assert.deepEqual(restore(JSON.stringify(g)), g);
  const bad = structuredClone(g);
  bad.pendingJunction = 'junc-sports';
  assert.equal(restore(JSON.stringify(bad)), null);

  chooseBranch(g, 'front-gym');
  assert.equal(g.phase, 'moving');
  advance(g);
  assert.equal(g.players[0].position, j1.branches.find(b => b.id === 'front-gym').entryIndex);
  assert.equal(g.remaining, 2);
});

test('both branch orderings (first->second and second->first) auto-route onto the unvisited branch then loop', () => {
  for (const preferFirst of [0, 1]) {
    const g = createGame(2);
    const branchLog = [];
    const wrappedBranches = new Map();
    stepLoop(
      g,
      (state, avail) => {
        const pick = avail[preferFirst % avail.length].id;
        if (state.current === 0 && state.players[0].laps === 0) branchLog.push(`${state.pendingJunction}:${pick}`);
        return pick;
      },
      (p, prevBranches) => {
        if (!wrappedBranches.has(p.id)) wrappedBranches.set(p.id, prevBranches);
      },
    );
    assert.notEqual(g.phase, 'finished');
    for (const p of g.players) {
      assert.equal(p.laps, 1);
      assert.equal(p.visited.length, ZONES.length);
      assert.equal(p.trackComplete, true);
      assert.ok(p.stars >= 1);
      const beforeWrap = wrappedBranches.get(p.id);
      assert.ok(beforeWrap);
      for (const j of JUNCTIONS) {
        assert.deepEqual(new Set(beforeWrap[j.id]), new Set(j.branches.map(b => b.id)));
      }
    }
    assert.equal(branchLog.length, 2, 'Player 0 should choose at both intersections exactly once per lap');
    assert.ok(g.players[0].completed.length >= 10);
  }
});
