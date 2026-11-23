/**
 * Property-based tests for overlay.js — Halloweefy mode.
 *
 * Uses fast-check and Node's built-in test runner.
 * Functions are loaded via node:vm to match the project's existing pattern
 * (overlay.js uses plain globals, not ES module exports).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

const source = await readFile(new URL('../src/modes/halloweefy/overlay.js', import.meta.url), 'utf8');

function loadOverlay() {
  const ctx = {};
  new Script(source).runInNewContext(ctx);
  return {
    createBat:   ctx.createBat,
    respawnBat:  ctx.respawnBat,
  };
}

const { createBat, respawnBat } = loadOverlay();

/**
 * Property 10: Bat speed is within the declared range
 * Validates: Requirements 8.7
 *
 * For any newly spawned bat, |vx| must be in the closed interval [40, 120].
 * For bats respawned from each of the 4 edges, |vx| must also be in [40, 120].
 */
test('Property 10: |vx| is in [40, 120] for newly created bats', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 100, max: 2000 }),
      fc.integer({ min: 100, max: 2000 }),
      (width, height) => {
        const bat = createBat(width, height);
        const absVx = Math.abs(bat.vx);
        assert.ok(
          absVx >= 40,
          `createBat(${width}, ${height}): |vx| = ${absVx} is below 40`
        );
        assert.ok(
          absVx <= 120,
          `createBat(${width}, ${height}): |vx| = ${absVx} is above 120`
        );
      }
    ),
    { numRuns: 100 }
  );
});

test('Property 10: |vx| is in [40, 120] for bats respawned from the left edge', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 100, max: 2000 }),
      fc.integer({ min: 100, max: 2000 }),
      (width, height) => {
        // Bat has exited left (x < -20)
        const bat = createBat(width, height);
        bat.x = -21;
        respawnBat(bat, width, height);
        const absVx = Math.abs(bat.vx);
        assert.ok(
          absVx >= 40,
          `respawnBat (left exit, ${width}×${height}): |vx| = ${absVx} is below 40`
        );
        assert.ok(
          absVx <= 120,
          `respawnBat (left exit, ${width}×${height}): |vx| = ${absVx} is above 120`
        );
      }
    ),
    { numRuns: 100 }
  );
});

test('Property 10: |vx| is in [40, 120] for bats respawned from the right edge', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 100, max: 2000 }),
      fc.integer({ min: 100, max: 2000 }),
      (width, height) => {
        // Bat has exited right (x > width + 20)
        const bat = createBat(width, height);
        bat.x = width + 21;
        respawnBat(bat, width, height);
        const absVx = Math.abs(bat.vx);
        assert.ok(
          absVx >= 40,
          `respawnBat (right exit, ${width}×${height}): |vx| = ${absVx} is below 40`
        );
        assert.ok(
          absVx <= 120,
          `respawnBat (right exit, ${width}×${height}): |vx| = ${absVx} is above 120`
        );
      }
    ),
    { numRuns: 100 }
  );
});

test('Property 10: |vx| is in [40, 120] for bats respawned from the top edge', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 100, max: 2000 }),
      fc.integer({ min: 100, max: 2000 }),
      (width, height) => {
        // Bat has exited top (y < -20) — only vy changes, vx stays from createBat
        // We need to verify vx after top-edge respawn still satisfies the range.
        // Top/bottom respawn does not re-randomize vx, so we verify the bat's
        // existing vx (set by createBat) remains in range throughout the lifetime.
        const bat = createBat(width, height);
        bat.y = -21;
        respawnBat(bat, width, height);
        const absVx = Math.abs(bat.vx);
        assert.ok(
          absVx >= 40,
          `respawnBat (top exit, ${width}×${height}): |vx| = ${absVx} is below 40`
        );
        assert.ok(
          absVx <= 120,
          `respawnBat (top exit, ${width}×${height}): |vx| = ${absVx} is above 120`
        );
      }
    ),
    { numRuns: 100 }
  );
});

test('Property 10: |vx| is in [40, 120] for bats respawned from the bottom edge', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 100, max: 2000 }),
      fc.integer({ min: 100, max: 2000 }),
      (width, height) => {
        // Bat has exited bottom (y > height + 20)
        const bat = createBat(width, height);
        bat.y = height + 21;
        respawnBat(bat, width, height);
        const absVx = Math.abs(bat.vx);
        assert.ok(
          absVx >= 40,
          `respawnBat (bottom exit, ${width}×${height}): |vx| = ${absVx} is below 40`
        );
        assert.ok(
          absVx <= 120,
          `respawnBat (bottom exit, ${width}×${height}): |vx| = ${absVx} is above 120`
        );
      }
    ),
    { numRuns: 100 }
  );
});
