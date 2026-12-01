import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { requireNode } from './lib/project.mjs';
requireNode();
// The fixture serves the generated Chrome build. It approximates the extension (it links stylesheets
// instead of calling scripting.insertCSS), so it cannot prove injection, permissions or style origin.
const files = new Map([
  ['/', ['../demo/index.html', 'text/html; charset=utf-8']],
  ['/demo.css', ['../demo/demo.css', 'text/css; charset=utf-8']],
  ['/preview.js', ['../demo/preview.js', 'text/javascript; charset=utf-8']],
  ['/spookify.js', ['../dist/chrome/spookify.js', 'text/javascript; charset=utf-8']],
  ['/catalog.json', ['../dist/chrome/catalog.json', 'application/json; charset=utf-8']],
  ['/core/resolve.js', ['../dist/chrome/core/resolve.js', 'text/javascript; charset=utf-8']],
  ['/popup/', ['../dist/chrome/popup/index.html', 'text/html; charset=utf-8']],
  ['/popup/popup.css', ['../dist/chrome/popup/popup.css', 'text/css; charset=utf-8']],
  ['/popup/stone.png', ['../dist/chrome/popup/stone.png', 'image/png']],
  ['/popup/popup.js', ['../dist/chrome/popup/popup.js', 'text/javascript; charset=utf-8']],
  ['/platform/extension.js', ['../dist/chrome/platform/extension.js', 'text/javascript; charset=utf-8']],
]);
const themeFile = /^\/(themes\/[a-z][a-z0-9-]*\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.css)$/;
// Site fixtures (src/sites/<id>/fixtures/*.html) are served so browser tests can run a package against
// its reduced page skeleton. They carry inline styles and data: images, so they get a looser CSP than the
// demo page (data: images and data: fonts, because the live Devpost pages send no CSP). Scripts stay limited to this origin.
const siteFixture = /^\/fixtures\/([a-z][a-z0-9-]*)\/([a-z0-9-]+\.html)$/;
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  const themed = themeFile.exec(url.pathname);
  const fixture = siteFixture.exec(url.pathname);
  const file = themed ? ['../dist/chrome/' + themed[1], 'text/css; charset=utf-8']
    : fixture ? ['../src/sites/' + fixture[1] + '/fixtures/' + fixture[2], 'text/html; charset=utf-8']
      : files.get(url.pathname);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, {
      'Content-Type': file[1],
      'Cache-Control': 'no-store',
      'Content-Security-Policy': fixture
        ? "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; base-uri 'none'"
        : "default-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'",
    }).end(bytes);
  } catch {
    response.writeHead(503, { 'Content-Type': 'text/plain' }).end('Run npm run build first.');
  }
});
server.on('error', (error) => {
  console.error('Demo server: ' + error.message);
  process.exitCode = 1;
});
server.listen(4173, '127.0.0.1', () => console.log('Spookify demo at http://127.0.0.1:4173/'));
