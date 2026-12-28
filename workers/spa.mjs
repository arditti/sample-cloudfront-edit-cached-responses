// The shell of an app that runs in the browser, with the first data of one visitor in it. The app can draw itself without a second request.
import { json } from '../src/lib/encode.mjs';

export default {
  async fetch(request, env) {
    const visitor = env.DATA.get(`visitor-${request.headers.get('x-visitor')}`).catch(() => null);
    const shell = await fetch(new URL('/original/spa.html', request.url));
    if (!shell.ok) throw new Error('no page');

    return new HTMLRewriter()
      .on('head', {
        async element(head) {
          const data = await visitor;
          // Without data the app starts as usual and asks for it itself.
          if (data) head.append(`<script>globalThis.__bootstrap=${json({ name: data.name, city: data.city })}</script>`, { html: true });
        },
      })
      .transform(new Response(shell.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } }));
  },
};
