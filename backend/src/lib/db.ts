// DynamoDB clients (DECISION #37). DYNAMODB_ENDPOINT is set locally (DynamoDB Local) and unset in Lambda.

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, type QueryCommandInput } from '@aws-sdk/lib-dynamodb';

let raw: DynamoDBClient | undefined;
let doc: DynamoDBDocumentClient | undefined;

export function rawClient(): DynamoDBClient {
  if (!raw) {
    const endpoint = process.env.DYNAMODB_ENDPOINT;
    raw = new DynamoDBClient({
      region: process.env.AWS_REGION ?? 'us-east-1',
      ...(endpoint
        ? { endpoint, credentials: { accessKeyId: 'local', secretAccessKey: 'local' } } // DynamoDB Local ignores them
        : {}),
    });
  }
  return raw;
}

export function docClient(): DynamoDBDocumentClient {
  // removeUndefinedValues: optional Guest fields (age, role, pinnedTableId…) may be undefined.
  doc ??= DynamoDBDocumentClient.from(rawClient(), { marshallOptions: { removeUndefinedValues: true } });
  return doc;
}

/** Query every page (a 412-guest wedding is ~80 KB, under one page, but never assume it). */
export async function queryAll<T>(input: QueryCommandInput): Promise<T[]> {
  const items: T[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await docClient().send(new QueryCommand({ ...input, ExclusiveStartKey: start }));
    items.push(...((page.Items ?? []) as T[]));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}
