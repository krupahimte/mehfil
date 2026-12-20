// Template checks for the Phase D stack (DECISION #52). Synthesizes the real stack (esbuild bundles the real handlers).
import * as cdk from 'aws-cdk-lib/core';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { InfraStack } from '../lib/infra-stack';

const template = Template.fromStack(new InfraStack(new cdk.App({ context: { seedNonce: 'test' } }), 'TestStack'));

test('four DynamoDB tables with the keys the backend expects', () => {
  template.resourceCountIs('AWS::DynamoDB::GlobalTable', 4);
  for (const [name, pk, sk] of [
    ['mehfil-venue_tables', 'weddingId', 'tableId'],
    ['mehfil-guests', 'weddingId', 'guestId'],
    ['mehfil-seating_plans', 'weddingId', 'planVersion'],
    ['mehfil-memberships', 'userSub', 'weddingId'],
  ]) {
    template.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
      TableName: name,
      KeySchema: [
        { AttributeName: pk, KeyType: 'HASH' },
        { AttributeName: sk, KeyType: 'RANGE' },
      ],
    });
  }
});

test('eight POST routes: seven behind the Cognito JWT authorizer, the read-only demo public', () => {
  for (const p of ['solve', 'validate', 'rsvp-late', 'state', 'wedding', 'import', 'weddings']) {
    template.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: `POST /seating/${p}`, AuthorizationType: 'JWT', AuthorizerId: Match.anyValue() });
  }
  template.resourceCountIs('AWS::ApiGatewayV2::Route', 8);
  // #65 G1: the demo is the one public route, and only it.
  template.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: 'POST /seating/demo', AuthorizationType: 'NONE' });
  expect(Object.values(template.findResources('AWS::ApiGatewayV2::Route')).filter((r) => (r as { Properties: { AuthorizationType?: string } }).Properties.AuthorizationType !== 'JWT')).toHaveLength(1);
  template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', { AuthorizerType: 'JWT' });
});

test('handlers run on Node 24 with the table names in their environment', () => {
  template.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs24.x',
    Environment: { Variables: Match.objectLike({ TABLE_MEMBERSHIPS: Match.anyValue(), TABLE_SEATING_PLANS: Match.anyValue() }) },
  });
});

test('families sign up by email with a code (#65 G2); demo password generated in Secrets Manager, not in the template', () => {
  template.hasResourceProperties('AWS::Cognito::UserPool', {
    AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
    AutoVerifiedAttributes: ['email'],
    UsernameConfiguration: { CaseSensitive: false },
    AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }] },
  });
  template.hasResourceProperties('AWS::Cognito::UserPoolClient', { GenerateSecret: false, PreventUserExistenceErrors: 'ENABLED' });
  template.hasResourceProperties('AWS::SecretsManager::Secret', { GenerateSecretString: Match.objectLike({ PasswordLength: 16 }) });
  template.hasResourceProperties('AWS::CloudFormation::CustomResource', { deployedAt: 'test' });
});

test('Amplify app serves /app/* SPA routes from /app/index.html; API is throttled', () => {
  template.hasResourceProperties('AWS::Amplify::App', { CustomRules: Match.arrayWith([Match.objectLike({ Target: '/app/index.html', Status: '200' })]) });
  template.hasResourceProperties('AWS::ApiGatewayV2::Stage', { DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 } });
});
