// Runs the workers in a Lambda@Edge function at origin request. It returns the whole response at once.
import { gzipSync } from 'node:zlib';
import { run } from '../lib/route.mjs';

/** Lambda@Edge limit for a response generated at origin request, headers included. */
const LIMIT = 1_048_576;
const HEADER_ROOM = 8_192;

const response = (status, headers, body) => ({
  status: String(status),
  headers: Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, [{ key, value: String(value) }]])),
  ...body,
});

/** The response body. Compresses what CloudFront does not compress, and what does not fit otherwise. */
export function fit(bytes, acceptsGzip, personal) {
  if (bytes.length <= LIMIT - HEADER_ROOM && !(personal && acceptsGzip)) return { headers: {}, body: { body: bytes.toString() } };
  if (!acceptsGzip) throw new Error(`${bytes.length} bytes is over the 1 MB limit of Lambda@Edge`);
  const body = gzipSync(bytes).toString('base64');
  if (body.length > LIMIT - HEADER_ROOM) throw new Error('over the 1 MB limit of Lambda@Edge, even when compressed');
  return { headers: { 'content-encoding': 'gzip' }, body: { body, bodyEncoding: 'base64' } };
}

export const handler = async (event) => {
  const { request } = event.Records[0].cf;
  const headers = new Headers(Object.entries(request.headers).map(([name, [{ value }]]) => [name, value]));
  const background = [];
  try {
    // Lambda@Edge has no environment variables, so the table name is a custom header of the origin.
    const result = await run({ path: request.uri, headers }, { table: request.origin.s3.customHeaders['x-table'][0].value, waitUntil: (work) => background.push(work) });
    const bytes = Buffer.from(await result.arrayBuffer());
    // Lambda@Edge stops when the response is returned, so the visitor waits for this. A Web Function goes on running.
    await Promise.all(background);
    const { headers: encoding, body } = fit(bytes, /gzip/.test(headers.get('x-accept-encoding') ?? ''), /no-store/.test(result.headers.get('cache-control')));
    return response(result.status, { ...Object.fromEntries(result.headers), ...encoding }, body);
  } catch (error) {
    console.error(error.message);
    return response(502, { 'cache-control': 'no-store' }, { body: 'edit failed' });
  }
};
