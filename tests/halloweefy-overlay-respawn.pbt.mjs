/**
 * Property-based test for overlay.js — Property 9.
 *
 * Property 9: Bat respawn lands on the opposite edge
 *
 * For any viewport size (width, height) and any bat position outside the
 * viewport, `respawnBat(bat, width, height)` must place the bat on the
 * opposite edge with velocity directed toward the viewport interior.
 * Additionally, |vx| must be in [40, 120] after every respawn.
 *
 * Validates: Requirements 8.6
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Load overlay.js via VM — it uses plain globals, not ES module exports.
const source = await readFile(
  new URL('../src/modes/halloweefy/overlay.js', import.meta.url),
  'utf8'
);

function loadOverlay() {
  // Provide a minimal Math.random stub — the actual implementation calls it,
  // but the properties we test don't depend on its precise return value.
  const ctx = { Math };
  new Script(source).runInNewContext(ctx);
  return { respawnBat: ctx.respawnBat };
}

const { respawnBat } = loadOverlay();

// ── Arbitraries ───────────────────────────────────────────────────────────────

const viewportArb = fc.record({
  width:  fc.integer({ min: 100, max: 2000 }),
  height: fc.integer({ min: 100, max: 2000 }),
});

/** A minimal bat object with only the fields respawnBat reads/writes. */
function batWith(overrides) {
  return { x: 0, y: 0, vx: 60, vy: 30, phase: 0, size: 1, ...overrides };
}

/**
 * Build an arbitrary bat that has exited on the LEFT edge (x < -20).
 * We use a large negative number to stay well outside the viewport for any
 * width in [100, 2000].
 */
const exitedLeftArb = fc.record({
  viewport: viewportArb,
  bat: fc.integer({ min: -3000, max: -21 }).map(x => batWith({ x })),
});

/**
 * Bat that exited on the RIGHT edge (x > width + 20).
 * We sample x as width + 21 + extra to guarantee x > width + 20 for any width.
 */
const exitedRightArb = fc.record({
  viewport: viewportArb,
  extraX:   fc.integer({ min: 1, max: 2000 }),
}).map(({ viewport, extraX }) => ({
  viewport,
  bat: batWith({ x: viewport.width + 20 + extraX }),
}));

/**
 * Bat that exited on the TOP edge (y < -20).
 */
const exitedTopArb = fc.record({
  viewport: viewportArb,
  bat: fc.integer({ min: -3000, max: -21 }).map(y => batWith({ y })),
});

/**
 * Bat that exited on the BOTTOM edge (y > height + 20).
 */
const exitedBottomArb = fc.record({
  viewport: viewportArb,
  extraY:   fc.integer({ min: 1, max: 2000 }),
}).map(({ viewport, extraY }) => ({
  viewport,
  bat: batWith({ y: viewport.height + 20 + extraY }),
}));

// ── Property 9 — four exit edges ─────────────────────────────────────────────
// Validates: Requirements 8.6

test('Property 9 — bat exits LEFT: respawns at x = width + 20 with vx < 0 and |vx| in [40, 120]', () => {
  fc.assert(
    fc.property(exitedLeftArb, ({ viewport, bat }) => {
      const { width, height } = viewport;
      const result = respawnBat(bat, width, height);

      assert.strictEqual(
        result.x,
        width + 20,
        `Expected x = ${width + 20} after left exit, got ${result.x}`
      );
      assert.ok(
        result.vx < 0,
        `Expected vx < 0 after left exit (toward interior), got vx = ${result.vx}`
      );
      const absVx = Math.abs(result.vx);
      assert.ok(
        absVx >= 40 && absVx <= 120,
        `Expected |vx| in [40, 120] after left exit, got |vx| = ${absVx}`
      );
    }),
    { numRuns: 100 }
  );
});

test('Property 9 — bat exits RIGHT: respawns at x = -20 with vx > 0 and |vx| in [40, 120]', () => {
  fc.assert(
    fc.property(exitedRightArb, ({ viewport, bat }) => {
      const { width, height } = viewport;
      const result = respawnBat(bat, width, height);

      assert.strictEqual(
        result.x,
        -20,
        `Expected x = -20 after right exit, got ${result.x}`
      );
      assert.ok(
        result.vx > 0,
        `Expected vx > 0 after right exit (toward interior), got vx = ${result.vx}`
      );
      const absVx = Math.abs(result.vx);
      assert.ok(
        absVx >= 40 && absVx <= 120,
        `Expected |vx| in [40, 120] after right exit, got |vx| = ${absVx}`
      );
    }),
    { numRuns: 100 }
  );
});

test('Property 9 — bat exits TOP: respawns at y = height + 20 with vy < 0 and |vx| in [40, 120]', () => {
  fc.assert(
    fc.property(exitedTopArb, ({ viewport, bat }) => {
      const { width, height } = viewport;
      const result = respawnBat(bat, width, height);

      assert.strictEqual(
        result.y,
        height + 20,
        `Expected y = ${height + 20} after top exit, got ${result.y}`
      );
      assert.ok(
        result.vy < 0,
        `Expected vy < 0 after top exit (toward interior), got vy = ${result.vy}`
      );
      // Top/bottom exits re-randomize vx too — verify |vx| is still in range.
      const absVx = Math.abs(result.vx);
      assert.ok(
        absVx >= 40 && absVx <= 120,
        `Expected |vx| in [40, 120] after top exit, got |vx| = ${absVx}`
      );
    }),
    { numRuns: 100 }
  );
});

test('Property 9 — bat exits BOTTOM: respawns at y = -20 with vy > 0 and |vx| in [40, 120]', () => {
  fc.assert(
    fc.property(exitedBottomArb, ({ viewport, bat }) => {
      const { width, height } = viewport;
      const result = respawnBat(bat, width, height);

      assert.strictEqual(
        result.y,
        -20,
        `Expected y = -20 after bottom exit, got ${result.y}`
      );
      assert.ok(
        result.vy > 0,
        `Expected vy > 0 after bottom exit (toward interior), got vy = ${result.vy}`
      );
      // Top/bottom exits re-randomize vx too — verify |vx| is still in range.
      const absVx = Math.abs(result.vx);
      assert.ok(
        absVx >= 40 && absVx <= 120,
        `Expected |vx| in [40, 120] after bottom exit, got |vx| = ${absVx}`
      );
    }),
    { numRuns: 100 }
  );
});
