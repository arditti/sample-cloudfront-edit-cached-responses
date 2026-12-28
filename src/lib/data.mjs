import { DynamoDBClient, GetItemCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { nearestTable } from './regions.mjs';

const client = new DynamoDBClient({ region: nearestTable(process.env.AWS_REGION ?? '') });

/** Reads items from the table, the way a worker reads from a key-value store. Slow data is an error. Nothing is kept: an environment serves many visitors at once. */
export const dataBinding = (table) => ({
  async get(id) {
    const { Item } = await client.send(new GetItemCommand({ TableName: table, Key: { id: { S: id } } }), { abortSignal: AbortSignal.timeout(2_000) });
    return Item ? unmarshall(Item) : null;
  },
});
