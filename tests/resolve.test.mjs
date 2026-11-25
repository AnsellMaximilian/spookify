import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const context = { URL };
new Script(await readFile(new URL('../src/core/resolve.js', import.meta.url), 'utf8')).runInNewContext(context);
const { compilePattern, resolveSite } = context.SpookifyResolve;
const site = (id, matches, excludeMatches = []) => ({ id, kind: 'site', matches, excludeMatches });
const generic = { id: 'generic', kind: 'generic', matches: [] };
test('match patterns follow WebExtension host, scheme and path rules', () => {
  const rule = compilePattern('https://*.example.com/docs/*');
  assert.equal(rule.test('https://example.com/docs/a'), true);
  assert.equal(rule.test('https://a.b.example.com/docs/a?x=1'), true);
  assert.equal(rule.test('https://badexample.com/docs/a'), false);
  assert.equal(rule.test('http://example.com/docs/a'), false);
  assert.equal(rule.test('https://example.com/other'), false);
  assert.equal(compilePattern('*://example.com/*').test('http://EXAMPLE.com/x'), true);
  assert.equal(compilePattern('https://example.com/a?b=*').test('https://example.com/a?b=1'), true);
  assert.equal(compilePattern('https://example.com/a.b').test('https://example.com/aXb'), false);
});
test('invalid patterns are rejected', () => {
  for (const bad of ['example.com', 'ftp://example.com/*', 'https://exa*mple.com/*', 'https://example.com', '<all_urls>', 42]) {
    assert.throws(() => compilePattern(bad), /Invalid match pattern/, String(bad));
  }
});
test('the most specific site wins and unknown pages fall back to generic', () => {
  const catalog = [generic, site('gh', ['https://github.com/*']), site('gist', ['https://gist.github.com/*']), site('ghsub', ['https://*.github.com/*']), site('docs', ['https://github.com/docs/*'])];
  assert.equal(resolveSite(catalog, 'https://github.com/').id, 'gh');
  assert.equal(resolveSite(catalog, 'https://gist.github.com/x').id, 'gist');
  assert.equal(resolveSite(catalog, 'https://api.github.com/x').id, 'ghsub');
  assert.equal(resolveSite(catalog, 'https://github.com/docs/intro').id, 'docs');
  assert.equal(resolveSite(catalog, 'https://example.org/').id, 'generic');
});
test('exclusions, bad URLs and a missing fallback are handled', () => {
  const catalog = [site('gh', ['https://github.com/*'], ['https://github.com/login*'])];
  assert.equal(resolveSite(catalog, 'https://github.com/login'), null);
  assert.equal(resolveSite(catalog, 'https://github.com/a').id, 'gh');
  assert.equal(resolveSite(catalog, 'not a url'), null);
});
test('the devto package matches dev.to only, not other hosts such as www.dev.to', async () => {
  const descriptor = JSON.parse(await readFile(new URL('../src/sites/devto/site.json', import.meta.url), 'utf8'));
  const catalog = [generic, site('devto', descriptor.matches, descriptor.excludeMatches)];
  assert.equal(resolveSite(catalog, 'https://dev.to/').id, 'devto');
  assert.equal(resolveSite(catalog, 'https://dev.to/some/article').id, 'devto');
  for (const url of ['https://www.dev.to/', 'https://forem.dev/', 'https://notdev.to/', 'http://dev.to/']) {
    assert.equal(resolveSite(catalog, url).id, 'generic', url);
  }
});
