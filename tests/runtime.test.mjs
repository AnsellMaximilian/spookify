import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const source = await readFile(new URL('../src/core/runtime.js', import.meta.url), 'utf8');
function setup(sites) {
  class Element extends EventTarget {
    constructor(tagName) { super(); this.tagName = tagName.toUpperCase(); this.children = []; }
    append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
    attachShadow() { this.shadowRoot = new Element('shadow'); return this.shadowRoot; }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((child) => child !== this); }
  }
  const document = { documentElement: new Element('html'), createElement: (tag) => new Element(tag) };
  const window = new EventTarget();
  const context = { document, window, AbortController, CSSStyleSheet: class { replaceSync() {} }, matchMedia: () => ({ matches: false }), sites };
  new Script(source + '\nglobalThis.api = createSpookify(sites);').runInNewContext(context);
  return { api: context.api, document, window };
}
const style = (id) => ({ id, name: id, styles: ['themes/' + id + '/theme.css'], styleOrigin: 'author' });
test('a package without a script mounts no overlay but reports what it injected', () => {
  const { api, document } = setup([style('plain')]);
  api.start('plain');
  assert.equal(document.documentElement.children.length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(api.state())), { id: 'plain', styles: ['themes/plain/theme.css'], styleOrigin: 'author' });
  api.stop();
  assert.equal(api.state(), null);
});
test('repeated start, switching and stop keep one overlay and abort old work', () => {
  const sessions = [];
  const scripted = (id) => ({ ...style(id), start: (context) => sessions.push(context) });
  const { api, document } = setup([scripted('first'), scripted('second')]);
  api.start('first');
  api.start('first');
  assert.equal(sessions.length, 1);
  assert.equal(document.documentElement.children.length, 1);
  api.start('second');
  assert.equal(sessions[0].signal.aborted, true);
  assert.equal(document.documentElement.children.length, 1);
  assert.equal(api.state().id, 'second');
  api.stop();
  api.stop();
  assert.equal(sessions[1].signal.aborted, true);
  assert.equal(document.documentElement.children.length, 0);
});
test('the context gives scripts a stage, a lifetime signal and the motion preference', () => {
  let received;
  const { api } = setup([{ ...style('s'), start: (context) => { received = context; } }]);
  api.start('s');
  assert.equal(received.reducedMotion, false);
  assert.equal(typeof received.addStyles, 'function');
  assert.equal(received.stage.className, 'stage');
  assert.equal(Object.keys(received).sort().join(), 'addStyles,reducedMotion,signal,stage');
});
test('resize does not clear a theme, but pagehide does', () => {
  let signal;
  const { api, document, window } = setup([{ ...style('s'), start(context) { signal = context.signal; } }]);
  api.start('s');
  window.dispatchEvent(new Event('resize'));
  assert.equal(signal.aborted, false);
  assert.equal(api.state().id, 's');
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(signal.aborted, true);
  assert.equal(api.state(), null);
  assert.equal(document.documentElement.children.length, 0);
});
test('unknown packages and a failing script leave nothing behind', () => {
  const { api, document } = setup([{ ...style('broken'), start() { throw new Error('broken'); } }]);
  assert.throws(() => api.start('missing'), /Unknown Spookify package/);
  assert.throws(() => api.start('broken'), /broken/);
  assert.equal(api.state(), null);
  assert.equal(document.documentElement.children.length, 0);
});
