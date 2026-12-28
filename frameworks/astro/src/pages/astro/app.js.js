import { original } from '../../original.js';

// For a group: CloudFront keeps one copy for each.
export async function GET({ request }) {
  const [country, language, bucket] = request.headers.get('x-group').split('-');
  return new Response(`globalThis.__visitor=${JSON.stringify({ country, language, bucket })};\n${await original(request, 'app.js')}`,
    { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
