// A build of the game of its own, made afresh in a folder of its own and served on a port of its own, for a test that
// must not have the page reloaded under it when somebody changes a file (as `npm run dev` does). It is a development
// build, so it has window.diorama. Any address that is not a file gets an empty page: the driver opens one first to put
// the save in place, and it must not be the game, which would save a fresh world over it on the way out.
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
export async function privateBuild() {
  const dir = mkdtempSync(join(tmpdir(), 'diorama-build-'));
  execSync('npx vite build --logLevel error --emptyOutDir --outDir ' + JSON.stringify(dir), { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, NODE_ENV: 'development' }, stdio: 'inherit' });
  const server = createServer((q, r) => {
    let f = join(dir, decodeURIComponent(q.url.split('?')[0]));
    if (f.endsWith('/')) f += 'index.html';
    if (!existsSync(f)) { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>-</title>'); return; }
    r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
    r.end(readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  return { base: 'http://127.0.0.1:' + server.address().port + '/', close() { server.close(); rmSync(dir, { recursive: true, force: true }); } };
}
// what Chrome needs to draw WebGL with no graphics card (headless): a software one
export const SOFT_GL = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'];
