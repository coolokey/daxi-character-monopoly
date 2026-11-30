import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, roll, advance, chooseBranch, getAvailableBranches, answerRoom, resolveEvent, endTurn, restore } from '../src/engine.js';
import { ROUTE, JUNCTIONS, JUNCTION_MAP, ROOMS, ZONES } from '../src/data.js';

function stepLoop(g, pickBranchFn) {
  let guard = 0;
  while (g.phase !== 'finished' && guard++ < 1500) {
    if (g.phase === 'roll') roll(g, 6);
    while (g.phase === 'moving') advance(g);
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

test('both branch orderings (first->second and second->first) auto-route onto the unvisited branch then exit', () => {
  for (const preferFirst of [0, 1]) {
    const g = createGame(2);
    const branchLog = [];
    stepLoop(g, (state, avail) => {
      const pick = avail[preferFirst % avail.length].id;
      if (state.current === 0) branchLog.push(`${state.pendingJunction}:${pick}`);
      return pick;
    });
    assert.equal(g.phase, 'finished');
    for (const p of g.players) {
      assert.equal(p.position, ROUTE.length - 1);
      assert.equal(p.visited.length, ZONES.length);
      assert.equal(p.trackComplete, true);
      for (const j of JUNCTIONS) {
        assert.deepEqual(new Set(p.completedBranches[j.id]), new Set(j.branches.map(b => b.id)));
      }
    }
    assert.equal(branchLog.length, 2, 'Player 0 should choose at both intersections exactly once');
    assert.ok(g.players[0].completed.length >= 10);
  }
});
