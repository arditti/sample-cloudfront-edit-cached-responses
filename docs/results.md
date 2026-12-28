# How the two editors compared

Measured from December 22 to 28, 2026, with an earlier version of this sample: the same way of changing a response, by replacing a marker in the text, in 17 Regions, with larger pages. The workers with `HTMLRewriter` need more CPU, see below. **Your results will differ.** Measure
with your own pages and visitors.

## Method

- Every client was a Lambda function in an AWS Region, so this is a synthetic test. Real visitors have slower networks, which add the same wait to both editors.
- 33 locations. One more, Cape Town, is left out, because its requests went to a far Region.
- Pages of 30 KB, 300 KB and 1.5 MB, and a script of 740 KB. Lambda@Edge had 1,024 MB of memory.
- Costs are billed units multiplied by US East (N. Virginia) list prices of December 2026, for requests, compute and memory of the editor only.

## Speed

Median time to the first byte, 118,697 requests, none failed:

| | Web Function | Lambda@Edge |
|---|---|---|
| Changed response already cached | 3 ms | 3 ms |
| Response for one visitor, original cached | 26 ms | 53 ms |
| Shared response, original cached | 33 ms | 53 ms |
| 740 KB script, original cached | 34 ms | 57 ms |
| 1.5 MB page, original cached | 32 ms | 151 ms |
| Response for one visitor, nothing cached | 262 ms | 529 ms |

**Keep the original cached.** That matters more than the choice of editor.

## A day of changing traffic

300 KB page for one visitor, 1 to 50 requests a second, seven jumps to 500, and four quiet periods. Almost 2 million requests for each editor.

| | Web Function | Lambda@Edge |
|---|---|---|
| First byte, normal traffic, median | 15 to 18 ms | 41 to 43 ms |
| First two seconds of a jump, median | 22 to 917 ms | 108 to 623 ms |
| First visitors after 30 minutes or more without traffic, median | 416 to 667 ms | 858 to 1,103 ms |
| Failed | 23, at the limit of 100 environments that was set | 0 |
| Cost of a million changes | $0.97 | $1.96 |

Below about one change every two seconds in a Region, Lambda@Edge costs less.

## A shared page that expires every minute

Visitors who waited over 50 ms, of about 26,000 for each:

| | Web Function | Lambda@Edge |
|---|---|---|
| `s-maxage=60` | 116 | 41 |
| The same with `stale-while-revalidate=60` | 2 | 0 |

## `HTMLRewriter` or a marker

CPU time to change one place in a page, in milliseconds, on an Apple M5 Pro. Not measured in Lambda.

| Page | Replace a marker | `HTMLRewriter` |
|---|---|---|
| 30 KB | 0.05 | 0.6 |
| 300 KB | 0.2 | 4.9 |
| 1.5 MB | 1.0 | 24 |

For a shared response this hardly matters, because the editor rarely runs. For a busy personal page it adds cost and delay.

## Invalidating one customer by tag

The settings of one customer changed, and its tag was invalidated. Five rounds with this sample, requests from one location, both editors.

| | |
|---|---|
| New settings arrived after | 2.4 to 3.8 seconds, 10 of 10 |
| Requests for the other customer that stayed cached | 80 of 80 |

## Failure, Web Function

| | One origin | With a second origin |
|---|---|---|
| One Region is broken, requests from nearby | 120 of 120 failed | 0 of 120 failed |
| More requests than the limits allow | 97 of 240 rejected | 0 of 240 rejected |
