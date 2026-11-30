import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 2: Scrambling never changes a text node's content
// Validates: Requirements 5.1, 5.10
//
// The scramble is a script-owned constructed stylesheet (NOTES.md "Scramble hook"). The call that builds and
// removes it in start.js is task 8.3/8.4 and does not exist yet, so that wiring is verified there. What exists
// and is tested here: the sheet text from NOTES.md (it must only set a font, never generated content or
// anything that could alter text) and the real adoptSymbolSheet() adopt/remove path from symbols.js, run
// against a DOM stub that records the page's text and adopted sheets.

const dir = new URL('../src/sites/devpost-hackathon/', import.meta.url);
const notes = (await readFile(new URL('NOTES.md', dir), 'utf8')).replace(/\r\n/g, '\n'); // a Windows checkout has CRLF
const fontSource = await readFile(new URL('scramble-font.js', dir), 'utf8');

const block = notes.slice(notes.indexOf('### Scramble hook')).match(/```css\n([\s\S]*?)```/);
assert.ok(block, 'NOTES.md has a scramble css block');

const probe = {};
new Script(fontSource + '\nthis.SCRAMBLE_FONT = SCRAMBLE_FONT;').runInNewContext(probe);
const scrambleCss = block[1].replace('<SCRAMBLE_FONT>', probe.SCRAMBLE_FONT);

function makePage(text) {
  const paragraph = { localName: 'p', textContent: text };
  const document = { adoptedStyleSheets: [], paragraph };
  class CSSStyleSheet {
    replaceSync(css) { this.css = css; }
  }
  return { document, CSSStyleSheet };
}

async function loadAdopt(context) {
  const source = await readFile(new URL('symbols.js', dir), 'utf8');
  new Script(source + '\nthis.adoptSymbolSheet = adoptSymbolSheet;').runInNewContext(context);
  return context.adoptSymbolSheet;
}

test('scramble sheet text only declares fonts, no content or text-changing declarations', () => {
  const declarations = scrambleCss.replace(/url\("data:[^"]*"\)/g, 'url(DATA)');
  assert.doesNotMatch(declarations, /\bcontent\s*:/);
  assert.doesNotMatch(declarations, /::?(before|after)/);
  assert.doesNotMatch(declarations, /text-transform|@import/);
  assert.match(declarations, /font-family:\s*"Spookify Scramble"/);
});

test('Property 2: adopting and removing the scramble sheet leaves a <p> textContent exactly equal', async () => {
  await fc.assert(fc.asyncProperty(fc.string({ unit: 'binary' }), async (text) => {
    const context = makePage(text);
    const adoptHere = await loadAdopt(context);
    const { paragraph } = context.document;
    assert.equal(paragraph.textContent, text);
    const handle = adoptHere(scrambleCss);
    assert.ok(handle && typeof handle.remove === 'function');
    assert.equal(context.document.adoptedStyleSheets.length, 1);
    assert.equal(context.document.adoptedStyleSheets[0].css, scrambleCss);
    assert.equal(paragraph.textContent, text);
    handle.remove();
    assert.equal(context.document.adoptedStyleSheets.length, 0);
    assert.equal(paragraph.textContent, text);
  }), { numRuns: 100 });
});
