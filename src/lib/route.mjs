// Finds the worker for a path and runs it. Both adapters use this.
import app from '../../workers/app.mjs';
import article from '../../workers/article.mjs';
import home from '../../workers/home.mjs';
import links from '../../workers/links.mjs';
import sdk from '../../workers/sdk.mjs';
import spa from '../../workers/spa.mjs';
import { dataBinding } from './data.mjs';
import { HTMLRewriter } from './html-rewriter.mjs';

// Workers expect this class to be there.
globalThis.HTMLRewriter ??= HTMLRewriter;

// Shared responses are cached for a group. Personal ones are served from `/me/`, which CloudFront does not cache.
export const workers = { 'article.html': article, 'links.html': links, 'app.js': app, 'sdk.js': sdk, 'me/home.html': home, 'me/spa.html': spa };

/**
 * @param path for example `/web/me/home.html`
 * @param headers of the visitor and those that the CloudFront Function added
 * @param waitUntil what to do with work that goes on after the response
 */
export async function run({ path, method = 'GET', headers }, { table, data = dataBinding(table), routes = workers, waitUntil = () => {} }) {
  const host = headers.get('x-base-host') ?? '';
  if (!/^[a-z0-9]+\.cloudfront\.net$/.test(host)) throw new Error('unexpected host');
  const name = path.replace(/^\/[^/]+\//, ''), personal = name.startsWith('me/');
  if (!Object.hasOwn(routes, name)) return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  // A shared copy may depend on the group only, so a worker for one does not see anything else about the visitor.
  if (!personal) for (const name of ['x-visitor', 'cookie', 'authorization', 'cloudfront-viewer-country']) headers.delete(name);
  const response = await routes[name].fetch(new Request(`https://${host}${path}`, { method, headers }), { DATA: data }, {
    waitUntil: (work) => waitUntil(Promise.resolve(work).catch((error) => console.error(`background work failed: ${error.message}`))),
  });
  if (personal) response.headers.set('cache-control', 'private, no-store');
  response.headers.set('x-editor-region', process.env.AWS_REGION ?? 'local');
  return response;
}
