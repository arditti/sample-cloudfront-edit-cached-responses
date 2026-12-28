import view from '@fastify/view';
import ejs from 'ejs';
import Fastify from 'fastify';

const [host, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000').split(':');
const app = Fastify({ logger: true });
app.register(view, { engine: { ejs }, root: new URL('views', import.meta.url).pathname });

/** The original, from the CloudFront cache. */
async function original(request, name) {
  const response = await fetch(`${process.env.ORIGIN ?? `https://${request.headers['x-base-host']}`}/original/${name}`);
  if (!response.ok) throw new Error(`the original answered ${response.status}`);
  return response.text();
}

// For one visitor: never cached.
app.get('/fastify/me/home.html', async (request, reply) => {
  const [page, greeting] = await Promise.all([
    original(request, 'home.html'), app.view('greeting.ejs', { visitor: request.headers['x-visitor'], framework: 'Fastify' })]);
  return reply.header('cache-control', 'private, no-store').type('text/html; charset=utf-8').send(page.replace('<!--slot-->', () => greeting));
});

// For a group: CloudFront keeps one copy for each.
app.get('/fastify/app.js', async (request, reply) => {
  const [country, language, bucket] = request.headers['x-group'].split('-');
  return reply.header('cache-control', 'public, max-age=3600').type('text/javascript; charset=utf-8')
    .send(`globalThis.__visitor=${JSON.stringify({ country, language, bucket })};\n${await original(request, 'app.js')}`);
});

await app.listen({ port: Number(port), host });
