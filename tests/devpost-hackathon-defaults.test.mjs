import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

// Validates: Requirements 10.4, 16.9

const tagSource = await readFile(new URL('../src/sites/devpost-hackathon/tag-table.js', import.meta.url), 'utf8');
const { resolveRitualSequence, DEFAULT_SEQUENCE } = new Script(
  tagSource + '\n;({ resolveRitualSequence, DEFAULT_SEQUENCE });',
).runInNewContext({});

const visitSource = await readFile(new URL('../src/sites/devpost-hackathon/visit-state.js', import.meta.url), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));

// Each call gets a fresh context so the in-memory fallback does not leak between tests.
function loadVisitModule(globals = {}) {
  return new Script(
    visitSource + '\n;({ loadOrCreateVisit, saveVisit, VISIT_STORAGE_KEY });',
  ).runInNewContext(globals);
}

const fixedRandom = (array) => {
  for (let i = 0; i < array.length; i += 1) array[i] = 7 + i;
  return array;
};

test('resolveRitualSequence(null) returns DEFAULT_SEQUENCE (Requirement 10.4)', () => {
  assert.equal(resolveRitualSequence(null), DEFAULT_SEQUENCE);
  assert.deepEqual(plain(resolveRitualSequence(null)), [0, 1, 2]);
  assert.deepEqual(plain(resolveRitualSequence(undefined)), [0, 1, 2]);
  assert.deepEqual(plain(resolveRitualSequence('   ')), [0, 1, 2]);
});

test('loadOrCreateVisit with null storage keeps state in memory, persistent:false (Requirement 16.9)', () => {
  const { loadOrCreateVisit } = loadVisitModule();
  const first = loadOrCreateVisit(null, fixedRandom, null, null);
  assert.equal(first.persistent, false);
  assert.equal(first.resumed, false);
  assert.equal(first.state.outcome, 'active');
  const second = loadOrCreateVisit(null, fixedRandom, null, null);
  assert.equal(second.persistent, false);
  assert.equal(second.resumed, true);
  assert.deepEqual(plain(second.state), plain(first.state));
});

test('loadOrCreateVisit with missing sessionStorage global falls back to memory (Requirement 16.9)', () => {
  const { loadOrCreateVisit } = loadVisitModule({});
  const first = loadOrCreateVisit(undefined, fixedRandom, null, null);
  assert.equal(first.persistent, false);
  const second = loadOrCreateVisit(undefined, fixedRandom, null, null);
  assert.equal(second.resumed, true);
  assert.equal(second.persistent, false);
  assert.deepEqual(plain(second.state), plain(first.state));
});

test('loadOrCreateVisit when sessionStorage access throws falls back to memory (Requirement 16.9)', () => {
  const globals = {};
  Object.defineProperty(globals, 'sessionStorage', {
    get() { throw new Error('SecurityError'); },
  });
  const { loadOrCreateVisit } = loadVisitModule(globals);
  const first = loadOrCreateVisit(undefined, fixedRandom, null, null);
  assert.equal(first.persistent, false);
  assert.equal(first.resumed, false);
  const second = loadOrCreateVisit(undefined, fixedRandom, null, null);
  assert.equal(second.resumed, true);
  assert.deepEqual(plain(second.state), plain(first.state));
});

test('loadOrCreateVisit with throwing getItem/setItem keeps state in memory, persistent:false (Requirement 16.9)', () => {
  const { loadOrCreateVisit } = loadVisitModule();
  const store = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
  };
  const first = loadOrCreateVisit(store, fixedRandom, null, null);
  assert.equal(first.persistent, false);
  assert.equal(first.resumed, false);
  assert.equal(first.state.stage, 1);
});
