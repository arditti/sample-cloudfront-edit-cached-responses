// The `HTMLRewriter` class that workers use: `new HTMLRewriter().on(selector, handlers).transform(response)`. Handlers may be async.
import * as wasm from 'html-rewriter-wasm';

const Rewriter = wasm.HTMLRewriter;

// The library reads outside its memory when the content is not a string. Refuse a stream with a clear error, and turn anything else into a string.
for (const type of [wasm.Element, wasm.EndTag, wasm.Comment, wasm.TextChunk, wasm.DocumentEnd]) {
  for (const name of ['before', 'after', 'prepend', 'append', 'replace', 'setInnerContent']) {
    const method = type.prototype[name];
    if (!method) continue;
    type.prototype[name] = function (content, options) {
      if (content instanceof Response || content instanceof ReadableStream) throw new TypeError(`${name}() takes text. Read the response first: await response.text()`);
      return method.call(this, String(content), options);
    };
  }
}

export class HTMLRewriter {
  #handlers = [];

  on(selector, handlers) {
    this.#handlers.push((rewriter) => rewriter.on(selector, handlers));
    return this;
  }

  onDocument(handlers) {
    this.#handlers.push((rewriter) => rewriter.onDocument(handlers));
    return this;
  }

  transform(response) {
    if (!response.body) return new Response(null, response);
    let rewriter;
    const free = () => { rewriter?.free(); rewriter = undefined; };
    const body = response.body.pipeThrough(new TransformStream({
      start: (controller) => {
        rewriter = new Rewriter((chunk) => { if (chunk.length) controller.enqueue(chunk.slice()); });
        for (const add of this.#handlers) add(rewriter);
      },
      async transform(chunk) {
        try { await rewriter.write(chunk); } catch (error) { free(); throw error; }
      },
      async flush() {
        try { await rewriter.end(); } finally { free(); }
      },
      cancel: free,
    }));
    const headers = new Headers(response.headers);
    headers.delete('content-length'); // The length changes.
    return new Response(body, { status: response.status, statusText: response.statusText, headers });
  }
}
