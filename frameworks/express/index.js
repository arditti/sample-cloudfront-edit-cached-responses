import express from 'express';

const [host, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000').split(':');
const app = express().set('view engine', 'ejs').set('views', new URL('views', import.meta.url).pathname);

/** The original, from the CloudFront cache. */
async function original(req, name) {
  const response = await fetch(`${process.env.ORIGIN ?? `https://${req.get('x-base-host')}`}/original/${name}`);
  if (!response.ok) throw new Error(`the original answered ${response.status}`);
  return response.text();
}
const render = (view, data) => new Promise((resolve, reject) => app.render(view, data, (error, text) => (error ? reject(error) : resolve(text))));

// For one visitor: never cached.
app.get('/express/me/home.html', async (req, res) => {
  const [page, greeting] = await Promise.all([original(req, 'home.html'), render('greeting', { visitor: req.get('x-visitor'), framework: 'Express' })]);
  res.set('cache-control', 'private, no-store').type('html').send(page.replace('<!--slot-->', () => greeting));
});

// For a group: CloudFront keeps one copy for each.
app.get('/express/app.js', async (req, res) => {
  const [country, language, bucket] = req.get('x-group').split('-');
  res.set('cache-control', 'public, max-age=3600').type('js')
    .send(`globalThis.__visitor=${JSON.stringify({ country, language, bucket })};\n${await original(req, 'app.js')}`);
});

app.listen(Number(port), host);
