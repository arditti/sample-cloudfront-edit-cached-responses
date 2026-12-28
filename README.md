# Change cached responses at the edge with Amazon CloudFront

Keep a large response cached, and still change a small part of it for each visitor or group of visitors: a live score in an article, a paywall, a greeting, a country code at the top of a
script, or the settings of a customer in an SDK.

CloudFront does not give the cached body to a function that runs when it answers the visitor. Such a function can only replace it. This sample puts an **editor** behind the cache instead.
It reads the cached original, changes it, and can put the result back in the cache.

> Sample code, not for production use without your own review and tests.

## How it works

![Architecture: A request passes seven numbered steps. An optional CloudFront Function looks up the visitor's group in KeyValueStore, also optional, and sets the x-group and x-visitor headers. CloudFront looks for a changed copy, with one per path and group. If there is none, it calls the editor, a Lambda Web Function at /web/* or Lambda@Edge at /edge/*. The editor reads Amazon DynamoDB and requests the original at /original/*, which has its own cache in front of your site. The result goes back through the first cache, which stores it unless the page is personal.](docs/images/architecture.png)

| Step | Code |
|---|---|
| 1-3. Visitor, group and headers | The CloudFront Function in [src/viewer-request/index.js](src/viewer-request/index.js) |
| 3. Cache keys and paths | [infra/lib/stack.ts](infra/lib/stack.ts) |
| 4. Editor | [src/web-editor](src/web-editor/index.mjs) or [src/edge-editor](src/edge-editor/index.mjs), which run the [workers](workers) |
| 5. Data | [src/lib/data.mjs](src/lib/data.mjs) |
| 6. Original | Your site. The demo has a stand-in, [src/demo-site](src/demo-site/index.mjs) |
| 7. How long the result is kept | The `cache-control` header that each worker sets |

**The function and KeyValueStore are optional.** A cache policy can put a header, cookie or query string in the cache key without any code, such as `CloudFront-Viewer-Country` or the `id` of the SDK. Use the
function when the request does not hold the group in a form that you can use and trust, such as subscriber or free. In this sample it also gives the editor the address of the distribution and the accepted
compression, and overwrites `x-` headers that a visitor sends. If you remove it, take care of those too.

All of this is one distribution. The editor asks for `/original/*`, which never runs an editor. A shared response comes from the cache, and the editor runs only when there is no fresh copy.
A response for one visitor is never cached, but its original is.

![Three request flows. Shared and cached: CloudFront answers and the editor does not run. Shared and not cached: the editor changes the cached original, and CloudFront stores the result for the group. For one visitor: the editor changes the cached original on every request, and the result is never stored.](docs/images/request-flow.png)

## Three ways to write the editor

| | Where | Choose it when |
|---|---|---|
| **A worker** with `fetch(request, env)` and `HTMLRewriter` | [workers/](workers) | You want to select elements, or you already have such a worker. See [MOVING.md](MOVING.md) |
| **An app in your web framework** | [frameworks/](frameworks) | You know [Express](frameworks/express), [Fastify](frameworks/fastify), [Hono](frameworks/hono), [Next.js](frameworks/nextjs), [Astro](frameworks/astro), [Flask](frameworks/flask), [FastAPI](frameworks/fastapi) or [Django](frameworks/django), and want its templates |
| **Your own code** | | Any HTTP server can fetch `/original/*` and answer |

A worker runs unchanged in both places:

| | Path | |
|---|---|---|
| **Lambda Web Function** | `/web/*` | An HTTP server that runs in the Regions you choose. It sends the response while it changes it |
| **Lambda@Edge** | `/edge/*` | A function at origin request, that CloudFront runs near its caches. It returns the response at once |

## The workers

| File | Changed for | Cached after the change | What happens |
|---|---|---|---|
| [article](workers/article.mjs) | a group: subscribers or others | 60 seconds | Adds a live score, headlines and the paywall |
| [home](workers/home.mjs) | one visitor | never | Adds a greeting |
| [spa](workers/spa.mjs) | one visitor | never | Puts the first data into the shell of an app that runs in the browser |
| [links](workers/links.mjs) | everyone, the same | 1 day, or until its tag is invalidated | Changes links and images from an old address to this site |
| [app.js](workers/app.mjs) | country, language and A/B group | 1 hour | Puts a line before the script |
| [sdk.js?id=shop1](workers/sdk.mjs) | country and customer, for a script on other companies' sites | 1 day, or until its tag is invalidated | Puts the settings of the customer before the script |

```js
return new HTMLRewriter()
  .on('#slot', {
    async element(slot) {
      const { name = 'reader' } = (await visitor) ?? {};
      slot.setInnerContent(`Hello ${name}.`); // encoded
    },
  })
  .transform(page);
```

The demo is a small newspaper. It tints what the editor inserted, in the pages and in the script:

![Three responses, each as two visitors get them, with the inserted parts tinted. The article has the same live score and headlines for both. Alejandro, a subscriber in Madrid, sees a thank you message, and Mary in Dublin sees a request to subscribe. The home page greets each by name. The script starts with a line that holds the country, language, and test group: ES, es, b for Alejandro and IE, en, a for Mary. The rest is the same for both.](docs/images/pages.png)

One SDK on the sites of two customers. Both use the same cached script, with their own settings in front:

![A page with two boxes, one for each customer. Each box has the same script tag with a different ID. Shop 1 shows a red widget and Shop 2 a green one, each with its own greeting.](docs/images/sdk.png)

## The same editor in eight frameworks

Each app does the same two things: a greeting from a template in a personal page, and a line before a shared script.

| Node.js | Template | | Python (preview) | Template |
|---|---|---|---|---|
| [Express](frameworks/express) | EJS | | [Flask](frameworks/flask) | Jinja |
| [Fastify](frameworks/fastify) | EJS | | [FastAPI](frameworks/fastapi) | Jinja |
| [Hono](frameworks/hono) | `html` helper | | [Django](frameworks/django) | Django templates |
| [Next.js](frameworks/nextjs) | React | | | |
| [Astro](frameworks/astro) | Astro component | | | |

- **Python Web Functions are in public preview** (December 2026). AWS does not recommend preview runtimes for production.
- They run in Lambda Web Functions only. Lambda@Edge runs a handler, not a server.
- Render only the part that you insert. Do not run the original through a template engine: it is content, and may contain template syntax.
- They replace a marker in the text instead of parsing the page, which needs much less CPU. See [docs/results.md](docs/results.md).

## Deploy

You need Node.js 24, AWS credentials, and an account where the AWS CDK is bootstrapped in `us-east-1`.

```bash
npm ci
npm test
npm run deploy     # writes outputs.json
npm run check      # requests every example and checks the change
```

Then open the domain in `outputs.json`. The start page links to every demo and lets you switch between visitors.

To deploy the eight framework apps too, each in one Region:

```bash
npm run test:frameworks     # on your computer. The Python apps need uv
npm run deploy:frameworks   # needs Python with pip. Then /flask/me/home.html, /express/app.js and so on
```

Choose the Regions in [src/lib/regions.mjs](src/lib/regions.mjs) before you deploy. The Regions of a Web Function endpoint cannot be changed later, only replaced.

## Use it for your own site

1. Replace `demoSite.origin` in [infra/lib/stack.ts](infra/lib/stack.ts) with your origin. It gets the path with `/original` in front.
2. Put an element such as `<div id="slot"></div>` in your pages, or select one that is there.
3. Write a worker in [workers/](workers), and add it to [src/lib/route.mjs](src/lib/route.mjs).
4. Take the visitor from a verified session in [src/viewer-request/index.js](src/viewer-request/index.js), not from a plain cookie.
5. Keep one editor and remove the other.

## Which editor?

**Start with the Web Function.** Choose Lambda@Edge when responses are changed rarely.

| | Web Function | Lambda@Edge |
|---|---|---|
| Sends the start of a page while it waits for data | Yes | No |
| Largest changed response | No limit met up to 1.5 MB | 1 MB, compressed or not |
| Where it runs | The Regions you list | CloudFront decides |
| Cost while idle | Small, for memory while an environment is up | None |
| A Region is broken | Needs a second origin, which this sample has | Not tested |
| Removing it | One run | CloudFront needs time to remove its copies |

How they compared in tests is in [docs/results.md](docs/results.md).

## Caching

- **Shared responses** use a cache policy with a minimum TTL of 0 and the group in the cache key. The `cache-control` header of the worker then decides how long CloudFront keeps them.
- **`stale-while-revalidate`** sends the old response while CloudFront gets a new one, so visitors do not wait when it expires. On a page with few visits, someone can then see a version
  that is up to twice as old. Leave it out if that matters.
- **Cache tags** let you clear only what changed. Each worker tags its response with its file and the items it was made from, for example `sdk.js,site-shop1`. After you change the
  settings of one customer in the table, wait a few seconds for the copies in the other Regions, and invalidate its tag. `#sdk.js` clears the original and the copies of all customers.

  ```bash
  aws cloudfront create-invalidation --distribution-id <DistributionId> --paths "#site-shop1"
  ```

  Visitors can see the `cache-tag` header. Do not put anything secret in the names.
- **`stale-if-error`** keeps the page up while the editor fails. After that time every visitor gets the error, so make it long.
- **Personal responses** have caching disabled and are sent with `private, no-store`.

## When something fails

![Failover: when the Web Function in the visitor's Region returns an error or 429, the CloudFront origin group sends the request again to a second Web Function endpoint in us-east-1.](docs/images/failover.png)

- **The data is missing.** Each worker decides. The home page goes out with a general greeting. The article and the SDK answer 502, because they must not go out without the paywall or the
  settings, and CloudFront then keeps sending the last good copy.
- **The data takes over 2 seconds.** It counts as missing.
- **A Region is broken, or a limit is reached.** A multi-Region endpoint does not move visitors to another Region. CloudFront then asks a second Web Function in `us-east-1`. This works for
  GET, HEAD and OPTIONS. If most of your visitors are near `us-east-1`, put the second one in another Region.

## Security

- The Web Functions accept only signed requests from this distribution, through origin access control. The bucket is private.
- **The demo takes the visitor from a cookie without checking it. Anyone can pretend to be someone else.** Replace this before you use it.
- **Visitors can open `/original/*` themselves.** Do not put anything in the original that some visitors may not see.
- A shared path never receives the visitor, and a personal response is not available on the cached path. Keep it that way.

## Cost

You pay for the requests, compute, database reads and data transfer that you use. An idle Web Function environment that stays up costs a few dollars a month in each Region at most. See
[AWS Lambda pricing](https://aws.amazon.com/lambda/pricing/) and [Amazon CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/).

## Remove it

```bash
npm run destroy
```

The first run can fail, because CloudFront still has copies of the Lambda@Edge function. Wait half an hour and run it again. Some log groups stay behind, also in other Regions. Delete them
by hand.

## License

This library is licensed under the MIT-0 License. See the [LICENSE](LICENSE) file.
