import { createElement } from 'react';
import { original } from '../../../original';

const Greeting = ({ visitor }) => createElement('aside', { className: 'personal' }, `Hello ${visitor}, from Next.js.`);

// For one visitor: never cached.
export async function GET(request) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const greeting = renderToStaticMarkup(createElement(Greeting, { visitor: request.headers.get('x-visitor') }));
  const page = await original(request, 'home.html');
  return new Response(page.replace('<!--slot-->', () => greeting), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
