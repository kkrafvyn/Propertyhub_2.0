import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PROJECT_ROOT, TRUFFLEHOG_VERSION, trufflehogBinary } from './lib/trufflehog-tool.mjs';
import { removeSnapshot, scanWithTrufflehog, snapshotWorktree } from './lib/trufflehog-scan.mjs';
import { writeSecurityResult } from './lib/security-result.mjs';

const output = process.env.SECURITY_RESULTS_DIR || 'security-results';
const strict = process.argv.includes('--strict') || process.env.SECURITY_STRICT === '1';
let snapshot;
const scans = [];
try {
  const binary = trufflehogBinary();
  if (!existsSync(binary)) throw new Error('Run npm run security:install-trufflehog first.');
  const shallow = spawnSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: PROJECT_ROOT, encoding: 'utf8' });
  if (shallow.status !== 0) throw new Error('A Git repository is required.');
  const historyComplete = shallow.stdout.trim() === 'false';
  console.log('TruffleHog: scanning local Git history without credential verification.');
  const history = await scanWithTrufflehog(binary, PROJECT_ROOT, { scope: 'git' });
  scans.push(history);
  if (!historyComplete && history.status === 'PASS') history.status = 'UNVERIFIED';
  snapshot = snapshotWorktree(PROJECT_ROOT);
  console.log(`TruffleHog: scanning ${snapshot.files} current source files, including uncommitted work.`);
  const worktree = await scanWithTrufflehog(binary, PROJECT_ROOT, { scope: 'worktree', snapshot: snapshot.directory });
  scans.push(worktree);
  const status = scans.some(scan => scan.status === 'FAIL') ? 'FAIL' : scans.some(scan => scan.status === 'UNVERIFIED') ? 'UNVERIFIED' : 'PASS';
  writeSecurityResult(output, 'trufflehog', status, {
    tool: `trufflehog@${TRUFFLEHOG_VERSION}`, credentialVerification: false, historyComplete,
    currentFiles: snapshot.files, currentBytes: snapshot.bytes, scans,
    limitations: ['Ignored local files are excluded from the current-file scan; tracked files and local Git history are scanned.', 'No credential values or raw scanner output are saved or printed. Findings require review and do not establish that a key is active.'],
  });
  console.log(`TruffleHog: ${status}; ${scans.reduce((sum, scan) => sum + scan.findingCount, 0)} findings. Redacted locations saved to security-results/trufflehog.json.`);
  if (status === 'FAIL' || (strict && status !== 'PASS')) process.exitCode = 1;
} catch (error) {
  const status = scans.some(scan => scan.status === 'FAIL') ? 'FAIL' : 'UNVERIFIED';
  writeSecurityResult(output, 'trufflehog', status, { tool: `trufflehog@${TRUFFLEHOG_VERSION}`, reason: error.message, scans });
  console.error(`TruffleHog: ${status}. Check the installation and local scan prerequisites.`);
  process.exitCode = status === 'FAIL' || strict ? 1 : 0;
} finally {
  if (snapshot) removeSnapshot(snapshot.directory);
}
