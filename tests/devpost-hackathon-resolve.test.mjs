import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 1: Apex host never resolves to the Hackathon_Package
// Validates: Requirements 1.3, 1.4

const context = { URL };
new Script(await readFile(new URL('../src/core/resolve.js', import.meta.url), 'utf8')).runInNewContext(context);
const { resolveSite } = context.SpookifyResolve;

// Full catalog: the generic package plus every real site descriptor.
const siteIds = (await readdir(new URL('../src/sites/', import.meta.url), { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
const catalog = [{ id: 'generic', kind: 'generic', matches: [] }];
for (const id of siteIds) {
  const descriptor = JSON.parse(await readFile(new URL('../src/sites/' + id + '/site.json', import.meta.url), 'utf8'));
  catalog.push({ id, kind: 'site', matches: descriptor.matches, excludeMatches: descriptor.excludeMatches ?? [] });
}
const hackathon = catalog.find((entry) => entry.id === 'devpost-hackathon');
const excludedHosts = hackathon.excludeMatches.map((pattern) => new URL(pattern.replace('*', 'x')).hostname);

const segment = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
const path = fc.array(segment, { maxLength: 4 }).map((parts) => '/' + parts.join('/'));
const query = fc.option(fc.stringMatching(/^[a-z]{1,6}=[a-z0-9]{0,6}$/), { nil: null }).map((q) => (q ? '?' + q : ''));
const tail = fc.tuple(path, query).map(([p, q]) => p + q);
const subdomain = segment.filter((name) => !excludedHosts.includes(name + '.devpost.com'));

test('Package catalog includes the hackathon package', () => {
  assert.ok(hackathon);
});

test('Property 1: apex and www hosts never resolve to the Hackathon_Package', () => {
  fc.assert(fc.property(fc.constantFrom('devpost.com', 'www.devpost.com'), tail, (host, rest) => {
    const found = resolveSite(catalog, 'https://' + host + rest);
    assert.notEqual(found?.id, 'devpost-hackathon');
  }), { numRuns: 200 });
});

test('Property 1: non-excluded subdomains resolve to the Hackathon_Package, excluded ones do not', () => {
  fc.assert(fc.property(subdomain, tail, (name, rest) => {
    assert.equal(resolveSite(catalog, 'https://' + name + '.devpost.com' + rest)?.id, 'devpost-hackathon');
  }), { numRuns: 200 });
  fc.assert(fc.property(fc.constantFrom(...excludedHosts), tail, (host, rest) => {
    assert.notEqual(resolveSite(catalog, 'https://' + host + rest)?.id, 'devpost-hackathon');
  }), { numRuns: 100 });
});
