import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

export interface WebFunctionOriginProps {
  /** Folder with the code, for example from `bundle()`. */
  readonly code: string;
  /** `nodejs24.x` unless set. */
  readonly runtime?: string;
  readonly environment?: Record<string, string>;
  /** Regions besides the stack's own. Omit for a single-Region endpoint. */
  readonly replicaRegions?: string[];
  readonly maxEnvironments: number;
  readonly rateLimit: number;
}

/** A Web Function with `IamAuth` that only the distribution it is bound to can invoke. */
export class WebFunctionOrigin extends Construct {
  readonly webFunction: lambda.WebFunction;
  readonly origin: cloudfront.IOrigin;

  constructor(scope: Construct, id: string, props: WebFunctionOriginProps) {
    super(scope, id);
    this.webFunction = new lambda.WebFunction(this, 'Function', {
      code: lambda.WebFunctionCode.fromAssetToManagedBucket(props.code),
      runtime: props.runtime ? lambda.WebFunctionRuntime.of(props.runtime) : lambda.WebFunctionRuntime.NODEJS_24_X,
      environment: props.environment,
      timeout: cdk.Duration.seconds(30),
      defaultEndpointAuth: lambda.WebFunctionAuthType.IAM_AUTH,
      defaultEndpoint: {
        endpointLocation: props.replicaRegions
          ? lambda.WebFunctionEndpointLocation.multiRegion(props.replicaRegions)
          : lambda.WebFunctionEndpointLocation.homeRegion(),
        maxEnvironments: props.maxEnvironments,
        rateLimit: props.rateLimit,
      },
      logGroup: new logs.LogGroup(this, 'Logs', {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      }),
    });
    const oac = new cloudfront.FunctionUrlOriginAccessControl(this, 'OriginAccessControl', {
      // CloudFront rejects a global endpoint signed with SigV4, and SigV4a is only for global endpoints.
      signing: props.replicaRegions ? cloudfront.Signing.SIGV4A_ALWAYS_AMZ_AUTH : cloudfront.Signing.SIGV4_ALWAYS_AMZ_AUTH,
    });
    this.origin = new BoundOrigin(this.webFunction, { originAccessControlId: oac.originAccessControlId });
  }
}

class BoundOrigin extends origins.HttpOrigin {
  constructor(private readonly webFunction: lambda.WebFunction, props: origins.HttpOriginProps) {
    super(webFunction.endpoint.domainName, { ...props, protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY });
  }

  public bind(scope: Construct, options: cloudfront.OriginBindOptions): cloudfront.OriginBindConfig {
    this.webFunction.addToResourcePolicy(new iam.PolicyStatement({
      principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
      actions: ['lambda:InvokeWebFunctionEndpoint'],
      resources: [this.webFunction.endpoint.endpointArn],
      conditions: {
        StringEquals: {
          'aws:SourceArn': cdk.Stack.of(scope).formatArn({
            service: 'cloudfront', region: '', resource: 'distribution', resourceName: options.distributionId,
          }),
        },
      },
    }));
    return super.bind(scope, options);
  }
}
