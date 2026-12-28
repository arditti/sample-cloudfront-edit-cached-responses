// A page for a group: a live score for everyone, and a paywall for visitors without a subscription. CloudFront keeps one copy for each group.
import { html } from '../src/lib/encode.mjs';

export default {
  async fetch(request, env) {
    const [page, live] = await Promise.all([fetch(new URL('/original/article.html', request.url)), env.DATA.get('live')]);
    // Without the data there is no page: the article must not go out without the paywall. CloudFront keeps sending the last good copy.
    if (!page.ok || !live) throw new Error('no article or no live data');

    const news = html`<section class="live"><p>Live score: ${live.score}</p><ul>${live.headlines.map((h) => html`<li>${h}</li>`)}</ul></section>`;
    const message = request.headers.get('x-group') === 'subscriber'
      ? html`<p class="member">Thank you for subscribing.</p>`
      : html`<p class="paywall">Subscribe to continue reading.</p>`;

    return new HTMLRewriter()
      .on('#slot', { element(slot) { slot.replace(`${news}\n${message}`, { html: true }); } })
      .transform(new Response(page.body, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=60, stale-if-error=86400',
          'cache-tag': 'article.html,live', // What this copy was made from.
        },
      }));
  },
};
