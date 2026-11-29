import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SCAN_FLAGS = ['--json', '--no-verification', '--no-update', '--no-color', '--no-ignore-tag', '--fail', '--fail-on-scan-errors', '--results=verified,unknown,unverified', '--concurrency=4'];
const reviewedFixtures = JSON.parse(readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../trufflehog-reviewed-fixtures.json'), 'utf8'));

export function isReviewedFixture(finding, raw) {
  if (typeof raw !== 'string') return false;
  const digest = createHash('sha256').update(raw).digest('hex');
  return reviewedFixtures.some(item => item.file === finding.file && item.detector === finding.detector && item.sha256 === digest);
}

export function localGitSource(root, platform = process.platform) {
  // TruffleHog 3.100.1 treats a Windows file:///C:/ URI as C:/C:/.
  return platform === 'win32' ? `file://${root.replaceAll('\\', '/')}` : pathToFileURL(root).href;
}

export function redactFinding(record, { scope, snapshot } = {}) {
  const metadata = record.SourceMetadata?.Data || {};
  const location = metadata.Git || metadata.Filesystem;
  if (!location || typeof location.file !== 'string' || typeof record.DetectorName !== 'string') throw new Error('Unexpected scanner output.');
  let file = location.file.replaceAll('\\', '/');
  if (snapshot) {
    const prefix = snapshot.replaceAll('\\', '/').replace(/\/$/, '') + '/';
    if (file.startsWith(prefix)) file = file.slice(prefix.length);
  }
  if (file.length > 500 || /[\r\n\0]/.test(file) || path.posix.isAbsolute(file) || /^[A-Za-z]:/.test(file) || file.split('/').includes('..')) throw new Error('Invalid finding location.');
  return {
    scope,
    detector: /^[a-z0-9_-]{1,100}$/i.test(record.DetectorName) ? record.DetectorName : 'other',
    file,
    line: Number.isSafeInteger(location.line) && location.line > 0 ? location.line : null,
    ...(typeof location.commit === 'string' && /^[a-f0-9]{40,64}$/i.test(location.commit) ? { commit: location.commit } : {}),
    verification: 'disabled',
  };
}

export function assessScan({ exitCode, findingCount, ignoredCount = 0, errors = 0, complete = true }) {
  if (findingCount > 0) return 'FAIL';
  if ((exitCode !== 0 && !(exitCode === 183 && ignoredCount > 0)) || errors || !complete) return 'UNVERIFIED';
  return 'PASS';
}

export function snapshotWorktree(root) {
  const canonicalRoot = realpathSync(root);
  const listing = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (listing.status !== 0) throw new Error('Could not enumerate source files.');
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baytmiftah-trufflehog-'));
  let files = 0;
  let bytes = 0;
  try {
    for (const name of new Set(listing.stdout.split('\0').filter(Boolean))) {
      const source = path.resolve(canonicalRoot, name);
      if (!source.startsWith(canonicalRoot + path.sep)) throw new Error('Source path leaves the repository.');
      if (!existsSync(source)) continue;
      const stat = lstatSync(source);
      if (!stat.isFile() || stat.isSymbolicLink() || !realpathSync(source).startsWith(canonicalRoot + path.sep)) throw new Error('Linked source files require separate review.');
      files++;
      bytes += stat.size;
      if (files > 20000 || bytes > 512 * 1024 * 1024) throw new Error('Source snapshot exceeds scan limits.');
      const destination = path.resolve(directory, name);
      if (!destination.startsWith(directory + path.sep)) throw new Error('Invalid snapshot path.');
      mkdirSync(path.dirname(destination), { recursive: true });
      copyFileSync(source, destination);
    }
    return { directory, files, bytes };
  } catch (error) {
    removeSnapshot(directory);
    throw error;
  }
}

export function removeSnapshot(directory) {
  const expectedParent = realpathSync(os.tmpdir());
  const resolved = realpathSync(directory);
  if (path.dirname(resolved) !== expectedParent || !path.basename(resolved).startsWith('baytmiftah-trufflehog-') || lstatSync(directory).isSymbolicLink()) throw new Error('Unexpected cleanup directory.');
  rmSync(resolved, { recursive: true, force: true });
}

export function scanWithTrufflehog(binary, root, { scope, snapshot }) {
  const source = scope === 'git' ? ['git', localGitSource(root)] : ['filesystem', snapshot];
  return new Promise(resolve => {
    const findings = [];
    let findingCount = 0;
    let ignoredCount = 0;
    let errors = 0;
    let pending = '';
    let timedOut = false;
    const child = spawn(binary, [...source, ...SCAN_FLAGS], { cwd: root, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 300000);
    function consume(line) {
      if (!line.trim()) return;
      try {
        const record = JSON.parse(line);
        const finding = redactFinding(record, { scope, snapshot });
        if (isReviewedFixture(finding, record.Raw)) { ignoredCount++; return; }
        findingCount++;
        if (findings.length < 2000) findings.push(finding);
        else errors++;
      } catch { errors++; }
    }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      pending += chunk;
      if (pending.length > 4 * 1024 * 1024) { errors++; pending = ''; child.kill(); return; }
      let newline;
      while ((newline = pending.indexOf('\n')) >= 0) { consume(pending.slice(0, newline)); pending = pending.slice(newline + 1); }
    });
    child.stderr.resume();
    child.on('error', () => { errors++; });
    child.on('close', exitCode => {
      clearTimeout(timer);
      consume(pending);
      resolve({ scope, status: assessScan({ exitCode, findingCount, ignoredCount, errors, complete: !timedOut }), exitCode, findingCount, ignoredCount, errors, timedOut, findings });
    });
  });
}
