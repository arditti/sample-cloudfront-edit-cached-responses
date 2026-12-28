// Runs the workers in a Lambda Web Function: an HTTP server that streams.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { constants, createGzip } from 'node:zlib';
import { run } from '../lib/route.mjs';

const [host, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000').split(':');

createServer(async (req, res) => {
  try {
    const headers = new Headers(Object.entries(req.headers).filter(([, value]) => typeof value === 'string'));
    const response = await run({ path: new URL(req.url, 'http://x').pathname, headers }, { table: process.env.TABLE });
    // CloudFront compresses what it may cache. It does not compress when caching is disabled.
    const compress = response.ok && /no-store/.test(response.headers.get('cache-control')) && /gzip/.test(headers.get('x-accept-encoding') ?? '');
    res.writeHead(response.status, { ...Object.fromEntries(response.headers), ...(compress && { 'content-encoding': 'gzip' }) });
    // Without the flush, gzip keeps the start of the page back until much more of it has arrived.
    await pipeline(Readable.fromWeb(response.body), ...(compress ? [createGzip({ flush: constants.Z_SYNC_FLUSH })] : []), res);
  } catch (error) {
    console.error(error.message);
    if (res.headersSent) res.destroy();
    else res.writeHead(502, { 'cache-control': 'no-store' }).end('edit failed');
  }
}).listen(Number(port), host);
