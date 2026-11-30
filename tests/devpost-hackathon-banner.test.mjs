import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, task 8.1: banner pure helpers
// Validates: Requirements 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 15.3

const source = await readFile(new URL('../src/sites/devpost-hackathon/banner.js', import.meta.url), 'utf8');
const { bannerDurationMs, bannerView, bannerStateText, bannerImageSrc, bannerBurningView, bannerPlacement, bannerClipPath, bannerParts } = new Script(
  source + '\n;({ bannerDurationMs, bannerView, bannerStateText, bannerImageSrc, bannerBurningView, bannerPlacement, bannerClipPath, bannerParts });',
).runInNewContext({});

const kinds = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
const images = Object.fromEntries(kinds.map((k) => [k, [k + '1', k + '2', k + '3']]));

test('durations: reduced at most 150 ms, normal within 300 to 800 ms', () => {
  assert.ok(bannerDurationMs(true) <= 150);
  assert.ok(bannerDurationMs(false) >= 300 && bannerDurationMs(false) <= 800);
});

test('view: stage picks its image, banished shows the skeleton at full strength for every kind', () => {
  fc.assert(fc.property(fc.constantFrom(...kinds), fc.integer({ min: 1, max: 3 }), (demonKind, stage) => {
    const live = bannerView({ demonKind, stage, outcome: 'active' });
    assert.equal(bannerImageSrc(images, live), demonKind + stage);
    const banished = bannerView({ demonKind, stage, outcome: 'exorcised' });
    assert.equal(bannerImageSrc(images, banished, 'skeleton-url'), 'skeleton-url');
    assert.equal(bannerImageSrc(images, banished, null), '', 'no skeleton, no image');
    assert.ok(banished.opacity === 1 && banished.banished);
    assert.equal(banished.key, 'skeleton');
    assert.notEqual(bannerStateText({ demonKind, stage, outcome: 'exorcised' }), bannerStateText({ demonKind, stage, outcome: 'active' }));
  }));
  assert.equal(bannerImageSrc(images, bannerView(null)), '');
});

test('burning view: the demon of the Visit on fire, from its own image set, and never the skeleton', () => {
  const burningImages = Object.fromEntries(kinds.map((k) => [k, k + '-fire']));
  fc.assert(fc.property(fc.constantFrom(...kinds), fc.integer({ min: 1, max: 3 }), (demonKind, stage) => {
    const view = bannerBurningView({ demonKind, stage, outcome: 'exorcised' });
    assert.equal(bannerImageSrc(images, view, 'skeleton-url', burningImages), demonKind + '-fire');
    assert.equal(view.burning, true);
    assert.equal(view.banished, false);
    assert.notEqual(view.key, bannerView({ demonKind, stage, outcome: 'exorcised' }).key, 'a different layer from the skeleton');
  }));
  assert.equal(bannerImageSrc(images, bannerBurningView({ demonKind: 'horned-widow', stage: 1 }), null, null), '', 'no burning images, no image');
});
test('placement: never wider than the viewport, fallback sits at the top, bar clips', () => {
  fc.assert(fc.property(
    fc.record({ left: fc.integer({ min: -50, max: 400 }), top: fc.integer({ min: -300, max: 900 }), width: fc.integer({ min: 0, max: 1400 }), height: fc.integer({ min: 0, max: 300 }) }),
    fc.integer({ min: 320, max: 1920 }),
    (rect, vw) => {
      const p = bannerPlacement(rect, { width: vw, height: 800 }, 0);
      assert.ok(p.width <= vw);
      if (rect.width === 0 || rect.height === 0) assert.equal(p.visible, false);
    },
  ));
  const fb = bannerPlacement(null, { width: 375, height: 700 }, 0);
  assert.deepEqual([fb.visible, fb.y, fb.width <= 375], [true, 0, true]);
  const clipped = bannerPlacement({ left: 0, top: 10, width: 300, height: 100 }, { width: 375, height: 700 }, 60);
  assert.equal(clipped.clipTop, 50);
  assert.equal(bannerPlacement({ left: 0, top: -200, width: 300, height: 100 }, { width: 375, height: 700 }, 0).visible, false);
});
test('clip path: none, a top strip, and menu holes cut out with the even-odd rule', () => {
  assert.equal(bannerClipPath(100, 50, 0, []), 'none');
  assert.equal(bannerClipPath(100, 50, 10, []), 'inset(10px 0 0 0)');
  assert.equal(bannerClipPath(100, 50, 0, [{ x: 200, y: 0, width: 10, height: 10 }]), 'none', 'a menu outside the frame cuts nothing');
  const clip = bannerClipPath(100, 50, 0, [{ x: -20, y: 10, width: 60, height: 100 }]);
  assert.match(clip, /^polygon\(evenodd, /);
  assert.ok(clip.includes('0px 10px, 40px 10px, 40px 50px, 0px 10px'.replace('0px 10px, 40px 10px, 40px 50px, 0px 10px', '0px 10px, 40px 10px, 40px 50px, 0px 50px, 0px 10px')), 'hole is clamped to the frame');
});
test('parts: the image keeps its aspect, left-aligned in the opening; the lid takes the rest or is dropped', () => {
  const wide = bannerParts(1008, 252, 16);
  assert.equal(wide.imageWidth, Math.round(220 * 896 / 299));
  assert.equal(wide.lidLeft, 16 + wide.imageWidth);
  assert.equal(wide.lidVisible, true);
  const square = bannerParts(300, 300, 16); // image would be wider than the opening: no lid
  assert.equal(square.imageWidth, 268);
  assert.equal(square.lidVisible, false);
  assert.equal(JSON.stringify(bannerParts(10, 10, 16)), JSON.stringify({ imageWidth: 0, lidLeft: 16, lidVisible: false }));
});
