// A stand-in for your own site: the original responses, without any changes. They can be cached for a long time.
import { createServer } from 'node:http';
import { article, harbor, home, index, links, script, sdk, shops, spa } from './pages.mjs';

const [host, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3001').split(':');
const files = {
  'index.html': { type: 'text/html; charset=utf-8', body: index(process.env.FRAMEWORKS), maxAge: 60 },
  'article.html': { type: 'text/html; charset=utf-8', body: article },
  'home.html': { type: 'text/html; charset=utf-8', body: home },
  'links.html': { type: 'text/html; charset=utf-8', body: links },
  'harbor.svg': { type: 'image/svg+xml', body: harbor },
  'spa.html': { type: 'text/html; charset=utf-8', body: spa },
  'shops.html': { type: 'text/html; charset=utf-8', body: shops },
  'app.js': { type: 'text/javascript; charset=utf-8', body: script },
  'sdk.js': { type: 'text/javascript; charset=utf-8', body: sdk },
};

createServer((req, res) => {
  const name = new URL(req.url, 'http://x').pathname.replace(/^\/(original\/)?/, '') || 'index.html';
  if (!Object.hasOwn(files, name)) return res.writeHead(404, { 'cache-control': 'no-store' }).end();
  const { type, body, maxAge = 86400 } = files[name];
  res.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': `public, max-age=${maxAge}`, 'cache-tag': name }).end(body);
}).listen(Number(port), host);
