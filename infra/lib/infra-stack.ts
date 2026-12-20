// Mehfil, Phase D (DECISION #52; written before AWS access, not deployed yet).
//
//   Browser ── Amplify Hosting (landing at /, app at /app/) ──► HTTP API (API Gateway v2)
//                                                                 │ Cognito user pool authorizer (JWT → claims.sub, #36)
//                                                                 ▼
//                         8 Lambdas: solve · validate · rsvp-late · state (#45) · wedding (#50) · import (#64) · weddings (#63)
//                         · demo (#65, the one public route: read-only, W-DEMO only)
//                                                                 ▼
//                         DynamoDB: venue_tables · guests · seating_plans · memberships (#21, #38)
//
//   Seed custom resource (every deploy): Cognito users patil + mehta (one generated demo password in Secrets
//   Manager), the Patil wedding (OFFICIAL-400) and an empty Mehta wedding, memberships keyed to the real subs.
//
// The handlers are the same files that run locally against DynamoDB Local (backend/src/handlers); only the
// table names and the identity source change (#37, #47).

import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib/core';
import * as amplify from 'aws-cdk-lib/aws-amplify';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';

const REPO = path.resolve(__dirname, '..', '..');
const BACKEND = path.join(REPO, 'backend');

/** Key schema per table: the same names and keys as backend/src/lib/tables.ts (TABLE_KEYS). */
const TABLES = {
  venueTables: { name: 'venue_tables', pk: 'weddingId', sk: 'tableId', env: 'TABLE_VENUE_TABLES' },
  guests: { name: 'guests', pk: 'weddingId', sk: 'guestId', env: 'TABLE_GUESTS' },
  seatingPlans: { name: 'seating_plans', pk: 'weddingId', sk: 'planVersion', env: 'TABLE_SEATING_PLANS' },
  memberships: { name: 'memberships', pk: 'userSub', sk: 'weddingId', env: 'TABLE_MEMBERSHIPS' },
} as const;
type TableKey = keyof typeof TABLES;

export class InfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // ---- DynamoDB ------------------------------------------------------------------------------------------
    // On-demand: no idle cost. DESTROY: a hackathon stack whose data is re-seeded on every deploy.
    const tables = {} as Record<TableKey, dynamodb.TableV2>;
    for (const [key, t] of Object.entries(TABLES) as [TableKey, (typeof TABLES)[TableKey]][]) {
      tables[key] = new dynamodb.TableV2(this, `Table-${t.name}`, {
        tableName: `mehfil-${t.name}`,
        partitionKey: { name: t.pk, type: dynamodb.AttributeType.STRING },
        sortKey: { name: t.sk, type: dynamodb.AttributeType.STRING },
        billing: dynamodb.Billing.onDemand(),
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      });
    }
    const tableEnv = Object.fromEntries((Object.keys(TABLES) as TableKey[]).map((k) => [TABLES[k].env, tables[k].tableName]));

    // ---- Lambdas (same handler files as local) ---------------------------------------------------------------
    const fn = (id: string, entry: string, extra: Partial<nodejs.NodejsFunctionProps> = {}) =>
      new nodejs.NodejsFunction(this, id, {
        entry: path.join(BACKEND, entry),
        handler: 'handler',
        projectRoot: BACKEND, // esbuild runs here (backend/node_modules); imports of ../shared resolve from the files themselves
        depsLockFilePath: path.join(BACKEND, 'package-lock.json'),
        runtime: lambda.Runtime.NODEJS_24_X, // pinned: the AWS SDK v3 comes from the runtime (externalised)
        architecture: lambda.Architecture.ARM_64,
        memorySize: 1024, // the solver is CPU-bound; Lambda CPU scales with memory
        timeout: cdk.Duration.seconds(15),
        environment: { ...tableEnv, NODE_OPTIONS: '--enable-source-maps' },
        bundling: { format: nodejs.OutputFormat.ESM, target: 'node24', sourceMap: true, externalModules: ['@aws-sdk/*'], banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
        logGroup: new logs.LogGroup(this, `${id}Logs`, { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: cdk.RemovalPolicy.DESTROY }),
        ...extra,
      });

    const routes: { path: string; id: string; entry: string; reads: TableKey[]; writes: TableKey[]; public?: true }[] = [
      { path: '/seating/solve', id: 'Solve', entry: 'src/handlers/solve.ts', reads: ['memberships', 'venueTables', 'guests'], writes: ['seatingPlans'] },
      { path: '/seating/validate', id: 'Validate', entry: 'src/handlers/validate.ts', reads: ['memberships', 'venueTables'], writes: ['seatingPlans', 'guests'] },
      { path: '/seating/rsvp-late', id: 'RsvpLate', entry: 'src/handlers/rsvpLate.ts', reads: ['memberships', 'venueTables', 'guests'], writes: ['seatingPlans'] },
      { path: '/seating/state', id: 'State', entry: 'src/handlers/state.ts', reads: ['memberships', 'venueTables', 'guests', 'seatingPlans'], writes: [] },
      { path: '/seating/wedding', id: 'CreateWedding', entry: 'src/handlers/createWedding.ts', reads: [], writes: ['memberships', 'venueTables', 'seatingPlans'] },
      // DECISION #64: a pasted guest list; reads the stored guests to refuse duplicates, writes only new guests.
      { path: '/seating/import', id: 'ImportGuests', entry: 'src/handlers/importGuests.ts', reads: ['memberships', 'guests'], writes: ['guests'] },
      // DECISION #63 (find it again): the caller's own memberships, one Query on userSub.
      { path: '/seating/weddings', id: 'ListWeddings', entry: 'src/handlers/listWeddings.ts', reads: ['memberships'], writes: [] },
      // DECISION #65 G1: the ONLY route without the authorizer. Takes no input, returns only W-DEMO, writes nothing.
      { path: '/seating/demo', id: 'Demo', entry: 'src/handlers/demo.ts', reads: ['venueTables', 'guests', 'seatingPlans'], writes: [], public: true },
    ];

    // ---- Cognito ------------------------------------------------------------------------------------------------
    // No self sign-up in the submission: judges use the two demo accounts shown on the landing page.
    const userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: 'mehfil-users',
      // DECISION #65 G2: families make their own accounts. The username IS the email (lowercased by the app), so one
      // field signs in both a family and the demo users (patil, mehta); Cognito emails the sign-up and reset codes.
      selfSignUpEnabled: true,
      signInAliases: { username: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      standardAttributes: { email: { required: false, mutable: true } },
      userVerification: { emailSubject: 'Your Mehfil code', emailBody: 'Your Mehfil code is {####}. Type it on the sign-up page to finish making your account.', emailStyle: cognito.VerificationEmailStyle.CODE },
      passwordPolicy: { minLength: 12, requireLowercase: true, requireUppercase: true, requireDigits: true, requireSymbols: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY, // "Forgot your password?" emails a code (#65 G2)
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    const userPoolClient = userPool.addClient('WebClient', {
      userPoolClientName: 'mehfil-web',
      generateSecret: false, // a browser app cannot keep a secret
      authFlows: { userSrp: true, userPassword: true },
      preventUserExistenceErrors: true, // sign-in doesn't reveal whether an email has an account
    });
    const authorizer = new HttpUserPoolAuthorizer('CognitoAuthorizer', userPool, { userPoolClients: [userPoolClient] });

    // ---- Amplify Hosting (site uploaded by infra/scripts/deploy-site.ts, #52.2) --------------------------------
    const site = new amplify.CfnApp(this, 'Site', {
      name: 'mehfil',
      platform: 'WEB',
      customRules: [
        // DECISION #61: /about serves the landing's about.html (the other pages are linked as .html).
        { source: '/about', target: '/about.html', status: '200' },
        { source: '/app', target: '/app/', status: '301' },
        // SPA routes under /app (no dot in the last segment) → the app; real files (/app/assets/x.js) are served as-is.
        { source: '</^\\/app\\/[^.]*$/>', target: '/app/index.html', status: '200' },
      ],
    });
    const branch = new amplify.CfnBranch(this, 'SiteBranch', { appId: site.attrAppId, branchName: 'main', stage: 'PRODUCTION', enableAutoBuild: false });
    const siteUrl = `https://${branch.branchName}.${site.attrDefaultDomain}`;

    // ---- HTTP API ---------------------------------------------------------------------------------------------
    const api = new apigwv2.HttpApi(this, 'Api', {
      apiName: 'mehfil-api',
      corsPreflight: {
        allowOrigins: [siteUrl, 'http://localhost:5173'],
        allowMethods: [apigwv2.CorsHttpMethod.POST, apigwv2.CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: cdk.Duration.hours(1),
      },
    });
    // Cost guardrail: throttle the whole API (a public demo URL with an open sign-in page).
    const stage = api.defaultStage?.node.defaultChild as apigwv2.CfnStage;
    stage.defaultRouteSettings = { throttlingRateLimit: 20, throttlingBurstLimit: 40 };

    for (const r of routes) {
      const f = fn(r.id, r.entry);
      for (const t of r.reads) tables[t].grantReadData(f);
      for (const t of r.writes) tables[t].grantReadWriteData(f);
      api.addRoutes({ path: r.path, methods: [apigwv2.HttpMethod.POST], integration: new HttpLambdaIntegration(`${r.id}Integration`, f), ...(r.public ? {} : { authorizer }) });
    }

    // ---- Demo seed (custom resource, #52.3, #52.4) -----------------------------------------------------------
    const demoPassword = new secretsmanager.Secret(this, 'DemoPassword', {
      secretName: 'mehfil/demo-password',
      description: 'Password for the demo users patil and mehta (shown to judges on the landing page).',
      generateSecretString: { passwordLength: 16, excludePunctuation: true, includeSpace: false, requireEachIncludedType: true },
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    const seedFn = fn('SeedDemo', 'src/aws/seedDemo.ts', { timeout: cdk.Duration.minutes(5), environment: { ...tableEnv, USER_POOL_ID: userPool.userPoolId, DEMO_PASSWORD_SECRET_ARN: demoPassword.secretArn } });
    for (const t of Object.values(tables)) t.grantReadWriteData(seedFn);
    demoPassword.grantRead(seedFn);
    userPool.grant(seedFn, 'cognito-idp:AdminCreateUser', 'cognito-idp:AdminSetUserPassword', 'cognito-idp:AdminGetUser');
    const seedProvider = new cr.Provider(this, 'SeedProvider', {
      onEventHandler: seedFn,
      logGroup: new logs.LogGroup(this, 'SeedProviderLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: cdk.RemovalPolicy.DESTROY }),
    });
    // `deployedAt` changes on every synth, so the Patil wedding is reset on every deploy (#52).
    new cdk.CustomResource(this, 'DemoSeed', { serviceToken: seedProvider.serviceToken, properties: { deployedAt: this.node.tryGetContext('seedNonce') ?? new Date().toISOString() } });

    // ---- Outputs (read by infra/scripts/deploy-site.ts) ------------------------------------------------------
    new cdk.CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new cdk.CfnOutput(this, 'SiteUrl', { value: siteUrl });
    new cdk.CfnOutput(this, 'AmplifyAppId', { value: site.attrAppId });
    new cdk.CfnOutput(this, 'AmplifyBranch', { value: branch.branchName });
    new cdk.CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new cdk.CfnOutput(this, 'UserPoolClientId', { value: userPoolClient.userPoolClientId });
    new cdk.CfnOutput(this, 'DemoPasswordSecretName', { value: demoPassword.secretName });
  }
}
