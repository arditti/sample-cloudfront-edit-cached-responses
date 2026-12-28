// A script for a group: country, language and A/B test, in a line before the script. The group is for example `US-en-a`.
import { json, prepend } from '../src/lib/encode.mjs';

export default {
  async fetch(request) {
    const [country, language, bucket] = request.headers.get('x-group').split('-');
    const script = await fetch(new URL('/original/app.js', request.url));
    if (!script.ok) throw new Error('no script');

    return new Response(prepend(`globalThis.__visitor=${json({ country, language, bucket })};\n`, script.body), {
      headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600', 'cache-tag': 'app.js' },
    });
  },
};
