import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { html } from 'hono/html';

const [hostname, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000').split(':');
const app = new Hono();

/** The original, from the CloudFront cache. */
async function original(c, name) {
  const response = await fetch(`${process.env.ORIGIN ?? `https://${c.req.header('x-base-host')}`}/original/${name}`);
  if (!response.ok) throw new Error(`the original answered ${response.status}`);
  return response.text();
}

// For one visitor: never cached.
app.get('/hono/me/home.html', async (c) => {
  const greeting = String(await html`<aside class="personal">Hello ${c.req.header('x-visitor')}, from ${'Hono'}.</aside>`);
  const page = await original(c, 'home.html');
  return c.html(page.replace('<!--slot-->', () => greeting), 200, { 'cache-control': 'private, no-store' });
});

// For a group: CloudFront keeps one copy for each.
app.get('/hono/app.js', async (c) => {
  const [country, language, bucket] = c.req.header('x-group').split('-');
  return c.body(`globalThis.__visitor=${JSON.stringify({ country, language, bucket })};\n${await original(c, 'app.js')}`, 200,
    { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' });
});

serve({ fetch: app.fetch, hostname, port: Number(port) });
