import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { requireNode } from './lib/project.mjs';

requireNode();
const files = new Map([
  ['/', ['../demo/index.html', 'text/html; charset=utf-8']],
  ['/demo.css', ['../demo/demo.css', 'text/css; charset=utf-8']],
  ['/preview.js', ['../demo/preview.js', 'text/javascript; charset=utf-8']],
  ['/spookify.js', ['../dist/chrome/spookify.js', 'text/javascript; charset=utf-8']],
  ['/modes.json', ['../dist/chrome/modes.json', 'application/json; charset=utf-8']],
  ['/mode-picker.js', ['../dist/chrome/ui/mode-picker.js', 'text/javascript; charset=utf-8']],
  ['/popup/', ['../dist/chrome/popup/index.html', 'text/html; charset=utf-8']],
  ['/popup/popup.css', ['../dist/chrome/popup/popup.css', 'text/css; charset=utf-8']],
  ['/popup/popup.js', ['../dist/chrome/popup/popup.js', 'text/javascript; charset=utf-8']],
  ['/ui/mode-picker.js', ['../dist/chrome/ui/mode-picker.js', 'text/javascript; charset=utf-8']],
  ['/platform/extension.js', ['../dist/chrome/platform/extension.js', 'text/javascript; charset=utf-8']],
]);

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  const file = files.get(url.pathname);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, {
      'Content-Type': file[1],
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'",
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
