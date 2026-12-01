import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import vm from 'node:vm';
import fc from 'fast-check';

// ---------------------------------------------------------------------------
// Shared loader. Concatenates cobwebs.js and creature.js in one vm scope, as the
// build does, then returns the pure functions and constants. Other property
// blocks below use `creature.<name>`; add names to PURE_NAMES if one is missing.
// ---------------------------------------------------------------------------
const PURE_NAMES = [
  'SPAWN_MIN_MS', 'SPAWN_MAX_MS', 'IGNORE_LIMIT_MS', 'TAP_GOAL', 'TAP_GAP_MS', 'REDUCED_TAP_GAP_MS',
  'pickCreatureSide', 'pickSpawnInterval', 'escalation', 'tapState', 'clearProgress',
  'creatureEyeLuminance', 'creatureEyeRate', 'creatureContrast',
];

function loadCreature() {
  const read = (name) => readFileSync(new URL(`../src/generic/${name}`, import.meta.url), 'utf8');
  const exportList = PURE_NAMES.map((name) => `typeof ${name} === 'undefined' ? undefined : ${name}`);
  const source = `${read('cobwebs.js')}\n${read('creature.js')}\n;[${exportList.join(', ')}];`;
  const values = vm.runInNewContext(source, {}, { filename: 'generic-package.js' });
  return Object.fromEntries(PURE_NAMES.map((name, index) => [name, values[index]]));
}

const creature = loadCreature();
const NUM_RUNS = 200;
const SIDES = ['bottom', 'left', 'top', 'right'];

// ---------------------------------------------------------------------------
// Property 1: Creature side is always one of the four sides, and all four are reachable
// **Validates: Requirements 4.4, 14.5**
// ---------------------------------------------------------------------------
describe('Property 1: creature side', () => {
  test('any random value in [0, 1) yields one of the four sides', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noDefaultInfinity: true, noNaN: true }).filter((value) => value < 1), (value) => {
        assert.ok(SIDES.includes(creature.pickCreatureSide(() => value)));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  test('a fixed sample of 500 draws contains all four sides', () => {
    const seen = new Set();
    for (let index = 0; index < 500; index += 1) {
      seen.add(creature.pickCreatureSide(() => index / 500));
    }
    assert.deepEqual([...seen].sort(), [...SIDES].sort());
  });
});

// ---------------------------------------------------------------------------
// Property 2: Spawn interval stays within [8000, 20000] ms
// **Validates: Requirements 4.2, 4.3, 14.6**
// ---------------------------------------------------------------------------
describe('Property 2: spawn interval bounds', () => {
  test('any random value in [0, 1) yields an interval within [8000, 20000]', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noDefaultInfinity: true, noNaN: true }).filter((value) => value < 1), (value) => {
        const interval = creature.pickSpawnInterval(() => value);
        assert.ok(Number.isFinite(interval));
        assert.ok(interval >= 8000 && interval <= 20000, `interval ${interval}`);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  test('constants are 8000 and 20000 and the extremes map inside them', () => {
    assert.equal(creature.SPAWN_MIN_MS, 8000);
    assert.equal(creature.SPAWN_MAX_MS, 20000);
    assert.ok(creature.pickSpawnInterval(() => 0) >= 8000);
    assert.ok(creature.pickSpawnInterval(() => 0.999999999) <= 20000);
  });
});

// ---------------------------------------------------------------------------
// Property 3: Escalation is monotonic and keeps eye/body contrast at least 3:1
// **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6, 14.4**
// ---------------------------------------------------------------------------
describe('Property 3: escalation monotonic and contrast', () => {
  const unit = fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true });

  test('eyeIntensity is non-decreasing and bodyLuminance non-increasing in progress', () => {
    fc.assert(
      fc.property(unit, unit, (x, y) => {
        const a = Math.min(x, y);
        const b = Math.max(x, y);
        const low = creature.escalation(a);
        const high = creature.escalation(b);
        assert.ok(high.eyeIntensity >= low.eyeIntensity);
        assert.ok(high.bodyLuminance <= low.bodyLuminance);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  test('eye/body contrast is at least 3:1 for all progress', () => {
    fc.assert(
      fc.property(unit, (progress) => {
        const level = creature.escalation(progress);
        const eye = creature.creatureEyeLuminance(level.eyeIntensity);
        assert.ok(creature.creatureContrast(eye, level.bodyLuminance) >= 3);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 5: Clear progress is monotonic and bounded in [0, 1]
// **Validates: Requirements 8.2, 8.8**
// ---------------------------------------------------------------------------
describe('Property 5: clear progress', () => {
  test('for 0 <= a <= b <= TAP_GOAL, clearProgress(a) <= clearProgress(b)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: creature.TAP_GOAL }),
        fc.integer({ min: 0, max: creature.TAP_GOAL }),
        (x, y) => {
          const a = Math.min(x, y);
          const b = Math.max(x, y);
          assert.ok(creature.clearProgress(a) <= creature.clearProgress(b));
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  test('every result is a finite number in [0, 1]', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: creature.TAP_GOAL }), (count) => {
        const progress = creature.clearProgress(count);
        assert.ok(Number.isFinite(progress) && progress >= 0 && progress <= 1, `progress ${progress}`);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 4: tapState clears iff a run of tapGoal taps with every gap <= tapGap exists
// **Validates: Requirements 8.1, 8.3, 8.4, 8.5, 14.3**
// ---------------------------------------------------------------------------
describe('Property 4: tap run detection', () => {
  // Independent reference: try every window of `goal` consecutive taps.
  function referenceCleared(timestamps, gap, goal) {
    for (let start = 0; start + goal <= timestamps.length; start += 1) {
      let ok = true;
      for (let k = start + 1; k < start + goal; k += 1) {
        if (timestamps[k] - timestamps[k - 1] > gap) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
    return false;
  }

  // Non-decreasing timestamps built from numerically sorted values.
  const timestamps = (maxLength, maxTime) =>
    fc.array(fc.integer({ min: 0, max: maxTime }), { maxLength }).map((list) => list.sort((a, b) => a - b));

  // Bursts of small gaps with occasional large ones, so long runs actually occur.
  const burstyTimestamps = (gapMax) =>
    fc
      .array(fc.integer({ min: 0, max: gapMax * 2 }), { maxLength: 40 })
      .map((gaps) => {
        let time = 0;
        return gaps.map((gapSize) => (time += gapSize));
      });

  const gaps = [creature.TAP_GAP_MS, creature.REDUCED_TAP_GAP_MS];

  test('constants are 12, 600 and 1500', () => {
    assert.equal(creature.TAP_GOAL, 12);
    assert.equal(creature.TAP_GAP_MS, 600);
    assert.equal(creature.REDUCED_TAP_GAP_MS, 1500);
  });

  test('cleared matches the reference scan for arbitrary gap and goal', () => {
    fc.assert(
      fc.property(timestamps(30, 5000), fc.integer({ min: 0, max: 1500 }), fc.integer({ min: 1, max: 12 }), (ts, gap, goal) => {
        assert.equal(creature.tapState(ts, gap, goal).cleared, referenceCleared(ts, gap, goal));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  test('cleared matches the reference scan for TAP_GAP_MS, REDUCED_TAP_GAP_MS and TAP_GOAL', () => {
    for (const gap of gaps) {
      fc.assert(
        fc.property(burstyTimestamps(gap), (ts) => {
          const state = creature.tapState(ts, gap, creature.TAP_GOAL);
          assert.equal(state.cleared, referenceCleared(ts, gap, creature.TAP_GOAL));
          if (state.cleared) assert.equal(state.count, creature.TAP_GOAL);
          else assert.ok(state.count < creature.TAP_GOAL);
        }),
        { numRuns: NUM_RUNS },
      );
    }
  });

  test('a run of exactly TAP_GOAL taps at the allowed gap clears, one more millisecond does not', () => {
    for (const gap of gaps) {
      const tight = Array.from({ length: creature.TAP_GOAL }, (_, index) => index * gap);
      assert.equal(creature.tapState(tight, gap, creature.TAP_GOAL).cleared, true);
      const loose = tight.map((time, index) => time + index);
      assert.equal(creature.tapState(loose, gap, creature.TAP_GOAL).cleared, false);
    }
  });
});
