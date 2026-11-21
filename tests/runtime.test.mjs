import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/core/runtime.js', import.meta.url), 'utf8');

function setup(modes) {
  let document;
  class Element extends EventTarget {
    constructor(tagName) { super(); this.tagName = tagName.toUpperCase(); this.children = []; this.isConnected = true; this.attributes = {}; }
    setAttribute(key, value) { this.attributes[key] = value; }
    append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
    attachShadow() { this.shadowRoot = new Element('shadow'); return this.shadowRoot; }
    remove() { this.isConnected = false; if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((child) => child !== this); }
    showModal() { this.open = true; this.focus(); }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
    focus() { document.activeElement = this; }
  }
  document = { documentElement: new Element('html'), activeElement: new Element('button'), createElement: (tag) => new Element(tag) };
  const window = new EventTarget();
  const context = { document, window, HTMLElement: Element, AbortController, CSSStyleSheet: class { replaceSync() {} }, matchMedia: () => ({ matches: false }), modes };
  new Script(source + '\nglobalThis.api = createSpookify(modes);').runInNewContext(context);
  return { api: context.api, document, window };
}

test('repeated launch, switching, and stop keep exactly one overlay and abort old work', () => {
  const sessions = [];
  const mode = (id) => ({ id, name: id, controls: 'Esc', modal: false, start: (context) => sessions.push(context) });
  const { api, document } = setup([mode('first'), mode('second')]);
  api.start('first');
  api.start('first');
  assert.equal(sessions.length, 1);
  api.start('second');
  assert.equal(sessions[0].signal.aborted, true);
  assert.equal(document.documentElement.children.length, 1);
  assert.equal(api.activeMode, 'second');
  api.stop();
  api.stop();
  assert.equal(sessions[1].signal.aborted, true);
  assert.equal(document.documentElement.children.length, 0);
  assert.equal(api.activeMode, null);
});

test('modal close restores focus and partial startup failure leaves no overlay', () => {
  const { api, document } = setup([
    { id: 'game', name: 'Game', controls: 'Esc', modal: true, start() {} },
    { id: 'broken', name: 'Broken', controls: 'Esc', modal: true, start() { throw new Error('broken'); } },
  ]);
  const focused = document.activeElement;
  api.start('game');
  assert.notEqual(document.activeElement, focused);
  api.stop();
  assert.equal(document.activeElement, focused);
  assert.throws(() => api.start('broken'), /broken/);
  assert.equal(api.activeMode, null);
  assert.equal(document.documentElement.children.length, 0);
});

test('ambient mode keeps focus and resize aborts its lifetime', () => {
  let signal;
  const { api, document, window } = setup([{ id: 'fog', name: 'Fog', controls: 'Esc', modal: false, start(context) { signal = context.signal; } }]);
  const focused = document.activeElement;
  api.start('fog');
  assert.equal(document.activeElement, focused);
  window.dispatchEvent(new Event('resize'));
  assert.equal(signal.aborted, true);
  assert.equal(api.activeMode, null);
});
