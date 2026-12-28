import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

execFileSync('npx', ['cdk', 'synth', '-q', '--output', 'cdk.out/test'], { stdio: 'pipe' });
const { Resources } = JSON.parse(readFileSync('cdk.out/test/CachedResponseEditor.template.json', 'utf8'));
const ofType = (type) => Object.values(Resources).filter((r) => r.Type === type).map((r) => r.Properties);

test('every Web Function requires IAM, has limits, and can only be called by this distribution', () => {
  const endpoints = ofType('AWS::Lambda::WebFunctionEndpoint');
  assert.equal(endpoints.length, 3);
  for (const e of endpoints) {
    assert.equal(e.AuthType, 'IamAuth');
    assert.ok(e.ScalingConfig.MaxEnvironments && e.ThrottleConfig.RateLimit);
  }
  const policies = ofType('AWS::Lambda::ResourcePolicy');
  assert.equal(policies.length, 3);
  for (const { PolicyDocument } of policies) for (const s of PolicyDocument.Statement) {
    assert.deepEqual(s.Principal, { Service: 'cloudfront.amazonaws.com' });
    assert.match(JSON.stringify(s.Condition.StringEquals['aws:SourceArn']), /distribution\/.*"Ref":"Distribution/);
  }
});

test('buckets are private', () => {
  for (const b of ofType('AWS::S3::Bucket')) assert.deepEqual(new Set(Object.values(b.PublicAccessBlockConfiguration ?? {})), new Set([true]));
});

test('personal paths come first and have caching disabled', () => {
  const behaviors = ofType('AWS::CloudFront::Distribution')[0].DistributionConfig.CacheBehaviors;
  for (const editor of ['web', 'edge']) {
    const at = (pattern) => behaviors.findIndex((b) => b.PathPattern === pattern);
    assert.ok(at(`/${editor}/me/*`) < at(`/${editor}/*`));
    assert.equal(behaviors[at(`/${editor}/me/*`)].CachePolicyId, '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'); // CachingDisabled
  }
});

test('the finished bundle of the Web Function starts and answers', async (t) => {
  const server = spawn('node', ['index.js'], { cwd: 'cdk.out/bundles/web-editor', env: { ...process.env, AWS_LAMBDA_HTTP_ENDPOINT: '127.0.0.1:4999' }, stdio: 'inherit' });
  t.after(() => server.kill());
  let response;
  for (let i = 0; !response && i < 50; i++) { await sleep(100); response = await fetch('http://127.0.0.1:4999/web/none', { headers: { 'x-base-host': 'd1.cloudfront.net' } }).catch(() => {}); }
  assert.equal(response?.status, 404);
});
