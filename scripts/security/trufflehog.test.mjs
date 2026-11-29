import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assessScan, isReviewedFixture, localGitSource, redactFinding, removeSnapshot, scanWithTrufflehog, SCAN_FLAGS, snapshotWorktree } from './lib/trufflehog-scan.mjs';
import { trufflehogAsset, verifyArchive } from './lib/trufflehog-tool.mjs';

const directories = [];
function fixture() {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baytmiftah-scanner-test-'));
  directories.push(directory);
  return directory;
}
afterEach(() => {
  for (const directory of directories.splice(0)) {
    const resolved = realpathSync(directory);
    if (path.dirname(resolved) !== realpathSync(os.tmpdir()) || !path.basename(resolved).startsWith('baytmiftah-scanner-test-')) throw new Error('Unexpected fixture directory.');
    rmSync(resolved, { recursive: true, force: true });
  }
});

describe('TruffleHog integration', () => {
  it('verifies pinned archives and refuses changed bytes', () => {
    const bytes = Buffer.from('fixture');
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(() => verifyArchive(bytes, digest)).not.toThrow();
    expect(() => verifyArchive(Buffer.from('changed'), digest)).toThrow('checksum mismatch');
    expect(trufflehogAsset('win32', 'x64').name).toContain('3.100.1_windows_amd64');
    expect(trufflehogAsset('linux', 'arm64').sha256).toHaveLength(64);
    expect(() => trufflehogAsset('unknown', 'x64')).toThrow();
  });

  it('uses the Windows local-repository workaround and disables verification', () => {
    expect(localGitSource('C:\\project folder\\app', 'win32')).toBe('file://C:/project folder/app');
    expect(localGitSource('/tmp/project folder', 'linux')).toMatch(/\/tmp\/project%20folder$/);
    expect(SCAN_FLAGS).toContain('--no-verification');
    expect(SCAN_FLAGS).toContain('--no-update');
    expect(SCAN_FLAGS).toContain('--fail-on-scan-errors');
  });

  it('removes secret values, author data and extra scanner fields', () => {
    const report = redactFinding({ DetectorName: 'Postgres', Raw: 'private-fixture-value', RawV2: 'other-private-value', ExtraData: { leaked: 'private-value' }, SourceMetadata: { Data: { Git: { file: 'src/main.ts', line: 7, commit: 'a'.repeat(40), email: 'private@example.invalid' } } } }, { scope: 'git' });
    expect(report).toEqual({ scope: 'git', detector: 'Postgres', file: 'src/main.ts', line: 7, commit: 'a'.repeat(40), verification: 'disabled' });
    expect(JSON.stringify(report)).not.toContain('private');
    expect(() => redactFinding({ DetectorName: 'URI', SourceMetadata: { Data: { Git: { file: '../outside' } } } })).toThrow();
  });

  it('allows only an exact reviewed fixture value, file and detector', () => {
    const raw = ['https:/', '/user:pass@app.baytmiftah.com'].join('');
    const finding = { file: 'supabase/functions/_shared/cors.test.ts', detector: 'URI' };
    expect(isReviewedFixture(finding, raw)).toBe(true);
    expect(isReviewedFixture(finding, raw + 'changed')).toBe(false);
    expect(isReviewedFixture({ ...finding, file: 'src/main.ts' }, raw)).toBe(false);
    expect(isReviewedFixture({ ...finding, detector: 'Postgres' }, raw)).toBe(false);
  });

  it('does not mark errors, unexplained finding exits or partial scans clean', () => {
    expect(assessScan({ exitCode: 0, findingCount: 0 })).toBe('PASS');
    expect(assessScan({ exitCode: 183, findingCount: 0, ignoredCount: 1 })).toBe('PASS');
    for (const extra of [{ exitCode: 1 }, { exitCode: 183 }, { errors: 1 }, { complete: false }, { exitCode: null }]) expect(assessScan({ exitCode: 0, findingCount: 0, ...extra })).toBe('UNVERIFIED');
    expect(assessScan({ exitCode: 1, findingCount: 1, errors: 1 })).toBe('FAIL');
  });

  it('includes uncommitted and tracked ignored files while excluding local private files', () => {
    const root = fixture();
    const git = args => { const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); expect(result.status).toBe(0); };
    git(['init', '-q']);
    writeFileSync(path.join(root, '.gitignore'), 'private.env\ntracked.private\n');
    writeFileSync(path.join(root, 'private.env'), 'local fixture');
    writeFileSync(path.join(root, 'tracked.private'), 'tracked fixture');
    writeFileSync(path.join(root, 'untracked.ts'), 'export const x=1;');
    git(['add', '.gitignore']);
    git(['add', '-f', 'tracked.private']);
    const snapshot = snapshotWorktree(root);
    try {
      expect(existsSync(path.join(snapshot.directory, 'private.env'))).toBe(false);
      expect(readFileSync(path.join(snapshot.directory, 'tracked.private'), 'utf8')).toBe('tracked fixture');
      expect(existsSync(path.join(snapshot.directory, 'untracked.ts'))).toBe(true);
      expect(existsSync(path.join(snapshot.directory, '.git'))).toBe(false);
    } finally { removeSnapshot(snapshot.directory); }
  });

  it('redacts actual child-process output and keeps unknown findings blocking', async () => {
    const root = fixture();
    const raw = 'sensitive-fixture-value';
    const result = { DetectorName: 'URI', Raw: raw, SourceMetadata: { Data: { Git: { file: 'src/example.ts', line: 3 } } } };
    writeFileSync(path.join(root, 'git'), `process.stdout.write(${JSON.stringify(JSON.stringify(result) + '\n')});process.stderr.write(${JSON.stringify(raw)});process.exit(183);`);
    const report = await scanWithTrufflehog(process.execPath, root, { scope: 'git' });
    expect(report.status).toBe('FAIL');
    expect(report.findingCount).toBe(1);
    expect(JSON.stringify(report)).not.toContain(raw);
  });
});
