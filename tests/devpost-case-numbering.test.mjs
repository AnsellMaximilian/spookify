import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import fc from 'fast-check';
import { chromium } from '@playwright/test';

// Feature: devpost-site-theme, Property 3: Case numbering is unique and sequential
// Validates: Requirements 7.2, 7.3
//
// Drives the real theme.css in Chromium (dev-only Playwright). Skips when no browser is installed.

const css = await readFile(new URL('../src/sites/devpost/theme.css', import.meta.url), 'utf8');
const REGIONS = ['hackathon-recommendations', 'featured-hackathons', 'nearby-hackathons'];

let browser;
let launchError;
for (const options of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
  try {
    browser = await chromium.launch(options);
    launchError = undefined;
    break;
  } catch (error) {
    launchError ??= error;
  }
}

test('Property 3: case numbering is unique and sequential', { skip: launchError ? `no Chromium available: ${launchError.message.split('\n')[0]}` : false }, async (t) => {
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.setContent('<!doctype html><html><head></head><body class="controller-home"><div id="container"></div></body></html>');
  await page.addStyleTag({ content: css });

  const render = (regionSizes) => page.evaluate((sizes) => {
    const ids = ['hackathon-recommendations', 'featured-hackathons', 'nearby-hackathons'];
    const container = document.getElementById('container');
    container.textContent = '';
    sizes.forEach((count, r) => {
      const section = document.createElement('section');
      section.id = ids[r];
      for (let i = 0; i < count; i += 1) {
        const tile = document.createElement('div');
        tile.className = 'hackathon-tile';
        const anchor = document.createElement('a');
        anchor.className = 'tile-anchor';
        anchor.href = '#';
        tile.append(anchor);
        section.append(tile);
      }
      container.append(section);
    });
    return container.querySelectorAll('.hackathon-tile > a.tile-anchor').length;
  }, regionSizes);

  // getComputedStyle leaves counter() unresolved, so read the rendered text of each ::before box
  // from the layout tree through the DevTools protocol.
  const cdp = await page.context().newCDPSession(page);
  const renderedTags = async () => {
    const { documents, strings } = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [], includeDOMRects: false });
    const doc = documents[0];
    const parents = doc.nodes.parentIndex;
    const pseudo = new Map(doc.nodes.pseudoType.index.map((nodeIndex, i) => [nodeIndex, strings[doc.nodes.pseudoType.value[i]]]));
    const className = (node) => {
      const attrs = doc.nodes.attributes[node] ?? [];
      for (let i = 0; i < attrs.length; i += 2) if (strings[attrs[i]] === 'class') return strings[attrs[i + 1]];
      return '';
    };
    // Chromium splits generated content into one layout run per item ("CASE NO. " and "01"),
    // each owned by the ::before node. Join the runs per ::before of a.tile-anchor.
    const tags = new Map();
    doc.layout.nodeIndex.forEach((nodeIndex, i) => {
      if (doc.layout.text[i] < 0) return;
      let owner = nodeIndex;
      while (owner >= 0 && !pseudo.has(owner)) owner = parents[owner];
      if (owner < 0 || pseudo.get(owner) !== 'before') return;
      const host = parents[owner];
      if (strings[doc.nodes.nodeName[host]] !== 'A' || !className(host).split(' ').includes('tile-anchor')) return;
      tags.set(owner, (tags.get(owner) ?? '') + strings[doc.layout.text[i]]);
    });
    // Node indices follow document order.
    return [...tags.entries()].sort((x, y) => x[0] - y[0]).map(([, text]) => text);
  };

  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 60 }),
      fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 2, maxLength: 2 }),
      async (n, cuts) => {
        // Split n cards over the three regions at two cut points.
        const [a, b] = cuts.map((c) => Math.round((c / 100) * n)).sort((x, y) => x - y);
        assert.equal(await render([a, b - a, n - b]), n);
        const contents = await renderedTags();
        // Only Hackathons for you (the first region) shows case numbers.
        assert.equal(contents.length, a);
        const numbers = contents.map((c) => {
          const m = /^CASE NO\.\s*DP-(\d{2})$/.exec(c.trim());
          assert.ok(m, `unexpected content ${c}`);
          return Number(m[1]);
        });
        assert.deepEqual(numbers, Array.from({ length: a }, (_, i) => i + 1));
      },
    ),
    { numRuns: 100 },
  );
});
