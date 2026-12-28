import * as cdk from 'aws-cdk-lib';
import { CachedResponseEditorStack } from '../lib/stack';
import { HOME_REGION } from '../../src/lib/regions.mjs';

new CachedResponseEditorStack(new cdk.App(), 'CachedResponseEditor', { env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: HOME_REGION } });
