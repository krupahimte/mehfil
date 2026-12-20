#!/usr/bin/env node
// Mehfil CDK app (DECISION #52). Environment-agnostic: account and region come from the AWS CLI profile at deploy time.
import * as cdk from 'aws-cdk-lib/core';
import { InfraStack } from '../lib/infra-stack';

const app = new cdk.App();
new InfraStack(app, 'MehfilStack', {
  description: 'Mehfil: winter seating solver for Indian weddings (AWS Winter Hacks 2026)',
  tags: { project: 'mehfil' },
});
