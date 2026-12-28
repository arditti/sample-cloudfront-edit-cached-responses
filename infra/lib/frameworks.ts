import { existsSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { Construct } from 'constructs';
import { WebFunctionOrigin } from './web-function-origin';

/** One Web Function, in one Region, for each app that `scripts/build-frameworks.mjs` built. The app `flask` answers `/flask/*`. */
export function frameworks(scope: Construct, shared: Omit<cloudfront.BehaviorOptions, 'origin'>, personal: Omit<cloudfront.BehaviorOptions, 'origin'>) {
  const built = path.join(__dirname, '../../cdk.out/frameworks');
  const behaviors: Record<string, cloudfront.BehaviorOptions> = {};
  for (const name of readdirSync(built)) {
    const code = path.join(built, name);
    const { origin } = new WebFunctionOrigin(scope, `Framework-${name}`, {
      code, maxEnvironments: 10, rateLimit: 1000, ...(existsSync(path.join(code, 'main.py')) && { runtime: 'python3.15' }), // Python is in preview.
    });
    behaviors[`/${name}/me/*`] = { ...personal, origin };
    behaviors[`/${name}/*`] = { ...shared, origin };
  }
  return behaviors;
}
