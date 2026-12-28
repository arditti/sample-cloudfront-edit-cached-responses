import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';
import { HOME_REGION, REPLICA_REGIONS } from '../../src/lib/regions.mjs';
import { bundle } from './bundle';
import { frameworks } from './frameworks';
import { WebFunctionOrigin } from './web-function-origin';

const VISITORS = [
  { id: 'v1', name: 'Alejandro', city: 'Madrid', group: 'subscriber' },
  { id: 'v2', name: 'Mary', city: 'Dublin', group: 'free' },
];
const SITES = [
  { id: 'shop1', name: 'Shop 1', color: '#a02c00', greeting: 'Hola! Need help?' },
  { id: 'shop2', name: 'Shop 2', color: '#0b5c4a', greeting: 'Ask us anything' },
];
const LIVE = { score: 'Home 2, Away 1', headlines: ['Rain expected this weekend', 'New bridge opens on Monday'] };

export class CachedResponseEditorStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, props);

    // What the rules read, with a copy in every Region where the Web Function runs.
    const table = new dynamodb.TableV2(this, 'Data', {
      partitionKey: { name: 'id', type: dynamodb.AttributeType.STRING },
      replicas: REPLICA_REGIONS.map((region) => ({ region })),
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    const items = [
      { id: { S: 'live' }, score: { S: LIVE.score }, headlines: { L: LIVE.headlines.map((S) => ({ S })) } },
      ...SITES.map(({ id, ...settings }) => ({
        id: { S: `site-${id}` }, settings: { M: Object.fromEntries(Object.entries(settings).map(([key, S]) => [key, { S }])) },
      })),
      ...VISITORS.map((v) => ({ id: { S: `visitor-${v.id}` }, name: { S: v.name }, city: { S: v.city } })),
    ];
    const seed = {
      service: 'DynamoDB', action: 'batchWriteItem',
      parameters: { RequestItems: { [table.tableName]: items.map((Item) => ({ PutRequest: { Item } })) } },
      physicalResourceId: cr.PhysicalResourceId.of('demo-data'),
    };
    new cr.AwsCustomResource(this, 'DemoData', {
      installLatestAwsSdk: false, onUpdate: seed,
      policy: cr.AwsCustomResourcePolicy.fromStatements([new iam.PolicyStatement({ actions: ['dynamodb:BatchWriteItem'], resources: [table.tableArn] })]),
    });
    const readTable = new iam.PolicyStatement({
      actions: ['dynamodb:GetItem'],
      resources: [HOME_REGION, ...REPLICA_REGIONS].map((region) => this.formatArn({ service: 'dynamodb', region, resource: 'table', resourceName: table.tableName })),
    });

    // The original site, and the two editors. Replace `demoSite.origin` with the origin of your own site.
    const demoSite = new WebFunctionOrigin(this, 'DemoSite', {
      code: bundle('demo-site'), maxEnvironments: 10, rateLimit: 1000,
      ...(this.node.tryGetContext('frameworks') && { environment: { FRAMEWORKS: 'true' } }), // The start page then lists them.
    });
    const editor = (name: string, replicaRegions?: string[]) => {
      const origin = new WebFunctionOrigin(this, name, {
        code: bundle('web-editor'), replicaRegions, maxEnvironments: 100, rateLimit: 1000, environment: { TABLE: table.tableName },
      });
      origin.webFunction.addToRolePolicy(readTable);
      return origin.origin;
    };
    // A multi-Region endpoint does not move visitors away from a broken Region, and rejects requests over its limits with 429. CloudFront then asks the second one.
    const webEditor = new origins.OriginGroup({
      primaryOrigin: editor('WebEditor', REPLICA_REGIONS), fallbackOrigin: editor('BackupWebEditor'), fallbackStatusCodes: [429, 500, 502, 503, 504],
    });
    const edgeEditor = new lambda.Function(this, 'EdgeEditor', {
      runtime: lambda.Runtime.NODEJS_24_X, handler: 'index.handler', code: lambda.Code.fromAsset(bundle('edge-editor')),
      memorySize: 1024, timeout: cdk.Duration.seconds(30),
    });
    edgeEditor.addToRolePolicy(readTable);
    // Lambda@Edge answers every request itself. Its behavior still needs an origin, and that origin holds the setting.
    const placeholder = origins.S3BucketOrigin.withOriginAccessControl(new s3.Bucket(this, 'Placeholder', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true, removalPolicy: cdk.RemovalPolicy.DESTROY,
    }), { customHeaders: { 'x-table': table.tableName } });
    const edge = { origin: placeholder, edgeLambdas: [{ functionVersion: edgeEditor.currentVersion, eventType: cloudfront.LambdaEdgeEventType.ORIGIN_REQUEST }] };

    // Works out the visitor and the group before CloudFront looks in the cache.
    const viewerRequest = new cloudfront.Function(this, 'ViewerRequest', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromFile({ filePath: path.join(__dirname, '../../src/viewer-request/index.js') }),
      keyValueStore: new cloudfront.KeyValueStore(this, 'Known', {
        source: cloudfront.ImportSource.fromInline(JSON.stringify({
          data: [...VISITORS.map((v) => ({ key: v.id, value: v.group })), ...SITES.map((s) => ({ key: `site-${s.id}`, value: '1' }))],
        })),
      }),
    });
    // A minimum of 0 lets the `Cache-Control` header of the response decide.
    const cachePolicy = (name: string, ...headers: string[]) => new cloudfront.CachePolicy(this, name, {
      minTtl: cdk.Duration.seconds(0), defaultTtl: cdk.Duration.seconds(0), maxTtl: cdk.Duration.days(365),
      headerBehavior: headers.length ? cloudfront.CacheHeaderBehavior.allowList(...headers) : cloudfront.CacheHeaderBehavior.none(),
      enableAcceptEncodingGzip: true, enableAcceptEncodingBrotli: true,
    });
    const toEditor = (name: string, ...headers: string[]) => new cloudfront.OriginRequestPolicy(this, name, {
      headerBehavior: cloudfront.OriginRequestHeaderBehavior.allowList(
        // CloudFront gives the country to the function above only when a policy asks for it.
        'CloudFront-Viewer-Country', 'x-base-host', 'x-group', 'x-accept-encoding', ...headers),
    });
    const edited = {
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
      functionAssociations: [{ function: viewerRequest, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
    };
    // A shared path never gets the visitor, so a copy for a group cannot contain anything about one of them.
    const shared = { ...edited, cachePolicy: cachePolicy('PerGroup', 'x-group'), originRequestPolicy: toEditor('SharedHeaders') };
    // Simultaneous requests with one cache key can share a response, so personal responses have caching disabled.
    const personal = { ...edited, cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED, originRequestPolicy: toEditor('PersonalHeaders', 'x-visitor') };
    const original = { origin: demoSite.origin, viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY, cachePolicy: cachePolicy('Original') };

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: 'Change cached responses at the edge',
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: original,
      additionalBehaviors: {
        '/original/*': original,
        '/web/me/*': { ...personal, origin: webEditor },
        '/web/*': { ...shared, origin: webEditor },
        '/edge/me/*': { ...personal, ...edge },
        '/edge/*': { ...shared, ...edge },
        ...(this.node.tryGetContext('frameworks') && frameworks(this, shared, personal)),
      },
    });
    // Every cached response carries the names of what it was made from, so that one of them can be invalidated alone.
    (distribution.node.defaultChild as cloudfront.CfnDistribution).addPropertyOverride('DistributionConfig.CacheTagConfig.HeaderName', 'cache-tag');
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new cdk.CfnOutput(this, 'TableName', { value: table.tableName });
    new cdk.CfnOutput(this, 'Domain', { value: distribution.distributionDomainName });
  }
}
