import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTrialDirectory, trialSettings } from './bla-release.mjs';
import { inspectTrialExposure } from './bla-exposure.mjs';
import { writeSecurityResult } from './lib/security-result.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = process.argv[2] || 'web';
const intensity = process.argv[3] || 'stealth';
const reportDir = path.join(root, 'security-results');

try {
  if (process.argv.length > 4) throw new Error('Usage: npm run build:hardened -- [web|marketing|desktop] [stealth|balanced]');
  trialSettings({ BLA_HARDEN: '1', BLA_TARGET: target, BLA_INTENSITY: intensity });
  const output = assertTrialDirectory(root, target);
  writeSecurityResult(reportDir, `bla-${target}`, 'UNVERIFIED', { phase: 'building', target, intensity });
  const env = {
    ...process.env,
    BLA_HARDEN: '1',
    BLA_TARGET: target,
    BLA_INTENSITY: intensity,
    VITE_SITE_MODE: target === 'marketing' ? 'marketing' : 'app',
    ELECTRON_BUILD: target === 'desktop' ? 'true' : 'false',
    VITE_DESKTOP_WORKSPACE_ONLY: target === 'desktop' ? 'true' : 'false',
  };
  if (target === 'marketing') {
    env.VITE_SITE_URL = 'https://www.baytmiftah.com';
    env.VITE_APP_ORIGIN = 'https://app.baytmiftah.com';
    const previews = spawnSync(process.execPath, ['scripts/marketing/copy-app-previews.mjs'], { cwd: root, env, stdio: 'inherit' });
    if (previews.status !== 0) throw new Error('Marketing preview preparation failed.');
  }
  const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { cwd: root, env, stdio: 'inherit' });
  if (build.status !== 0) throw new Error('BLA trial build failed; do not publish its output.');
  const exposure = inspectTrialExposure(output);
  const report = JSON.parse(readFileSync(path.join(reportDir, `bla-${target}.json`), 'utf8'));
  writeSecurityResult(reportDir, `bla-${target}`, 'UNVERIFIED', { ...report, exposure, phase: exposure.passed ? 'awaiting-runtime-review' : 'exposure-check-failed' });
  if (!exposure.passed) throw new Error('Release exposure check failed or was incomplete. See security-results.');
  console.log(`[BLA trial] Source-map exposure check passed. Output: .bla-release/${target}. Not approved for deployment.`);
} catch (error) {
  if (['web', 'marketing', 'desktop'].includes(target)) {
    const reportFile = path.join(reportDir, `bla-${target}.json`);
    const prior = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : {};
    const { status: _status, timestamp: _timestamp, ...details } = prior;
    writeSecurityResult(reportDir, `bla-${target}`, 'FAIL', { ...details, target, intensity, error: error.message });
  }
  console.error(error.message);
  process.exitCode = 1;
}
