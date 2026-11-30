import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
// A paragraph that was clicked correctly is lit, so nobody clicks it twice.
const source = await readFile(new URL('../src/sites/devpost-hackathon/symbols.js', import.meta.url), 'utf8');
const { buildSymbolCss } = new Script(source + '\n;({ buildSymbolCss });').runInNewContext({});
const A = '#container > p:nth-child(1)';
const B = '#container > p:nth-child(2)';
const C = '#container > p:nth-child(3)';
const css = buildSymbolCss([
  { path: A, symbolKind: 0, confirmed: true, fresh: false },
  { path: B, symbolKind: 1, confirmed: true, fresh: true },
  { path: C, symbolKind: 2, confirmed: false, fresh: false },
]);
test('marked paragraphs get a gold wash and edge, and stop looking clickable', () => {
  assert.match(css, /cursor: default; background-color: rgba\(220, 198, 130, 0\.24\)/);
  assert.match(css, /box-shadow: inset 6px 0 0 #dcc682/);
  const block = css.split('\n').join(' ').match(/([^{}]*)\{ cursor: default;/)[1];
  assert.ok(block.includes(A) && block.includes(B), 'both marked paragraphs');
  assert.equal(block.includes(C), false, 'the unmarked one is not lit');
});
test('the light is background and shadow only, so no box changes size', () => {
  const rule = css.match(/\{ cursor: default;[^}]*\}/)[0];
  assert.doesNotMatch(rule, /(?:^|[\s;{])(?:width|height|margin|padding|border(?:-width)?|display|position|font-size):/);
});
test('only the newest mark animates, and only when motion is allowed', () => {
  const animated = css.match(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/);
  assert.ok(animated, 'the animation sits in a no-preference media query');
  assert.ok(animated[1].includes(B) && !animated[1].includes(A) && !animated[1].includes(C));
  assert.match(css, /@keyframes spookify-seal-confirmed/);
});
test('printing drops the light and the Symbols', () => {
  const print = css.slice(css.indexOf('@media print'));
  assert.match(print, /background: none; box-shadow: none;/);
  assert.match(print, /display: none;/);
});
test('with nothing marked there is no light, no animation and no keyframes', () => {
  const plain = buildSymbolCss([{ path: C, symbolKind: 2, confirmed: false }]);
  assert.doesNotMatch(plain, /cursor: default|spookify-seal-confirmed|220, 198, 130/);
  assert.equal(buildSymbolCss([]), '');
});
test('a paragraph clicked wrongly is crossed out in red, drawn with a red cross on its seal, and stops looking clickable', () => {
  const wrong = buildSymbolCss([
    { path: A, symbolKind: 0, wrong: true, fresh: true },
    { path: B, symbolKind: 1, confirmed: true },
    { path: C, symbolKind: 2 },
  ]);
  const flat = wrong.split('\n').join(' ');
  const spentRule = flat.match(/([^{}]*)\{ cursor: default; background-color: rgba\(200, 16, 26, 0\.2\)[^}]*\}/);
  assert.ok(spentRule, 'a red rule exists');
  assert.ok(spentRule[1].includes(A) && !spentRule[1].includes(B) && !spentRule[1].includes(C));
  assert.match(spentRule[0], /text-decoration: line-through; text-decoration-color: #e0242c; text-decoration-thickness: 2px/);
  assert.match(wrong, /@keyframes spookify-seal-wrong/);
  assert.match(wrong, /animation: spookify-seal-wrong/, 'the newest wrong paragraph flashes when motion is allowed');
  // Three different seal images: plain, confirmed (check) and wrong (cross) are different data URLs.
  const urls = wrong.match(/url\("data:image\/svg\+xml,[^"]+"\)/g);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(decodeURIComponent(urls[0]).includes('#e0242c'), 'the wrong seal carries the red cross');
});
test('the red cross-out is also removed for print', () => {
  const wrong = buildSymbolCss([{ path: A, symbolKind: 0, wrong: true }]);
  assert.match(wrong.slice(wrong.indexOf('@media print')), /background: none; box-shadow: none;/);
});
