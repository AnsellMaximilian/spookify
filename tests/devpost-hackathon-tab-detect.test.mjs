import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 12: Tab detection depends only on the path shape
// Validates: Requirements 17.1

const source = await readFile(new URL('../src/sites/devpost-hackathon/visit-state.js', import.meta.url), 'utf8');
const { detectContentTab } = new Script(source + '\n;({ detectContentTab });').runInNewContext({});

const segment = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
const query = fc.stringMatching(/^[a-z0-9=&]{0,20}$/);
const hash = fc.stringMatching(/^[a-z0-9-]{0,12}$/);
const host = fc.constantFrom('example.devpost.com', 'hack.devpost.com', 'localhost', 'other.example.org');

// Detection runs on the pathname the URL parser yields, so query, hash and host are stripped before it.
const detectFromUrl = (h, path, q, f) => detectContentTab(new URL(`https://${h}${path}${q ? `?${q}` : ''}${f ? `#${f}` : ''}`).pathname);

test('Property 12: documented path shapes map to their tab', () => {
  fc.assert(fc.property(fc.boolean(), (slash) => {
    assert.equal(detectContentTab('/'), 'overview');
    assert.equal(detectContentTab(slash ? '/resources/' : '/resources'), 'resources');
    assert.equal(detectContentTab('/rules'), 'rules');
  }), { numRuns: 20 });
});

test('Property 12: any other path yields null, including /details/*', () => {
  const other = fc.oneof(
    fc.array(segment, { minLength: 1, maxLength: 4 }).map((s) => '/' + s.join('/')),
    fc.array(segment, { minLength: 0, maxLength: 3 }).map((s) => '/details/' + s.join('/')),
    segment.map((s) => `/resources/${s}`),
    segment.map((s) => `/rules/${s}`),
  ).filter((p) => !['/resources', '/rules'].includes(p));
  fc.assert(fc.property(other, (path) => {
    assert.equal(detectContentTab(path), null);
  }), { numRuns: 300 });
  assert.equal(detectContentTab('/details/rules'), null);
  assert.equal(detectContentTab('/rules/'), detectContentTab('/rules/'));
});

test('Property 12: query, hash and host never change the result', () => {
  const path = fc.constantFrom('/', '/resources', '/resources/', '/rules', '/details/x', '/participants');
  fc.assert(fc.property(path, host, query, hash, host, query, hash, (p, h1, q1, f1, h2, q2, f2) => {
    assert.equal(detectFromUrl(h1, p, q1, f1), detectFromUrl(h2, p, q2, f2));
    assert.equal(detectFromUrl(h1, p, q1, f1), detectContentTab(p));
  }), { numRuns: 300 });
});

test('Property 12: non-string input is null', () => {
  assert.equal(detectContentTab(undefined), null);
  assert.equal(detectContentTab(null), null);
});
