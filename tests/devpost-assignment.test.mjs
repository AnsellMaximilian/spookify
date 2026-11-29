import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/sites/devpost/coffin-assignment.js', import.meta.url), 'utf8');
const exportExpression = '\nglobalThis.exported = { startCoffinAssignment, pickKinds, pickRegionKinds, buildAssignmentCss };';

const IMAGES = [
  { kind: 'a', src: 'data:image/png;base64,AAAA' },
  { kind: 'b', src: 'data:image/png;base64,BBBB' },
  { kind: 'c', src: 'data:image/png;base64,CCCC' },
];
// Only Hackathons for you has coffins, so the card cap is one region of 20 positions.
const REGION_IDS = ['#hackathon-recommendations'];
const MAX_CARDS = 20;

class FakeSheet {
  replaceSync(text) { this.text = text; }
}

// Page elements record every write so tests can prove none happen.
function pageElement() {
  const writes = [];
  const trap = (name) => () => { writes.push(name); };
  return {
    writes,
    setAttribute: trap('setAttribute'),
    removeAttribute: trap('removeAttribute'),
    classList: { add: trap('classList.add'), remove: trap('classList.remove'), toggle: trap('classList.toggle') },
    style: new Proxy({}, { set() { writes.push('style'); return true; } }),
    dataset: new Proxy({}, { set() { writes.push('dataset'); return true; } }),
    append: trap('append'),
    remove: trap('remove'),
  };
}

// Stand-in for the Firefox page realm reached through wrappedJSObject: its own sheet class and array.
class PageSheet {
  replaceSync(text) { this.text = text; }
}

function setup({ body = true, regions = REGION_IDS, images = IMAGES, adopted = 'array', pageRealm = false } = {}) {
  const elements = [];
  const doc = {
    querySelector(selector) {
      if (selector === 'body.controller-home') return body ? elements[0] : null;
      const hit = regions.some((id) => selector === 'body.controller-home ' + id);
      return body && hit ? elements[0] : null;
    },
  };
  elements.push(pageElement());
  const sets = [];
  if (adopted === 'array') {
    let value = [];
    Object.defineProperty(doc, 'adoptedStyleSheets', { get: () => value, set: (next) => { value = next; sets.push(next); }, configurable: true });
  } else if (adopted === 'throws') {
    Object.defineProperty(doc, 'adoptedStyleSheets', { get: () => [], set: () => { throw new TypeError('not allowed'); }, configurable: true });
  } // 'absent': property missing, so the spread of undefined throws.
  const sandbox = { document: doc, CSSStyleSheet: FakeSheet, DEMON_IMAGES: images };
  const page = pageRealm ? { adoptedStyleSheets: [] } : null;
  if (pageRealm) {
    doc.wrappedJSObject = page;
    sandbox.window = { wrappedJSObject: { CSSStyleSheet: PageSheet } };
  }
  new Script(source + exportExpression).runInNewContext(sandbox);
  const controller = new AbortController();
  return { api: sandbox.exported, doc, page, element: elements[0], controller, context: { signal: controller.signal }, sets };
}

const count = (text, needle) => text.split(needle).length - 1;

test('pickRegionKinds caps the total at the card cap across any region count', () => {
  const { api } = setup();
  for (const regions of [1, 3, 5, 10]) {
    const lists = api.pickRegionKinds(() => 0.5, 3, regions);
    const total = lists.reduce((sum, list) => sum + list.length, 0);
    assert.ok(total <= MAX_CARDS, `regions=${regions} total=${total}`);
    for (const list of lists) assert.ok(list.length <= 20);
  }
  const one = api.pickRegionKinds(() => 0.5, 3, 1);
  assert.equal(one.reduce((sum, list) => sum + list.length, 0), MAX_CARDS);
});

test('pickKinds stays within kind range and limits positions', () => {
  const { api } = setup();
  const kinds = api.pickKinds(() => 0.999999, 3, 100);
  assert.equal(kinds.length, 20);
  assert.ok(kinds.every((kind) => kind >= 0 && kind <= 2));
  assert.equal(api.pickKinds(() => 0.5, 0, 5).length, 0);
});

test('buildAssignmentCss emits at most the card cap even for oversized input', () => {
  const { api } = setup();
  const oversized = [new Array(50).fill(0), new Array(50).fill(1), new Array(50).fill(2)];
  const css = api.buildAssignmentCss(IMAGES, oversized);
  assert.equal(count(css, ':nth-of-type('), MAX_CARDS);
  assert.equal(api.buildAssignmentCss([], oversized), '');
});

test('startCoffinAssignment adopts a sheet with no more than the card cap', () => {
  const { api, doc, context } = setup();
  const sheet = api.startCoffinAssignment(context);
  assert.ok(sheet instanceof FakeSheet || sheet);
  assert.equal(doc.adoptedStyleSheets.length, 1);
  assert.ok(count(sheet.text, ':nth-of-type(') <= MAX_CARDS);
});

test('returns null without throwing when the body anchor is missing', () => {
  const { api, context, doc } = setup({ body: false });
  assert.equal(api.startCoffinAssignment(context), null);
  assert.equal(doc.adoptedStyleSheets.length, 0);
});

test('returns null without throwing when no region anchor is present', () => {
  const { api, context, doc } = setup({ regions: [] });
  assert.equal(api.startCoffinAssignment(context), null);
  assert.equal(doc.adoptedStyleSheets.length, 0);
});

test('returns null when the signal is already aborted', () => {
  const { api, context, controller } = setup();
  controller.abort();
  assert.equal(api.startCoffinAssignment(context), null);
});

test('never writes to page elements', () => {
  const { api, context, element, controller } = setup();
  api.startCoffinAssignment(context);
  controller.abort();
  assert.deepEqual([...element.writes], []);
});

test('handles adoptedStyleSheets assignment that throws', () => {
  const { api, context, element } = setup({ adopted: 'throws' });
  assert.doesNotThrow(() => assert.equal(api.startCoffinAssignment(context), null));
  assert.deepEqual([...element.writes], []);
});

test('handles adoptedStyleSheets being absent', () => {
  const { api, context, element } = setup({ adopted: 'absent' });
  assert.doesNotThrow(() => assert.equal(api.startCoffinAssignment(context), null));
  assert.deepEqual([...element.writes], []);
});

test('abort removes only its own sheet from document.adoptedStyleSheets', () => {
  const { api, doc, context, controller } = setup();
  const other = new FakeSheet();
  doc.adoptedStyleSheets = [other];
  const sheet = api.startCoffinAssignment(context);
  assert.equal(doc.adoptedStyleSheets.length, 2);
  assert.ok(doc.adoptedStyleSheets.includes(sheet));
  controller.abort();
  assert.equal(doc.adoptedStyleSheets.length, 1);
  assert.equal(doc.adoptedStyleSheets[0], other);
});

test('abort cleanup does not throw when adoptedStyleSheets later becomes unwritable', () => {
  const { api, doc, context, controller } = setup();
  api.startCoffinAssignment(context);
  Object.defineProperty(doc, 'adoptedStyleSheets', { get: () => [], set: () => { throw new Error('gone'); }, configurable: true });
  assert.doesNotThrow(() => controller.abort());
});

test('Firefox before 153: a refused assignment falls back to a page-realm sheet, removed on abort', () => {
  const { api, page, context, controller, element } = setup({ adopted: 'throws', pageRealm: true });
  const other = new PageSheet();
  page.adoptedStyleSheets.push(other);
  const sheet = api.startCoffinAssignment(context);
  assert.ok(sheet instanceof PageSheet, 'sheet is built from the page realm constructor');
  assert.match(sheet.text, /--devpost-demon-image/);
  assert.deepEqual(page.adoptedStyleSheets, [other, sheet]);
  controller.abort();
  assert.deepEqual(page.adoptedStyleSheets, [other]);
  assert.deepEqual([...element.writes], []);
});

test('the page-realm fallback is not used when the standard assignment works', () => {
  const { api, doc, page, context } = setup({ pageRealm: true });
  const sheet = api.startCoffinAssignment(context);
  assert.ok(sheet instanceof FakeSheet);
  assert.equal(doc.adoptedStyleSheets.length, 1);
  assert.equal(page.adoptedStyleSheets.length, 0);
});
