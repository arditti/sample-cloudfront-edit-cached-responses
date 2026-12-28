import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import Greeting from '../../../Greeting.astro';
import { original } from '../../../original.js';

const container = await AstroContainer.create();

// For one visitor: never cached.
export async function GET({ request }) {
  const [page, greeting] = await Promise.all([
    original(request, 'home.html'), container.renderToString(Greeting, { props: { visitor: request.headers.get('x-visitor') } })]);
  return new Response(page.replace('<!--slot-->', () => greeting), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
