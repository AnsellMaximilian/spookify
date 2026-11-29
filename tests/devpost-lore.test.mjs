import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/sites/devpost/bestiary-data.js', import.meta.url), 'utf8');
const context = { globalThis: {} };
new Script(source + '\nglobalThis.exported = { DEMON_LORE };').runInNewContext(context);
const { DEMON_LORE } = context.globalThis.exported;

const KIND_IDS = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
const KIND_NAMES = ['Horned Widow', 'Pale Hollow', 'Wrapped Brute'];

test('lore has exactly three entries', () => {
  assert.equal(DEMON_LORE.length, 3);
});

test('entry ids and names match the Demon_Kind definitions in order', () => {
  assert.deepEqual([...DEMON_LORE].map((entry) => entry.id), KIND_IDS);
  assert.deepEqual([...DEMON_LORE].map((entry) => entry.name), KIND_NAMES);
});

test('every entry has non-empty id, name, epithet, description and a notes array', () => {
  for (const entry of DEMON_LORE) {
    for (const field of ['id', 'name', 'epithet', 'description']) {
      assert.equal(typeof entry[field], 'string', `${entry.id}.${field}`);
      assert.ok(entry[field].trim().length > 0, `${entry.id}.${field} is empty`);
    }
    assert.ok(Array.isArray(entry.notes), `${entry.id}.notes`);
  }
});

test('every entry has at least three notes with label and text', () => {
  for (const entry of DEMON_LORE) {
    assert.ok(entry.notes.length >= 3, `${entry.id} has ${entry.notes.length} notes`);
    for (const note of entry.notes) {
      assert.ok(typeof note.label === 'string' && note.label.trim(), `${entry.id} note label`);
      assert.ok(typeof note.text === 'string' && note.text.trim(), `${entry.id} note text`);
    }
  }
});

test('description plus note text stays within 600 characters per kind', () => {
  for (const entry of DEMON_LORE) {
    const total = entry.description.length + entry.notes.reduce((sum, note) => sum + note.text.length, 0);
    assert.ok(total <= 600, `${entry.id} has ${total} characters`);
  }
});

test('lore data is frozen', () => {
  assert.ok(Object.isFrozen(DEMON_LORE));
  for (const entry of DEMON_LORE) {
    assert.ok(Object.isFrozen(entry));
    assert.ok(Object.isFrozen(entry.notes));
  }
});
