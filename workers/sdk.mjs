// A script that you provide to other companies: `/web/sdk.js?id=shop1`. The settings of the customer go before the script.
// The group is the country and the customer, for example `US-shop1`. The CloudFront Function has already refused unknown customers.
import { json, prepend } from '../src/lib/encode.mjs';

export default {
  async fetch(request, env) {
    const [country, customer] = request.headers.get('x-group').split('-');
    const [script, site] = await Promise.all([fetch(new URL('/original/sdk.js', request.url)), env.DATA.get(`site-${customer}`)]);
    if (!script.ok || !site) throw new Error(`no script or no settings for ${customer}`);

    return new Response(prepend(`globalThis.__sdk=${json({ ...site.settings, country })};\n`, script.body), {
      headers: {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=60, stale-if-error=86400',
        'cache-tag': `sdk.js,site-${customer}`, // Invalidate `#site-shop1` when the settings of shop1 change.
      },
    });
  },
};
