// The same page for everyone, with the links and images of an old address changed to this site.
const OLD = 'https://old.example.com/', NEW = '/';

const change = (attribute) => ({
  element(element) {
    const value = element.getAttribute(attribute);
    if (value.startsWith(OLD)) element.setAttribute(attribute, NEW + value.slice(OLD.length));
  },
});

export default {
  async fetch(request) {
    const page = await fetch(new URL('/original/links.html', request.url));
    if (!page.ok) throw new Error('no page');

    return new HTMLRewriter()
      .on('a[href]', change('href'))
      .on('img[src]', change('src'))
      .transform(new Response(page.body, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=86400', 'cache-tag': 'links.html' },
      }));
  },
};
