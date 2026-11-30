import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
// Each Demon_Kind has one fixed cycle of the three seals. The Bestiary draws it and the game judges clicks by it.
const source = await readFile(new URL('../src/sites/devpost-hackathon/cycles.js', import.meta.url), 'utf8');
const { DEMON_CYCLES, cycleForDemon, judgeClick } = new Script(source + '\n;({ DEMON_CYCLES, cycleForDemon, judgeClick });').runInNewContext({});
const plain = (value) => JSON.parse(JSON.stringify(value));
const kinds = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
test('every demon has a cycle that is a permutation of the three seals', () => {
  assert.deepEqual(Object.keys(DEMON_CYCLES).sort(), [...kinds].sort());
  for (const kind of kinds) assert.deepEqual([...DEMON_CYCLES[kind]].sort(), [0, 1, 2]);
});
test('the three cycles differ pairwise in every position, so no two demons start or finish alike', () => {
  for (let a = 0; a < kinds.length; a += 1) {
    for (let b = a + 1; b < kinds.length; b += 1) {
      for (let step = 0; step < 3; step += 1) assert.notEqual(DEMON_CYCLES[kinds[a]][step], DEMON_CYCLES[kinds[b]][step]);
    }
  }
});
test('the cycles are frozen and cycleForDemon returns a copy, or null for an unknown kind', () => {
  assert.ok(Object.isFrozen(DEMON_CYCLES));
  assert.ok(kinds.every((kind) => Object.isFrozen(DEMON_CYCLES[kind])));
  const copy = cycleForDemon('pale-hollow');
  assert.deepEqual(plain(copy), plain(DEMON_CYCLES['pale-hollow']));
  copy[0] = 9;
  assert.notEqual(DEMON_CYCLES['pale-hollow'][0], 9);
  for (const bad of ['', 'nobody', null, undefined, 'toString', '__proto__']) assert.equal(cycleForDemon(bad), null);
});
test('judgeClick accepts exactly the seal the cycle asks for at that step', () => {
  const sequence = [1, 2, 0];
  for (let step = 0; step < 3; step += 1) {
    for (let symbolKind = 0; symbolKind < 3; symbolKind += 1) {
      assert.equal(judgeClick(step, { symbolKind }, sequence), symbolKind === sequence[step]);
    }
  }
  assert.equal(judgeClick(3, { symbolKind: 1 }, sequence), false, 'no step after the last');
  assert.equal(judgeClick(-1, { symbolKind: 1 }, sequence), false);
  assert.equal(judgeClick(0, null, sequence), false);
  assert.equal(judgeClick(0, { symbolKind: 1 }, null), false);
});
