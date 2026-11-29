import { existsSync } from 'node:fs';
import { resolveNs } from 'node:dns/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProjectEnv } from '../load-project-env.cjs';
import { auditCloudflare } from './lib/cloudflare-audit.mjs';
import { writeSecurityResult } from './lib/security-result.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const localEnv = path.join(root, '.env.cloudflare.local');
if (existsSync(localEnv)) process.loadEnvFile(localEnv);
const strict = process.argv.includes('--strict') || process.env.SECURITY_STRICT === '1';
const output = process.env.SECURITY_RESULTS_DIR || path.join(root, 'security-results');

try {
  const report = await auditCloudflare(loadProjectEnv(), { resolveNsImpl: resolveNs });
  const { status, ...details } = report;
  writeSecurityResult(output, 'cloudflare', status, details);
  console.log(`Cloudflare audit: ${status}. Read-only evidence saved to security-results/cloudflare.json.`);
  if (status === 'FAIL' || (strict && status !== 'PASS')) process.exitCode = 1;
} catch {
  writeSecurityResult(output, 'cloudflare', 'UNVERIFIED', { reason: 'Cloudflare audit could not complete.', readOnly: true });
  console.error('Cloudflare audit: UNVERIFIED. No live settings were changed.');
  process.exitCode = strict ? 1 : 0;
}
