// A page for one visitor: a greeting. Never cached. The start of the page is sent while the visitor's data is still on its way.
export default {
  async fetch(request, env) {
    const visitor = env.DATA.get(`visitor-${request.headers.get('x-visitor')}`).catch(() => null);
    const page = await fetch(new URL('/original/home.html', request.url));
    if (!page.ok) throw new Error('no page');

    return new HTMLRewriter()
      .on('#slot', {
        async element(slot) {
          const { name = 'reader', city = 'your area' } = (await visitor) ?? {};
          slot.setAttribute('class', 'personal');
          slot.setInnerContent(`Hello ${name}. News from ${city}.`); // Encoded, because it is not marked as HTML.
        },
      })
      .transform(new Response(page.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } }));
  },
};
