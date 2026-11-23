/**
 * Property-based test for overlay.js — Property 8.
 *
 * Property 8: Bat count never exceeds the cap
 *
 * For any number of simulated animation frames and any viewport size, the
 * active bat array maintained by `animateBats` must never contain more than
 * 6 elements.
 *
 * Since `animateBats` uses `requestAnimationFrame` (a browser API), the test
 * loads `overlay.js` via `node:vm` with mocked browser globals and drives the
 * rAF callback manually without any real timer.
 *
 * Validates: Requirements 8.2
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

const source = await readFile(
  new URL('../src/modes/halloweefy/overlay.js', import.meta.url),
  'utf8'
);

/**
 * Load overlay.js into a fresh vm context with mocked browser globals.
 *
 * Returns:
 *   - `animateBats` — the function under test
 *   - `driveFrames(n)` — calls the captured rAF callback n times, advancing
 *     a synthetic clock by 16 ms per tick (≈ 60 fps)
 *   - `cancelledIds` — set of ids passed to cancelAnimationFrame (for sanity)
 */
function loadOverlay() {
  let pendingCallback = null;
  let nextId = 1;
  const cancelledIds = new Set();

  // Synthetic clock starts at an arbitrary positive value.
  let clock = 1000;

  const mockRaf = (cb) => {
    pendingCallback = cb;
    return nextId++;
  };

  const mockCaf = (id) => {
    cancelledIds.add(id);
    pendingCallback = null;
  };

  const mockPerformance = {
    now: () => clock,
  };

  const ctx = {
    Math,
    requestAnimationFrame: mockRaf,
    cancelAnimationFrame: mockCaf,
    performance: mockPerformance,
  };

  new Script(source).runInNewContext(ctx);

  /**
   * Drive the pending rAF callback `n` times, each with a 16 ms advance.
   * Returns the number of callbacks actually fired (may be less than n if the
   * loop was cancelled before all ticks ran).
   */
  function driveFrames(n) {
    let fired = 0;
    for (let i = 0; i < n; i++) {
      if (pendingCallback === null) break;
      clock += 16;
      const cb = pendingCallback;
      pendingCallback = null;   // let the callback re-register if it wants
      cb(clock);
      fired++;
    }
    return fired;
  }

  return { animateBats: ctx.animateBats, driveFrames, cancelledIds };
}

// ── Arbitraries ───────────────────────────────────────────────────────────────

/** Viewport sizes that bracket typical real-world screens. */
const viewportArb = fc.record({
  width:  fc.integer({ min: 100, max: 3840 }),
  height: fc.integer({ min: 100, max: 2160 }),
});

/** How many frames to drive in one property run. */
const frameCountArb = fc.integer({ min: 1, max: 200 });

// ── Property 8 ────────────────────────────────────────────────────────────────

/**
 * Property 8: Bat count never exceeds the cap
 *
 * Strategy: spy on the Canvas 2D context's `clearRect` and `save` calls to
 * count how many bats are drawn per frame (each bat calls ctx.save once).
 * This avoids needing direct access to the private `bats` array.
 *
 * We instrument the ctx to count `save()` calls (one per `drawBat` invocation)
 * between each `clearRect` and verify the count never exceeds 6.
 *
 * Validates: Requirements 8.2
 */
test('Property 8 — bat count never exceeds 6 across any number of frames', () => {
  fc.assert(
    fc.property(viewportArb, frameCountArb, ({ width, height }, frameCount) => {
      const { animateBats, driveFrames } = loadOverlay();

      // Count how many times drawBat is called per frame by tracking ctx.save()
      // calls that are bracketed by clearRect (each frame starts with clearRect).
      let batsDrawnThisFrame = 0;
      let maxBatsPerFrame = 0;

      const mockCtx = {
        clearRect(_x, _y, _w, _h) {
          // Record the count from the previous frame before resetting.
          if (batsDrawnThisFrame > maxBatsPerFrame) {
            maxBatsPerFrame = batsDrawnThisFrame;
          }
          batsDrawnThisFrame = 0;
        },
        save() {
          batsDrawnThisFrame++;
        },
        restore() {},
        translate() {},
        scale() {},
        fillStyle: '',
        beginPath() {},
        moveTo() {},
        bezierCurveTo() {},
        fill() {},
        roundRect() {},
      };

      const controller = new AbortController();

      // Start the animation loop (normal motion, not reduced).
      animateBats(mockCtx, width, height, controller.signal, false);

      // Drive the requested number of frames.
      driveFrames(frameCount);

      // Count the last (incomplete) frame too.
      if (batsDrawnThisFrame > maxBatsPerFrame) {
        maxBatsPerFrame = batsDrawnThisFrame;
      }

      // Abort to clean up the rAF loop.
      controller.abort();

      assert.ok(
        maxBatsPerFrame <= 6,
        `Expected at most 6 bats per frame; found ${maxBatsPerFrame} (viewport ${width}×${height}, ${frameCount} frames)`
      );
    }),
    { numRuns: 100 }
  );
});

/**
 * Additional check: the loop initialises exactly 6 bats and not fewer.
 *
 * We drive at least 1 full frame and check that exactly 6 bats are drawn.
 * This confirms the cap is 6, not some smaller number.
 */
test('Property 8 — normal motion always draws exactly 6 bats per frame (not fewer)', () => {
  fc.assert(
    fc.property(viewportArb, ({ width, height }) => {
      const { animateBats, driveFrames } = loadOverlay();

      let batsDrawnThisFrame = 0;
      let countAfterFirstClear = -1;

      const mockCtx = {
        clearRect() {
          // The first clearRect signals the start of the first full frame.
          // After it fires we start counting fresh.
          if (countAfterFirstClear === -1) {
            countAfterFirstClear = 0;
          }
          batsDrawnThisFrame = 0;
        },
        save() {
          batsDrawnThisFrame++;
          if (countAfterFirstClear >= 0) {
            countAfterFirstClear = batsDrawnThisFrame;
          }
        },
        restore() {},
        translate() {},
        scale() {},
        fillStyle: '',
        beginPath() {},
        moveTo() {},
        bezierCurveTo() {},
        fill() {},
        roundRect() {},
      };

      const controller = new AbortController();
      animateBats(mockCtx, width, height, controller.signal, false);

      // Drive 2 frames so we capture at least one complete frame.
      driveFrames(2);
      controller.abort();

      // countAfterFirstClear is the number of saves that happened after the
      // first clearRect, which equals the number of bats drawn in that frame.
      assert.strictEqual(
        countAfterFirstClear,
        6,
        `Expected exactly 6 bats drawn in first frame (viewport ${width}×${height}), got ${countAfterFirstClear}`
      );
    }),
    { numRuns: 100 }
  );
});
