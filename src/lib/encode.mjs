const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
class Html extends String {}
const encode = (value) => (value instanceof Html ? value : String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]));

/** Template tag for HTML. Encodes every value, except the result of another `html` template. Lists are joined. */
export const html = (parts, ...values) =>
  new Html(parts.reduce((out, part, i) => out + [values[i - 1]].flat().map(encode).join('') + part));

/** JSON that is safe inside a script, also inside a `<script>` element. */
export const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/** A stream of `text`, and then `body`. */
export function prepend(text, body) {
  return body.pipeThrough(new TransformStream({ start(controller) { controller.enqueue(new TextEncoder().encode(text)); } }));
}
