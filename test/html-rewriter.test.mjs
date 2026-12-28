// What workers expect of `HTMLRewriter`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { HTMLRewriter } from '../src/lib/html-rewriter.mjs';

const P = '<p id="a" class="x">hi</p>', html = { html: true };
const on = (selector, handlers, input = P) => new HTMLRewriter().on(selector, handlers).transform(new Response(input)).text();

const elements = {
  'before, after': [(e) => { e.before('<i>', html); e.after('<b>', html); }, `<i>${P}<b>`],
  'prepend, append, encoded': [(e) => { e.prepend('1'); e.append('<2>'); }, '<p id="a" class="x">1hi&lt;2&gt;</p>'],
  replace: [(e) => { e.replace('R'); }, 'R'],
  setInnerContent: [(e) => { e.setInnerContent('A'); }, '<p id="a" class="x">A</p>'],
  'content that is not a string': [(e) => { e.setInnerContent(7); }, '<p id="a" class="x">7</p>'],
  remove: [(e) => { e.remove(); }, ''],
  removeAndKeepContent: [(e) => { e.removeAndKeepContent(); }, 'hi'],
  attributes: [(e) => { e.setAttribute('y', [...e.attributes].join() + e.getAttribute('id') + e.hasAttribute('z')); e.removeAttribute('id'); e.removeAttribute('class'); }, '<p y="id,a,class,xafalse">hi</p>'],
  onEndTag: [(e) => { e.onEndTag((tag) => { tag.before('!'); }); }, '<p id="a" class="x">hi!</p>'],
  'async handler': [async (e) => { await sleep(5); e.append('later'); }, '<p id="a" class="x">hilater</p>'],
};
for (const [name, [element, expected]] of Object.entries(elements)) test(name, async () => assert.equal(await on('p', { element }), expected));

test('text and comments', async () => {
  assert.equal(await on('p', { text(chunk) { if (chunk.text) chunk.replace(chunk.text.toUpperCase()); } }), '<p id="a" class="x">HI</p>');
  assert.equal(await on('p', { comments(comment) { comment.text = 'n'; } }, '<p><!--c--></p>'), '<p><!--n--></p>');
});

test('document handlers', async () => {
  let seen = '';
  const handlers = { doctype(d) { seen += d.name; }, comments() { seen += ' comment'; }, text(c) { if (c.text) seen += ' text'; }, end(end) { end.append('E'); } };
  assert.equal(await new HTMLRewriter().onDocument(handlers).transform(new Response('<!doctype html><!--a-->x')).text(), '<!doctype html><!--a-->xE');
  assert.equal(seen, 'html comment text');
});

test('selectors', async () => {
  for (const selector of ['*', 'p.x', 'p#a', 'p[class]', 'p[class="X" i]', 'p[class~="x"]', 'p[class^="x"]', 'p[class$="x"]', 'p[class*="x"]', 'div > p', 'div p', 'p:nth-child(1)', 'p:first-of-type', 'p:not(.y)']) {
    let found = 0;
    await on(selector, { element(e) { if (e.tagName === 'p') found++; } }, `<div>${P}</div>`);
    assert.equal(found, 1, selector);
  }
});

test('a stream as content is refused with a clear error, and later responses are not affected', async () => {
  for (const content of [new Response('S'), new Response('S').body]) await assert.rejects(on('p', { element(e) { e.setInnerContent(content, html); } }), /takes text/);
  assert.equal(await on('p', { element(e) { e.replace('fine'); } }), 'fine');
});

test('an error in a handler fails the response', () => assert.rejects(on('p', { element() { throw new Error('broken'); } }), /broken/));
