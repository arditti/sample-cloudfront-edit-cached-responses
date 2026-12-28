/** Where the stack is. Lambda@Edge functions must be created here. */
export const HOME_REGION = 'us-east-1';
/**
 * Where else the Web Function and the table run. Choose Regions near your visitors. They must be enabled by default, because CloudFront origin access
 * control does not support Web Function endpoints in opt-in Regions.
 */
export const REPLICA_REGIONS = ['us-west-2', 'eu-west-1', 'ap-northeast-1'];

const NEAREST = [[/^us-west-/, 'us-west-2'], [/^(us|ca|sa|mx)-/, HOME_REGION], [/^(eu|il|me|af)-/, 'eu-west-1'], [/^ap-/, 'ap-northeast-1']];

/** The Region of the table to read from. CloudFront also runs Lambda@Edge in Regions without a replica. */
export function nearestTable(region) {
  if (REPLICA_REGIONS.includes(region)) return region;
  const near = NEAREST.find(([pattern]) => pattern.test(region))?.[1];
  return REPLICA_REGIONS.includes(near) ? near : HOME_REGION;
}
