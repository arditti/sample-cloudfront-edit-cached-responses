// Requests every demo response of a deployed stack and checks what was changed. Usage: node scripts/check.mjs outputs.json
import { readFileSync, readdirSync } from 'node:fs';

const { Domain: domain } = JSON.parse(readFileSync(process.argv[2], 'utf8')).CachedResponseEditor;
let failed = 0;
const check = async (path, { visitor = 'v1', status = 200, has = [], lacks = [], cache = '' }) => {
  const response = await fetch(`https://${domain}${path}`, { headers: { cookie: `visitor=${visitor}` } });
  const body = await response.text();
  const ok = response.status === status && has.every((t) => body.includes(t)) && !lacks.some((t) => body.includes(t))
    && (response.headers.get('cache-control') ?? '').includes(cache);
  if (!ok) failed++;
  console.log([ok ? 'ok  ' : 'FAIL', response.status, path, visitor, response.headers.get('x-cache'), response.headers.get('x-editor-region') ?? '-'].join(' | '));
};

await check('/original/article.html', { has: ['until the food runs out'], lacks: ['Live score'] });
await check('/', { has: ['Runs in'] });
/** Opens every link of a page, as a visitor would. */
const follow = async (path) => {
  const url = `https://${domain}${path}`;
  const html = (await (await fetch(url)).text()).split('<tbody id="apps"')[0]; // Those apps are optional, and checked below.
  const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, link]) => new URL(link, url));
  await Promise.all(links.filter(({ host }) => host === domain).map((link) => check(link.pathname + link.search, {})));
};
for (const path of ['/', '/original/home.html', '/original/article.html', '/web/me/home.html', '/edge/me/home.html', '/web/links.html', '/edge/links.html', '/shops.html']) await follow(path);
await check('/harbor.svg', { has: ['<svg'] });
await check('/shops.html', { has: ['sdk.js?id=shop1', 'sdk.js?id=shop2'] });
for (const editor of ['web', 'edge']) {
  await check(`/${editor}/article.html`, { has: ['Live score: Home 2, Away 1', 'New bridge', 'Thank you for subscribing', 'until the food runs out'], lacks: ['Subscribe to continue'], cache: 's-maxage=60' });
  await check(`/${editor}/article.html`, { visitor: 'v2', has: ['Subscribe to continue'], lacks: ['Thank you for subscribing'] });
  await check(`/${editor}/links.html`, { has: ['href="/web/article.html"', 'href="/shops.html"', 'src="/harbor.svg"', 'https://aws.amazon.com/cloudfront/'], lacks: ['old.example.com'] });
  await check(`/${editor}/me/spa.html`, { has: ['__bootstrap={"name":"Alejandro","city":"Madrid"}'], cache: 'no-store' });
  await check(`/${editor}/me/spa.html`, { visitor: 'nobody', has: ['No data in the page'], lacks: ['__bootstrap={'] });
  await check(`/${editor}/app.js`, { has: ['globalThis.__visitor={"country":', "getElementById('edition')"], lacks: ['ZZ'] });
  await check(`/${editor}/sdk.js?id=shop1`, { has: ['"name":"Shop 1"', 'currentScript'], lacks: ['Shop 2', 'ZZ'] });
  await check(`/${editor}/sdk.js?id=shop2`, { has: ['"name":"Shop 2"'], lacks: ['Shop 1'] });
  await check(`/${editor}/sdk.js?id=unknown`, { status: 404 });
  await check(`/${editor}/me/home.html`, { visitor: 'nobody', has: ['Hello reader'] });
  await check(`/${editor}/home.html`, { status: 404 }); // A personal response is not available on the cached path.
  // Two visitors ask for the same address at the same time. Neither may ever get the other's response.
  await Promise.all(Array.from({ length: 10 }, () => [
    check(`/${editor}/me/home.html`, { has: ['Hello Alejandro. News from Madrid.'], lacks: ['Mary'], cache: 'no-store' }),
    check(`/${editor}/me/home.html`, { visitor: 'v2', has: ['Hello Mary. News from Dublin.'], lacks: ['Alejandro'], cache: 'no-store' }),
  ]).flat());
}
// The apps in frameworks/, if they are deployed.
const names = readdirSync(new URL('../frameworks', import.meta.url));
if ((await fetch(`https://${domain}/${names[0]}/app.js`)).ok) {
  await Promise.all(names.flatMap((name) => [
    follow(`/${name}/me/home.html`),
    check(`/${name}/app.js`, { has: ['globalThis.__visitor=', "getElementById('edition')"], cache: 'max-age=3600' }),
    ...['v1', 'v2'].flatMap((visitor) => Array.from({ length: 5 }, () =>
      check(`/${name}/me/home.html`, { visitor, has: [`Hello ${visitor}, from`, 'telescopes'], lacks: [visitor === 'v1' ? 'Hello v2' : 'Hello v1'], cache: 'no-store' }))),
  ]));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exitCode = failed ? 1 : 0;
