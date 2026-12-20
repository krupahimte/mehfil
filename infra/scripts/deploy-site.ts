// Upload the site to Amplify Hosting (DECISION #52.2): landing/ at /, the app's build at /app/.
// Run AFTER `npx cdk deploy`:   npm run deploy:site   (uses your AWS CLI profile; needs `aws` on PATH)
//
// 1. Read MehfilStack's outputs (API URL, Cognito ids, Amplify app id).
// 2. Build /app with those values as Vite env (VITE_API_BASE etc.).
// 3. Assemble landing/ + app/dist → one folder, zip it, and do an Amplify manual deployment
//    (create-deployment → PUT the zip to the upload URL → start-deployment).
// NOT YET RUN: written before AWS access. First real run is the Phase D deploy.

import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

const REPO = path.resolve(__dirname, '..', '..');
const STACK = process.env.STACK_NAME ?? 'MehfilStack';
const isWin = process.platform === 'win32';

function aws(args: string[]): unknown {
  const out = execFileSync(isWin ? 'aws.exe' : 'aws', [...args, '--output', 'json'], { encoding: 'utf8' });
  return JSON.parse(out);
}

async function main(): Promise<void> {
  const stacks = aws(['cloudformation', 'describe-stacks', '--stack-name', STACK]) as { Stacks: { Outputs?: { OutputKey: string; OutputValue: string }[] }[] };
  const outputs = Object.fromEntries((stacks.Stacks[0]?.Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
  for (const k of ['ApiUrl', 'AmplifyAppId', 'AmplifyBranch', 'UserPoolId', 'UserPoolClientId', 'SiteUrl']) {
    if (!outputs[k]) throw new Error(`Stack ${STACK} has no output ${k}. Deploy the stack first: npx cdk deploy`);
  }

  console.log('Building /app for', outputs.ApiUrl);
  execFileSync(isWin ? 'npm.cmd' : 'npm', ['--prefix', path.join(REPO, 'app'), 'run', 'build'], {
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, VITE_API_BASE: outputs.ApiUrl, VITE_USER_POOL_ID: outputs.UserPoolId, VITE_USER_POOL_CLIENT_ID: outputs.UserPoolClientId },
  });

  const work = mkdtempSync(path.join(tmpdir(), 'mehfil-site-'));
  const site = path.join(work, 'site');
  cpSync(path.join(REPO, 'landing'), site, { recursive: true });
  cpSync(path.join(REPO, 'app', 'dist'), path.join(site, 'app'), { recursive: true });
  const zip = path.join(work, 'site.zip');
  // bsdtar (Windows 10+ and macOS) writes a zip when -a sees the .zip extension.
  execFileSync('tar', ['-a', '-c', '-f', zip, '-C', site, '.'], { stdio: 'inherit' });

  const appId = outputs.AmplifyAppId!;
  const branch = outputs.AmplifyBranch!;
  const dep = aws(['amplify', 'create-deployment', '--app-id', appId, '--branch-name', branch]) as { jobId: string; zipUploadUrl: string };
  const put = await fetch(dep.zipUploadUrl, { method: 'PUT', body: readFileSync(zip), headers: { 'content-type': 'application/zip' } });
  if (!put.ok) throw new Error(`Upload failed: HTTP ${put.status}`);
  aws(['amplify', 'start-deployment', '--app-id', appId, '--branch-name', branch, '--job-id', dep.jobId]);
  rmSync(work, { recursive: true, force: true });

  console.log(`Deployment ${dep.jobId} started. Site: ${outputs.SiteUrl}  (landing at /, app at /app/)`);
  console.log(`Watch it: aws amplify get-job --app-id ${appId} --branch-name ${branch} --job-id ${dep.jobId}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
