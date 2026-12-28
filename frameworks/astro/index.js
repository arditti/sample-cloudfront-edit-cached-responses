// The server of Astro reads its own variables for the address.
const [host, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000').split(':');
process.env.HOST = host;
process.env.PORT = port;
import('./dist/server/entry.mjs');
