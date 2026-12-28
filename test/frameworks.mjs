// The same checks for every app in frameworks/. Usage: LOCAL=1 node scripts/build-frameworks.mjs && node test/frameworks.mjs. Needs `uv` for the Python apps.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

const built = path.join(import.meta.dirname, '../cdk.out/frameworks');
// Template syntax in the original must stay text: an original is content, not a template.
const HOME = "<h1>Home</h1><!--slot--><p>é {{ 7*7 }} <%= 7*7 %> {% now 'Y' %} $& end</p>", SCRIPT = 'console.log("é");\n';
const origin = createServer((req, res) => {
  const body = { '/original/home.html': HOME, '/original/app.js': SCRIPT }[req.url];
  res.writeHead(body ? 200 : 404, { 'content-type': req.url.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(body);
});
const processes = [];
before(() => new Promise((resolve) => origin.listen(0, '127.0.0.1', resolve)));
after(() => { origin.close(); for (const p of processes) try { process.kill(-p.pid); } catch {} });

readdirSync(built).forEach((name, i) => test(name, { concurrency: true }, async () => {
  const cwd = path.join(built, name), port = 4200 + i;
  const python = existsSync(path.join(cwd, 'main.py'));
  const [command, ...args] = python
    ? ['uv', 'run', '--no-project', '--python', '3.14', '--with', 'uvicorn', '--with', 'a2wsgi', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', String(port), ...(name === 'fastapi' ? [] : ['--interface', 'wsgi'])]
    : ['node', 'index.js'];
  const child = spawn(command, args, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONPATH: cwd, ORIGIN: `http://127.0.0.1:${origin.address().port}`, AWS_LAMBDA_HTTP_ENDPOINT: `127.0.0.1:${port}` } });
  processes.push(child);
  let log = ''; for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log += d; });
  const get = async (file, headers) => {
    const r = await fetch(`http://127.0.0.1:${port}/${name}/${file}`, { headers });
    return { status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), text: await r.text() };
  };
  const home = (visitor) => get('me/home.html', { 'x-visitor': visitor });
  for (let n = 0; ; n++) { try { await home('v1'); break; } catch (e) { if (n > 100) throw new Error(`did not start: ${log}`); await sleep(150); } }

  const page = await home('v1');
  assert.equal(page.status, 200, log);
  assert.match(page.type, /^text\/html/);
  assert.equal(page.cache, 'private, no-store');
  assert.match(page.text, /^<h1>Home<\/h1>\s*<aside class="personal"[^>]*>Hello v1, from [\w.]+<\/aside>\s*<p>é \{\{ 7\*7 \}\} <%= 7\*7 %> \{% now 'Y' %\} \$& end<\/p>$/);
  assert.match((await home('<b>x</b>')).text, /Hello &lt;b&gt;x&lt;(\/|&#x2F;)b&gt;/);
  const many = await Promise.all(Array.from({ length: 40 }, async (_, n) => (await home(`v${n}`)).text.includes(`Hello v${n},`)));
  assert.ok(many.every(Boolean), 'a visitor got the response of another');

  const script = await get('app.js', { 'x-group': 'ES-es-b' });
  assert.match(script.type, /javascript/);
  assert.equal(script.cache, 'public, max-age=3600');
  const [line, ...rest] = script.text.split('\n');
  assert.deepEqual(JSON.parse(line.slice('globalThis.__visitor='.length, -1)), { country: 'ES', language: 'es', bucket: 'b' });
  assert.equal(rest.join('\n'), SCRIPT);
}));
