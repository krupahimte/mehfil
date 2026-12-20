// AWS demo seed (DECISION #52.4): a CloudFormation custom resource (CDK Provider framework) run on every deploy.
//   1. Cognito users `patil` and `mehta`, both with the one demo password generated in Secrets Manager (#52.3).
//      The password is read here at runtime; it is never in the template, the repo or a shell history.
//   2. W-DEMO "The Patil wedding": OFFICIAL-400, owner = patil's real Cognito sub. Reset on every deploy.
//   3. W-MEHTA "The Mehta wedding": the empty 42-table hall + empty approved v000001, owner = mehta's sub.
// mehta is NOT a member of W-DEMO: signing in as mehta and opening the Patil wedding is the 403 smoke test (#21.10).
// Delete does nothing (the tables are removed with the stack).

import {
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { CloudFormationCustomResourceEvent } from 'aws-lambda';
import official from '../../../shared/seating/fixtures/official-400.json' with { type: 'json' };
import { putPlan } from '../lib/plans.js';
import type { Guest, VenueTable } from '../lib/seating.js';
import { seedWedding } from '../lib/seed.js';
import { emptyHallPlan, HALL_TABLES, solvedDemoPlan } from '../lib/venue.js';

export const DEMO_USERS = { patil: 'patil', mehta: 'mehta' } as const;
export const PATIL_WEDDING = 'W-DEMO';
export const MEHTA_WEDDING = 'W-MEHTA';

const env = (k: string): string => {
  const v = process.env[k];
  if (!v) throw new Error(`seedDemo: missing environment variable ${k}`);
  return v;
};

async function ensureUser(cognito: CognitoIdentityProviderClient, poolId: string, username: string, password: string): Promise<string> {
  try {
    await cognito.send(new AdminCreateUserCommand({ UserPoolId: poolId, Username: username, MessageAction: 'SUPPRESS', TemporaryPassword: password }));
  } catch (e) {
    if (!(e instanceof UsernameExistsException)) throw e;
  }
  // Permanent, so the judge is not asked to change it on first sign-in.
  await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId: poolId, Username: username, Password: password, Permanent: true }));
  const user = await cognito.send(new AdminGetUserCommand({ UserPoolId: poolId, Username: username }));
  const sub = user.UserAttributes?.find((a) => a.Name === 'sub')?.Value;
  if (!sub) throw new Error(`seedDemo: Cognito user ${username} has no sub`);
  return sub;
}

export async function handler(event: CloudFormationCustomResourceEvent): Promise<{ PhysicalResourceId: string; Data?: Record<string, string> }> {
  const physicalId = 'mehfil-demo-seed';
  if (event.RequestType === 'Delete') return { PhysicalResourceId: event.PhysicalResourceId };

  const poolId = env('USER_POOL_ID');
  const secret = await new SecretsManagerClient({}).send(new GetSecretValueCommand({ SecretId: env('DEMO_PASSWORD_SECRET_ARN') }));
  const password = secret.SecretString;
  if (!password) throw new Error('seedDemo: the demo password secret is empty');

  const cognito = new CognitoIdentityProviderClient({});
  const patilSub = await ensureUser(cognito, poolId, DEMO_USERS.patil, password);
  const mehtaSub = await ensureUser(cognito, poolId, DEMO_USERS.mehta, password);

  const fixture = official as unknown as { tables: VenueTable[]; guests: Guest[] };
  const patil = await seedWedding({ weddingId: PATIL_WEDDING, tables: fixture.tables, guests: fixture.guests, members: { [patilSub]: 'OWNER' }, weddingName: 'The Patil wedding' });
  // #65 G1: visitors see the demo without an account and can't solve it, so it starts seated and approved.
  await putPlan(solvedDemoPlan(PATIL_WEDDING, patilSub, new Date().toISOString(), fixture.tables, fixture.guests));
  await seedWedding({ weddingId: MEHTA_WEDDING, tables: HALL_TABLES, guests: [], members: { [mehtaSub]: 'OWNER' }, weddingName: 'The Mehta wedding' });
  await putPlan(emptyHallPlan(MEHTA_WEDDING, mehtaSub, new Date().toISOString()));

  console.log(JSON.stringify({ level: 'info', event: 'demo_seeded', patilWedding: { tables: patil.tables, guests: patil.guests, deletedOld: patil.deleted }, users: Object.values(DEMO_USERS) }));
  return { PhysicalResourceId: physicalId, Data: { patilSub, mehtaSub } };
}
