import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/generic/cobwebs.js', import.meta.url), 'utf8');
const exportExpression = '\nglobalThis.exported = { mountCobwebs, COBWEB_CSS, COBWEB_SIZE, COBWEB_MAX_SIZE, COBWEB_CORNERS };';

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.textContent = '';
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
}

function setup() {
  const doc = {
    createElement: (tag) => new FakeElement(tag, doc),
    createElementNS: (_ns, tag) => new FakeElement(tag, doc),
  };
  const stage = new FakeElement('div', doc);
  const context = {};
  new Script(source + exportExpression).runInNewContext(context);
  return { api: context.exported, stage };
}
const walk = (el, fn) => { fn(el); el.children.forEach((child) => walk(child, fn)); };

test('mounts exactly 4 cobwebs, one per corner', () => {
  const { api, stage } = setup();
  const webs = api.mountCobwebs(stage, new AbortController().signal, false);
  assert.equal(webs.length, 4);
  assert.equal(stage.children.length, 4);
  const corners = webs.map((web) => (web.style.top !== undefined ? 'top' : 'bottom') + '-' + (web.style.left !== undefined ? 'left' : 'right'));
  assert.deepEqual([...corners].sort(), ['bottom-left', 'bottom-right', 'top-left', 'top-right']);
  for (const web of webs) assert.equal(web.style.position, 'fixed');
});

test('each cobweb is aria-hidden, pointer-events none, and has no text', () => {
  const { api, stage } = setup();
  for (const web of api.mountCobwebs(stage, new AbortController().signal, false)) {
    assert.equal(web.getAttribute('aria-hidden'), 'true');
    assert.equal(web.style.pointerEvents, 'none');
    walk(web, (el) => {
      assert.equal(el.textContent, '');
      assert.equal(el.getAttribute('alt'), null);
      assert.equal(el.getAttribute('title'), null);
    });
  }
});

test('cobweb size is capped at 20% of viewport width and height', () => {
  const { api, stage } = setup();
  const [web] = api.mountCobwebs(stage, new AbortController().signal, false);
  for (const value of [web.style.width, web.style.height, web.style.maxWidth, web.style.maxHeight]) {
    const match = /^([\d.]+)vmin$/.exec(value);
    assert.ok(match, 'size uses vmin so it is bounded by both axes: ' + value);
    assert.ok(Number(match[1]) <= 20);
  }
});

test('normal motion marks webs for the sway animation', () => {
  const { api, stage } = setup();
  for (const web of api.mountCobwebs(stage, new AbortController().signal, false)) assert.ok('sway' in web.dataset);
  assert.match(api.COBWEB_CSS, /\[data-sway\] svg \{ animation: spookify-cobweb-sway/);
});

test('reduced motion yields no animation', () => {
  const { api, stage } = setup();
  const webs = api.mountCobwebs(stage, new AbortController().signal, true);
  assert.equal(webs.length, 4);
  for (const web of webs) {
    assert.ok(!('sway' in web.dataset), 'no sway marker');
    walk(web, (el) => assert.ok(!el.style.animation, 'no inline animation'));
  }
  // CSS only animates marked webs, and a media query switches animation off as a second guard.
  assert.match(api.COBWEB_CSS, /prefers-reduced-motion: reduce\)[^]*animation: none/);
});

test('an already aborted signal mounts nothing', () => {
  const { api, stage } = setup();
  const controller = new AbortController();
  controller.abort();
  assert.equal(api.mountCobwebs(stage, controller.signal, false).length, 0);
  assert.equal(stage.children.length, 0);
});
