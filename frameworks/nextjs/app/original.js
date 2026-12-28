/** The original, from the CloudFront cache. */
export async function original(request, name) {
  const response = await fetch(`${process.env.ORIGIN ?? `https://${request.headers.get('x-base-host')}`}/original/${name}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`the original answered ${response.status}`);
  return response.text();
}
