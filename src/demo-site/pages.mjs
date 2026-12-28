// The pages of the demo, a small newspaper. The style tints what the editor inserted, so that you can see it. It is part of the original: cached, and the same for everyone.

/** Where a worker inserts. The comment is for editors that replace text instead of using a selector. */
const SLOT = '<div id="slot"><!--slot--></div>';

const STYLE = `
:root {
  --paper: #fdfdfb; --ink: #16191f; --soft: #525a66; --line: #d3d7dc; --new: #ffe9c7; --new-ink: #7a3a00;
  --head: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; --text: Charter, "Bitstream Charter", Cambria, Georgia, serif; --label: system-ui, sans-serif;
}
html, body { overflow-x: clip }
body { margin: 0; background: var(--paper); color: var(--ink); font: 1.125rem/1.6 var(--text) }
header, main { max-width: 62rem; margin: 0 auto; padding: 0 1.25rem }
header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .25rem 1.5rem; padding-top: 1.5rem; padding-bottom: .75rem }
header a { color: inherit; text-decoration: none; font: 700 1.75rem/1.1 var(--head) }
#edition { margin: 0; font: .875rem/1.4 var(--label); color: var(--soft) }
#edition.new { color: var(--new-ink) }
main { border-top: 3px solid var(--ink); padding-top: 1.5rem; padding-bottom: 4rem }
h1, h2 { font-family: var(--head); text-wrap: balance; overflow-wrap: break-word; min-width: 0; margin: 0 }
h1 { font-size: clamp(2.25rem, 7vw, 4rem); line-height: 1.05; letter-spacing: -.02em; max-width: 14em }
h2 { font-size: 1.5rem; line-height: 1.2 }
p { margin: 0 0 1.1rem; max-width: 36em }
a { color: inherit; text-underline-offset: .15em }
a:active { color: var(--new-ink) }
a:focus-visible { outline: 3px solid var(--new-ink); outline-offset: 3px }
.lede { font-size: 1.3rem; line-height: 1.45; margin-top: 1rem; color: var(--soft) }
.live, .member, .paywall, .personal, #edition.new { background: var(--new); border-radius: 4px; padding: .75rem 1rem }
.live, .member, .paywall, .personal { margin: 0 0 1.25rem; max-width: none }
#edition.new { padding: .25rem .6rem }
.live::before, .member::before, .paywall::before, .personal::before { display: block; font: 600 .875rem/1.4 var(--label); color: var(--new-ink); margin-bottom: .25rem }
.live::before { content: "Inserted for everyone, new every minute" }
.member::before, .paywall::before { content: "Inserted for your group" }
.personal::before { content: "Inserted for you, never cached" }
.live p { font: 700 1.5rem/1.25 var(--head); margin: 0 0 .4rem }
.live ul { margin: 0; padding-left: 1.1rem }
.member, .paywall, .personal { font: 700 1.3rem/1.35 var(--head) }
.story { border-top: 1px solid var(--line); padding: 1.1rem 0 .1rem }
.story p { margin-top: .35rem }
@media (min-width: 56rem) {
  .article { display: grid; grid-template-columns: minmax(0, 36em) minmax(0, 1fr); column-gap: 3rem; align-items: start }
  .article > * { grid-column: 1 }
  .article > h1 { grid-column: 1 / -1 }
  .article > .live { grid-column: 2; grid-row: 2 / span 5; margin-top: 1rem }
}
`;
/** `up` leads from the page to the folder that holds the other files, because a personal page is one folder deeper. */
const page = (title, up, content) => Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,">
<meta name="description" content="A demo newspaper that shows which parts of a cached response were changed at the edge.">
<title>${title}</title><style>${STYLE}</style></head>
<body><header><a href="/">The Daily Example</a><p id="edition">Original, the same for everyone</p></header>
${content}
<script src="${up}app.js"></script></body></html>
`);

export const article = page('The night market returns to the harbor', '', `<main class="article"><h1>The night market returns to the harbor</h1>
<p class="lede">After two summers away, the stalls are back along the water every Friday until October.</p>
${SLOT}
<p>By six in the evening the first grills were lit. By seven there was a line at the dumpling stall that reached the ferry steps, and nobody in it seemed to mind.</p>
<p>The market closed when work began on the harbor wall. The traders moved to a parking lot on the other side of town, where the rent was lower and the wind was worse.</p>
<p>“People kept asking when we were going back,” said Nikki Wolf, who sells flatbread from a converted horse trailer. “I started to answer before they had finished the question.”</p>
<p>The new wall is wider than the old one, which leaves room for forty stalls instead of twenty-five. There are lights along the railing and, for the first time, somewhere to sit down.</p>
<p>The last ferry leaves at eleven. The market stays open until the food runs out.</p>
</main>`);

export const home = page('The Daily Example', '../', `<main><h1>Good to see you</h1>
<p class="lede">Today in the harbor, the hills and everywhere between.</p>
${SLOT}
<div class="story"><h2><a href="/web/article.html">The night market returns to the harbor</a></h2><p>After two summers away, the stalls are back along the water.</p></div>
<div class="story"><h2>The library that lends out telescopes</h2><p>There are nine of them, and a waiting list for clear nights.</p></div>
<div class="story"><h2>A school choir fills the old power station</h2><p>The turbine hall turns out to have a very good echo.</p></div>
</main>`);

/** The editor puts a line with `globalThis.__visitor` in front of this. */
export const script = Buffer.from(`const { country, language, bucket } = globalThis.__visitor ?? {};
if (country) {
  const edition = document.getElementById('edition');
  edition.textContent = \`Script changed for: \${country}, \${language}, test \${bucket}\`;
  edition.className = 'new';
}
`);

/** The editor puts a line with `globalThis.__sdk` in front of this: the settings of the customer and the country of the visitor. */
export const sdk = Buffer.from(`{
  const { name = 'no customer', color = '#525a66', greeting = 'Original SDK, without settings', country = '-' } = globalThis.__sdk ?? {};
  const widget = document.createElement('div');
  widget.style.cssText = 'color:#fff;border-radius:8px;padding:1rem 1.25rem;font:1.125rem/1.5 system-ui,sans-serif;background:' + color;
  widget.textContent = greeting + ' (' + name + ', visitor in ' + country + ')';
  document.currentScript.after(widget);
}
`);

/** Stands for the sites of two customers. Each uses the same script tag with its own ID. */
export const shops = Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,">
<meta name="description" content="Two customers of one SDK. Each gets the same script with its own settings in front.">
<title>One SDK, two customers</title><style>${STYLE}</style></head>
<body><main><h1>One SDK, two customers</h1>
<p class="lede">Both use the same cached script. The settings in front of it are inserted at the edge.</p>
<div class="story"><h2>shop1</h2><p>&lt;script src="/web/sdk.js?id=shop1"&gt;</p><script src="/web/sdk.js?id=shop1"></script></div>
<div class="story"><h2>shop2</h2><p>&lt;script src="/web/sdk.js?id=shop2"&gt;</p><script src="/web/sdk.js?id=shop2"></script></div>
</main></body></html>
`);

/** A page that still points to the address the site had before. The style tints what points to this site. */
export const links = page('A page from the old site', '', `<style>main a[href^="/"] { background: var(--new) } img[src^="/"] { outline: 6px solid var(--new) } img { max-width: 100%; height: auto; margin-top: 1rem }</style>
<main><h1>A page from the old site</h1>
<p class="lede">It was written for another address, which no longer exists. Everything tinted was changed at the edge.</p>
<p>Read about <a href="https://old.example.com/web/article.html">the night market</a>, or see <a href="https://old.example.com/shops.html">two shops</a>.
This link to <a href="https://aws.amazon.com/cloudfront/">another site</a> stays as it is.</p>
<img src="https://old.example.com/harbor.svg" alt="The harbor at night, with a row of lamps above the water" width="640" height="240">
</main>`);

export const harbor = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240"><rect width="640" height="240" fill="#14224a"/><circle cx="540" cy="52" r="22" fill="#fdf3d8"/>
<path d="M0 150h640v90H0z" fill="#0c1733"/><path d="M0 138h640v12H0z" fill="#3a4568"/>${Array.from({ length: 8 }, (_, i) => `<g transform="translate(${40 + i * 80})"><path d="M-1 90h2v48h-2z" fill="#8796ad"/><circle cy="88" r="7" fill="#ffc46b"/><path d="M-3 158h6v44h-6z" fill="#ffc46b" opacity=".35"/></g>`).join('')}</svg>`);

/** An app that draws itself in the browser. With data in the page it can do that at once. Without, it would have to ask an API first. */
export const spa = Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,">
<meta name="description" content="An app in the browser that gets its first data with the page."><title>My account</title><style>${STYLE}</style></head>
<body><main><h1>My account</h1><div id="root">Loading</div></main>
<script>
{
  const data = globalThis.__bootstrap;
  const root = document.getElementById('root');
  root.textContent = data ? data.name + ', ' + data.city : 'No data in the page. The app would now ask an API.';
  if (data) root.className = 'personal';
}
</script></body></html>
`);

/** The columns of the start page: the file, its name, and who the change is for. */
const DEMOS = [
  ['article.html', 'Article', 'Everyone, group'],
  ['me/home.html', 'Front page', 'Visitor'],
  ['me/spa.html', 'App data', 'Visitor'],
  ['links.html', 'Old links', 'Everyone'],
  ['app.js', 'Script', 'Country, language, test group'],
  ['sdk.js?id=shop1', 'SDK script', 'Customer, country'],
  ['shops.html', 'SDK on two sites', 'Customer, country'],
];
const APPS = { express: 'Express', fastify: 'Fastify', hono: 'Hono', nextjs: 'Next.js', astro: 'Astro', flask: 'Flask', fastapi: 'FastAPI', django: 'Django' };
const row = (name, address) => `<tr><th scope="row">${name}</th>${DEMOS.map(([file, title]) => {
  const href = address(file);
  return href ? `<td><a href="${href}" aria-label="Open ${title}, ${name}">Open</a></td>` : '<td>Not built</td>';
}).join('')}</tr>`;
const editor = (path) => (file) => file === 'shops.html' ? path === 'web' && '/shops.html' : `/${path}/${file}`;

/** The start page, with a link to every demo. Its script sets the cookie that the demo takes the visitor from. */
export const index = (frameworks) => Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,">
<meta name="description" content="Demos of cached pages and scripts that are changed at the edge.">
<title>Change cached responses at the edge</title><style>
body { margin: 0 auto; max-width: 70rem; padding: 1.5rem 1.25rem 3rem; background: #fff; color: #16191f; font: 1rem/1.45 system-ui, sans-serif; accent-color: #7a3a00 }
h1 { font-size: 1.375rem; line-height: 1.25; margin: 0 0 .35rem }
p { margin: 0; max-width: 44rem }
mark { background: #ffe9c7; color: inherit; padding: 0 .2em }
fieldset { display: flex; flex-wrap: wrap; column-gap: 1.5rem; border: 0; margin: 1.25rem 0 1rem; padding: 0 }
legend { float: left; font-weight: 600; padding: .5rem 0 }
label { padding: .5rem 0; cursor: pointer }
input { margin: 0 .4rem 0 0 }
.wide { overflow-x: auto }
table { border-collapse: separate; border-spacing: 2px; width: 100%; min-width: 56rem }
th, td { padding: 0; text-align: left; vertical-align: bottom }
th { font-weight: 600; padding: .4rem .6rem }
thead tr + tr > * { font-weight: 400; font-size: .875rem; line-height: 1.3; vertical-align: top; padding-top: 0 }
tr > :first-child { position: sticky; left: 0; background: #fff; padding-left: 0; white-space: nowrap }
td { background: #f5f6f7; color: #525a66; padding: .4rem .6rem; white-space: nowrap }
td:has(a) { padding: 0 }
td a { display: block; padding: .4rem .6rem; background: #ffe9c7; color: #16191f; text-underline-offset: .15em }
td a:hover { background: #ffd798 }
.original a { background: #fff; box-shadow: inset 0 0 0 1px #8a929c }
.original a:hover { background: #eceef0 }
#apps::before { content: ""; display: block; height: .75rem }
.notes { margin-top: 1rem }
:focus-visible { outline: 3px solid #7a3a00; outline-offset: -3px }
input:focus-visible { outline-offset: 2px }
</style></head>
<body><main><h1>Change cached responses at the edge</h1>
<p>Welcome. CloudFront caches the originals. The <mark>tinted</mark> versions are changed on the way to the visitor you choose.</p>
<fieldset><legend>Visitor</legend>
<label><input type="radio" name="visitor" value="v1">Alejandro, subscriber</label>
<label><input type="radio" name="visitor" value="v2">Mary, free reader</label>
<label><input type="radio" name="visitor" value="">Someone new</label></fieldset>
<div class="wide" tabindex="0" role="region" aria-label="All demos"><table>
<thead><tr><th scope="col">Runs in</th>${DEMOS.map(([, title]) => `<th scope="col">${title}</th>`).join('')}</tr>
<tr><th scope="row">Changed for</th>${DEMOS.map(([, , who]) => `<th>${who}</th>`).join('')}</tr></thead>
<tbody class="original">${row('Original', (file) => file !== 'shops.html' && `/original/${file.replace(/^me\/|\?.*/g, '')}`)}</tbody>
<tbody>${row('Web Function', editor('web'))}
${row('Lambda@Edge', editor('edge'))}</tbody>
${frameworks ? `<tbody id="apps">${Object.entries(APPS).map(([path, name]) => row(name, (file) => ['me/home.html', 'app.js'].includes(file) && `/${path}/${file}`)).join('\n')}</tbody>` : ''}
</table></div>
<p class="notes">Not built: possible, but not part of this demo.</p>
</main>
<script>
{
  const now = document.cookie.match(/(?:^|; )visitor=(v[12])(?:;|$)/)?.[1] ?? '';
  for (const input of document.querySelectorAll('input')) {
    input.checked = input.value === now;
    input.onchange = () => { document.cookie = 'visitor=' + input.value + '; path=/; secure; samesite=lax'; };
  }
}
</script></body></html>
`);
