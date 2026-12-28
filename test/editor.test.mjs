import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fit, handler } from '../src/edge-editor/index.mjs';
import { html, json } from '../src/lib/encode.mjs';
import { HOME_REGION, REPLICA_REGIONS, nearestTable } from '../src/lib/regions.mjs';
import { run } from '../src/lib/route.mjs';

const host = 'd111111abcdef8.cloudfront.net';
const items = {
  live: { score: '2-1', headlines: ['<One>'] }, 'visitor-v1': { name: '<Ana>', city: 'Lyon' }, 'visitor-v2': { name: 'Bo', city: 'Rome' },
  'site-shop1': { settings: { color: 'red</script>', country: 'XX' } },
};
const data = { get: async (id) => items[id] ?? null };
const PAGE = '<h1>Title</h1><div id="slot"><!--slot--></div><p>end</p>';
const serve = (t, { body = PAGE, status = 200 } = {}) => t.mock.method(globalThis, 'fetch', async () => new Response(body, { status, headers: { 'content-type': 'text/html' } }));
const get = async (path, headers, options) => {
  const response = await run({ path, headers: new Headers({ 'x-base-host': host, ...headers }) }, { data, ...options });
  return { status: response.status, headers: response.headers, text: await response.text() };
};

test('asks only its own distribution for the original', async (t) => {
  const { mock } = serve(t);
  await get('/web/article.html', { 'x-group': 'free' });
  assert.equal(String(mock.calls[0].arguments[0]), `https://${host}/original/article.html`);
  await assert.rejects(get('/web/article.html', { 'x-base-host': 'example.com' }), /host/);
});

test('an article differs by group, is cacheable, and is tagged with what it was made from', async (t) => {
  serve(t);
  const free = await get('/web/article.html', { 'x-group': 'free' }), subscriber = await get('/web/article.html', { 'x-group': 'subscriber' });
  assert.match(free.text, /^<h1>Title<\/h1><section class="live">.*2-1.*&lt;One&gt;.*\n<p class="paywall">.*<\/p><p>end<\/p>$/);
  assert.match(subscriber.text, /Thank you/);
  assert.match(free.headers.get('cache-control'), /s-maxage=60/);
  assert.equal(free.headers.get('cache-tag'), 'article.html,live');
});

test('a shared path never sees the visitor, and a personal response is never cacheable', async (t) => {
  serve(t);
  let seen;
  const routes = {
    'a.html': { fetch: (request) => { seen = [...request.headers.keys()]; return new Response(''); } },
    'me/b.html': { fetch: () => new Response('', { headers: { 'cache-control': 'public, max-age=60' } }) },
  };
  await get('/web/a.html', { 'x-group': 'free', 'x-visitor': 'v1', cookie: 'visitor=v1', 'cloudfront-viewer-country': 'ES' }, { routes });
  assert.deepEqual(seen, ['x-base-host', 'x-group']);
  assert.equal((await get('/web/me/b.html', {}, { routes })).headers.get('cache-control'), 'private, no-store');
});

test('300 simultaneous visitors with slow data each get their own response', async (t) => {
  serve(t);
  const slow = { get: async (id) => { await sleep(Math.random() * 50); return { name: id, city: 'X' }; } };
  const texts = await Promise.all(Array.from({ length: 300 }, async (_, i) => (await get('/web/me/home.html', { 'x-visitor': `n${i}` }, { data: slow })).text));
  texts.forEach((text, i) => assert.equal(text, `<h1>Title</h1><div id="slot" class="personal">Hello visitor-n${i}. News from X.</div><p>end</p>`));
});

test('the start of a personal page does not wait for the data', async (t) => {
  serve(t);
  let release;
  const slow = { get: () => new Promise((resolve) => { release = () => resolve({ name: '<Ana>' }); }) };
  const reader = (await run({ path: '/web/me/home.html', headers: new Headers({ 'x-base-host': host, 'x-visitor': 'v1' }) }, { data: slow })).body.getReader();
  assert.match(Buffer.from((await reader.read()).value).toString(), /<h1>Title/);
  release();
  let rest = ''; for (let r; !(r = await reader.read()).done;) rest += Buffer.from(r.value);
  assert.match(rest, /Hello &lt;Ana&gt;/);
});

test('without data a page goes out without its greeting, but an article or an SDK does not go out', async (t) => {
  serve(t);
  const none = { get: async () => null }, broken = { get: async () => { throw new Error('no data'); } };
  for (const missing of [none, broken]) {
    assert.match((await get('/web/me/home.html', { 'x-visitor': 'v1' }, { data: missing })).text, /Hello reader/);
    await assert.rejects(get('/web/article.html', { 'x-group': 'free' }, { data: missing }));
    await assert.rejects(get('/web/sdk.js', { 'x-group': 'ES-shop1' }, { data: missing }));
  }
});

test('scripts get their line, encoded, before the first byte', async (t) => {
  serve(t, { body: 'run();' });
  assert.equal((await get('/web/app.js', { 'x-group': 'ES-es-b' })).text, 'globalThis.__visitor={"country":"ES","language":"es","bucket":"b"};\nrun();');
  const sdk = await get('/web/sdk.js', { 'x-group': 'ES-shop1' });
  assert.equal(sdk.text, 'globalThis.__sdk={"color":"red\\u003c/script>","country":"ES"};\nrun();');
  assert.equal(sdk.headers.get('cache-tag'), 'sdk.js,site-shop1');
});

test('links of the old address change, and others do not', async (t) => {
  serve(t, { body: '<a href="https://old.example.com/a?b=1">1</a><a href="https://old.example.com.evil.example/">2</a><img src="https://old.example.com/i.png"><a>3</a>' });
  assert.equal((await get('/web/links.html', { 'x-group': 'all' })).text,
    '<a href="/a?b=1">1</a><a href="https://old.example.com.evil.example/">2</a><img src="/i.png"><a>3</a>');
});

test('an app shell gets the data of the visitor, encoded, or starts without', async (t) => {
  serve(t, { body: '<head></head><div id="root"></div>' });
  const own = { get: async () => ({ name: '</script><b>', city: 'Lyon', group: 'internal' }) };
  assert.equal((await get('/web/me/spa.html', { 'x-visitor': 'v1' }, { data: own })).text,
    '<head><script>globalThis.__bootstrap={"name":"\\u003c/script>\\u003cb>","city":"Lyon"}</script></head><div id="root"></div>');
  assert.equal((await get('/web/me/spa.html', { 'x-visitor': 'v9' })).text, '<head></head><div id="root"></div>');
});

test('background work gets to the adapter, and its failure does not fail the response', async (t) => {
  t.mock.method(console, 'error', () => {});
  const work = [], done = [];
  const routes = { 'a.html': { fetch: (request, env, ctx) => { ctx.waitUntil(sleep(5).then(() => done.push(1))); ctx.waitUntil(Promise.reject(new Error('lost'))); return new Response('sent'); } } };
  assert.equal((await get('/web/a.html', {}, { routes, waitUntil: (p) => work.push(p) })).text, 'sent');
  assert.equal(done.length, 0);
  await Promise.all(work);
  assert.equal(done.length, 1);
});

test('a file is only available on its own path, and a failed original is an error', async (t) => {
  for (const path of ['/web/home.html', '/web/me/article.html', '/web/other.html', '/web/constructor', '/web/me/x/home.html']) assert.equal((await get(path)).status, 404, path);
  serve(t, { status: 503 });
  for (const path of ['/web/article.html', '/web/app.js', '/web/me/home.html']) await assert.rejects(get(path, { 'x-group': 'US-en-a' }), path);
});

test('Lambda@Edge answers with the same response, and compresses what is too large', async (t) => {
  serve(t);
  t.mock.method(console, 'error', () => {});
  const header = (key, value) => [{ key, value }];
  const result = await handler({ Records: [{ cf: { request: {
    uri: '/edge/app.js', headers: { 'x-base-host': header('x-base-host', host), 'x-group': header('x-group', 'US-en-a') }, origin: { s3: { customHeaders: { 'x-table': header('x-table', 'none') } } },
  } } }] });
  assert.equal(result.status, '200');
  assert.match(result.body, /^globalThis.__visitor=/);
  assert.equal(result.headers['cache-tag'][0].value, 'app.js');
  const large = Buffer.alloc(1_500_000, 'a');
  assert.equal(fit(large, true, false).headers['content-encoding'], 'gzip');
  assert.throws(() => fit(large, false, false), /1 MB/);
});

test('encoding', () => {
  assert.equal(String(html`<b>${'<i>'}</b>${[html`<i>a</i>`, '&']}`), '<b>&lt;i&gt;</b><i>a</i>&amp;');
  assert.equal(json({ a: '</script>' }), '{"a":"\\u003c/script>"}');
});

test('every Region reads from a Region that has the table', () => {
  for (const region of ['us-east-2', 'us-west-1', 'eu-central-1', 'ap-south-1', 'sa-east-1', 'xx-new-1', ...REPLICA_REGIONS]) {
    assert.ok([HOME_REGION, ...REPLICA_REGIONS].includes(nearestTable(region)), region);
  }
});
