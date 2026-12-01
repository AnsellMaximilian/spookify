import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import vm from 'node:vm';

// Loads cobwebs.js and creature.js in one scope, as the build does.
const read = (name) => readFileSync(new URL(`../src/generic/${name}`, import.meta.url), 'utf8');
const names = ['creatureGaze', 'updateCreatureGaze', 'paintCreature', 'creatureTeethPath', 'CREATURE_EYES', 'CREATURE_EYE_POP', 'CREATURE_GAZE_X', 'CREATURE_GAZE_Y'];
const g = vm.runInNewContext(`${read('cobwebs.js')}\n${read('creature.js')}\n;({ ${names.join(', ')} });`, {}, { filename: 'generic-package.js' });

class Node {
  constructor() { this.attributes = {}; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; }
}
function fakeParts() {
  const stops = (count) => Array.from({ length: count }, () => new Node());
  return {
    bodyStops: stops(3), irisStops: stops(3), haloStops: stops(2),
    mouthInterior: new Node(), lowerTeeth: new Node(), mouthGlow: new Node(),
    eyes: g.CREATURE_EYES.map((spec) => ({ ...spec, group: new Node(), halo: new Node(), bloom: new Node(), pupil: new Node() })),
  };
}
const offset = (node) => node.getAttribute('transform').match(/-?\d+(\.\d+)?/g).map(Number);
const element = (left, top, size) => ({ getBoundingClientRect: () => ({ left, top, width: size, height: size }) });

describe('creatureGaze', () => {
  test('points at the cursor, in drawing coordinates, for every Creature turn', () => {
    const right = g.creatureGaze(200, 0, 0);
    assert.ok(right.x > 0.99 && Math.abs(right.y) < 1e-9);
    const down = g.creatureGaze(0, 200, 0);
    assert.ok(down.y > 0.99 && Math.abs(down.x) < 1e-9);
    // A Creature turned 180 degrees sees screen-right as drawing-left.
    const turned = g.creatureGaze(200, 0, 180);
    assert.ok(turned.x < -0.99);
    // Turned 90 degrees: screen-down is drawing-left.
    const quarter = g.creatureGaze(0, 200, 90);
    assert.ok(quarter.x > 0.99 || quarter.x < -0.99);
  });
  test('a cursor on the eye or beyond the near distance gives a bounded, calm look', () => {
    assert.deepEqual({ ...g.creatureGaze(0, 0, 0) }, { x: 0, y: 0 });
    const near = g.creatureGaze(10, 0, 0);
    assert.ok(near.x > 0 && near.x < 0.2);
    for (const dx of [-5000, 5000]) for (const dy of [-5000, 5000]) {
      const gaze = g.creatureGaze(dx, dy, 0);
      assert.ok(Math.hypot(gaze.x, gaze.y) <= 1 + 1e-9);
    }
  });
});

describe('updateCreatureGaze', () => {
  test('moves pupils toward the cursor and keeps them inside the eye', () => {
    const parts = fakeParts();
    const box = element(0, 600, 200); // a bottom Creature
    g.updateCreatureGaze(parts, box, 'bottom', 0, 0);
    for (const entry of parts.eyes) {
      const [x, y] = offset(entry.pupil);
      assert.ok(x <= g.CREATURE_GAZE_X + 0.01 && x >= -g.CREATURE_GAZE_X - 0.01);
      assert.ok(y <= g.CREATURE_GAZE_Y + 0.01 && y >= -g.CREATURE_GAZE_Y - 0.01);
      assert.ok(y < 0, 'looks up toward a cursor above');
    }
    g.updateCreatureGaze(parts, box, 'bottom', 5000, 700);
    assert.ok(offset(parts.eyes[0].pupil)[0] > 1, 'looks right toward a cursor on the right');
    g.updateCreatureGaze(parts, box, 'bottom', -5000, 700);
    assert.ok(offset(parts.eyes[0].pupil)[0] < -1, 'looks left toward a cursor on the left');
  });
  test('a Creature on the top edge mirrors the look so it still tracks the cursor', () => {
    const parts = fakeParts();
    g.updateCreatureGaze(parts, element(0, 0, 200), 'top', 5000, 100);
    assert.ok(offset(parts.eyes[0].pupil)[0] < -1, 'screen right is drawing left once turned 180 degrees');
  });
  test('does nothing without a measurable box', () => {
    const parts = fakeParts();
    g.updateCreatureGaze(parts, {}, 'bottom', 10, 10);
    g.updateCreatureGaze(parts, element(0, 0, 0), 'bottom', 10, 10);
    assert.equal(parts.eyes[0].pupil.getAttribute('transform'), null);
  });
});

describe('eye pop and jaw', () => {
  test('eyes grow with ignore progress and the halo and bloom strengthen', () => {
    const calm = fakeParts();
    const late = fakeParts();
    g.paintCreature(calm, 0);
    g.paintCreature(late, 1);
    const scale = (parts) => Number(parts.eyes[0].group.getAttribute('transform').match(/scale\(([\d.]+)\)/)[1]);
    assert.equal(scale(calm), 1);
    assert.ok(Math.abs(scale(late) - (1 + g.CREATURE_EYE_POP)) < 0.001);
    assert.ok(Number(late.eyes[0].bloom.getAttribute('opacity')) > Number(calm.eyes[0].bloom.getAttribute('opacity')));
    assert.ok(Number(late.eyes[0].halo.getAttribute('opacity')) > Number(calm.eyes[0].halo.getAttribute('opacity')));
    assert.notEqual(calm.mouthInterior.getAttribute('d'), late.mouthInterior.getAttribute('d'), 'the jaw opens');
  });
});
