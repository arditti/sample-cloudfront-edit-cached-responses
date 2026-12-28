# Bring an existing worker to CloudFront

Do you already have a worker that changes responses with `fetch(request, env)` and `HTMLRewriter`? You can keep that code.

1. Copy your worker to `workers/`, and add it to the list in [src/lib/route.mjs](src/lib/route.mjs).
2. Let it fetch the page from `/original/`: `fetch(new URL('/original/page.html', request.url))`. That is the copy in the CloudFront cache.
3. Put `x-group` or `x-visitor` where you read a cookie or a country. The CloudFront Function in [src/viewer-request/index.js](src/viewer-request/index.js) works them out.
4. Run `npm test` and `npm run deploy`. The same file then runs in a Lambda Web Function (`/web/*`) and in Lambda@Edge (`/edge/*`).

| You have | Use |
|---|---|
| `export default { fetch(request, env) }` | The same |
| `new HTMLRewriter().on(...).transform(response)` | The same, with async handlers too |
| A subrequest for the page, which the platform caches | A subrequest to `/original/*`, which CloudFront caches |
| Code that puts the result in a cache | `cache-control: s-maxage=...` on the response, and the group in the cache key |
| A key-value store, read with `env.NAME.get(key)` | `env.DATA.get(key)`, an Amazon DynamoDB global table. For small values that decide the cache key: CloudFront KeyValueStore |
| The country of the visitor on the request object | The `CloudFront-Viewer-Country` header, in the CloudFront Function |
| Routes | Path patterns in [infra/lib/stack.ts](infra/lib/stack.ts) |
| Secrets and variables on `env` | AWS Secrets Manager, or environment variables of the Web Function |
| Cache tags | The same idea: the `cache-tag` header, then an invalidation of `#tag` |

## What is different

- **The worker runs behind the cache, not in front of it.** For a shared response it runs only when there is no fresh copy. That is why it is cheap, and why it must not look at the visitor.
- **`fetch(request)` would call your worker again.** Fetch the same path under `/original/` instead.
- **`ctx.waitUntil(work)`** works in both places, in different ways. A Web Function goes on after the response, but Lambda does not wait for that work when it removes an environment. Use it
  for logs and counters, not for orders. Lambda@Edge stops after the response, so there the visitor waits until the work is done.
- **WebSockets** cannot go through the editor, because Lambda removes the `Upgrade` header. CloudFront supports them: send that path to a server that does, too.
- **Insert text, not a stream.** Methods such as `setInnerContent` refuse a `Response` or a `ReadableStream`. Read it first, with `await response.text()`.
- **`env` has only `DATA`.** It is an ordinary object, so you can add what your worker needs. See below.
- **The library.** `HTMLRewriter` comes from the package [html-rewriter-wasm](https://www.npmjs.com/package/html-rewriter-wasm). It passes the tests here, but its last release was in February 2022. The version is fixed in `package.json`. Decide whether you accept that for production.
- **CPU.** Parsing a page costs more than looking for a fixed marker. On busy pages, replace a marker such as `<!--slot-->` in the text instead, as the apps in [frameworks/](frameworks) do.

## Add to `env`

| Your worker uses | On AWS |
|---|---|
| Object storage | Amazon S3 |
| An SQL database | Amazon Aurora |
| A queue | Amazon SQS |
| Variables | Environment variables of the Web Function. Lambda@Edge has none |
| Secrets | AWS Secrets Manager |
| Another worker | `fetch` to its address |
| An object that keeps state and coordinates visitors | No direct match. This needs another design |

Give the service the methods that your worker calls. For object storage, for example:

```js
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';

const s3 = new S3Client();
export const bucketBinding = (Bucket) => ({
  async get(Key) {
    try {
      const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key }));
      return new Response(Body.transformToWebStream()); // Has `body`, `text()` and `json()`.
    } catch (error) {
      if (error.name === 'NoSuchKey') return null;
      throw error;
    }
  },
});
```

Pass it next to `DATA` in [src/lib/route.mjs](src/lib/route.mjs), and allow the function to read the bucket in [infra/lib/stack.ts](infra/lib/stack.ts).
