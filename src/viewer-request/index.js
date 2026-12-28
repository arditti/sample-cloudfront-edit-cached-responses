import cf from 'cloudfront';

const known = cf.kvs(); // The group of each visitor, and the customers of the SDK.
const LANGUAGES = ['en', 'de', 'es', 'fr', 'ja'];

// Every header set here is always overwritten, so a viewer cannot choose the host, group or visitor.
async function handler(event) {
  const request = event.request;
  const headers = request.headers;
  // For the demo only. Take the visitor from a verified session, not from a plain cookie.
  const cookie = request.cookies.visitor ? request.cookies.visitor.value : '';
  const visitor = /^[a-z0-9]{1,20}$/.test(cookie) ? cookie : 'unknown';

  const country = headers['cloudfront-viewer-country'] ? headers['cloudfront-viewer-country'].value : 'ZZ';
  let group;
  if (request.uri.endsWith('/sdk.js')) {
    // A script for other sites. The group is the country and the customer, not a cookie: browsers can block cookies there.
    const id = request.querystring.id ? request.querystring.id.value : '';
    try {
      if (!/^[a-z0-9]{1,20}$/.test(id)) throw new Error('bad id');
      await known.get(`site-${id}`); // Fails for an unknown customer, so that made-up IDs do not fill the cache.
    } catch (e) {
      return { statusCode: 404, statusDescription: 'Not Found' };
    }
    group = `${country}-${id}`;
  } else if (request.uri.endsWith('/links.html')) {
    group = 'all'; // The same for everyone, so one copy is enough.
  } else if (request.uri.endsWith('.js')) {
    const accepted = headers['accept-language'] ? headers['accept-language'].value.slice(0, 2).toLowerCase() : '';
    const language = LANGUAGES.includes(accepted) ? accepted : 'en';
    const bucket = visitor.charCodeAt(visitor.length - 1) % 2 ? 'b' : 'a';
    group = `${country}-${language}-${bucket}`;
  } else {
    try {
      group = await known.get(visitor);
    } catch (e) {
      group = 'free';
    }
  }
  headers['x-base-host'] = { value: event.context.distributionDomainName };
  // CloudFront does not forward Accept-Encoding when caching is disabled.
  headers['x-accept-encoding'] = { value: headers['accept-encoding'] ? headers['accept-encoding'].value : 'identity' };
  headers['x-group'] = { value: group };
  headers['x-visitor'] = { value: visitor };
  return request;
}
