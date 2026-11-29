import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { loadProjectEnv } from '../load-project-env.mjs';
import { backupDatabase } from './backup-database.mjs';
import { backupStorage } from './backup-storage.mjs';
import { snapshotConfigInventory } from './snapshot-config.mjs';
import { createBackupDir, writeJson } from './lib/paths.mjs';
import { dumpFullDatabase } from './dump-full-database.mjs';
import { verifyNativeRestore } from './verify-native-restore.mjs';
import { archiveHash, encryptArchive, decryptArchive } from './lib/encrypted-archive.mjs';

const env = loadProjectEnv();
const repo = env.BACKUP_GITHUB_REPOSITORY;
if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('A private GitHub backup repository is required');
const run = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${command} operation failed (exit ${result.status}); no successful backup recorded`);
  return result.stdout.trim();
};
// Refuse public backup targets, even when the bundle is encrypted.
const repository = JSON.parse(run('gh', ['repo', 'view', repo, '--json', 'isPrivate']));
if (repository.isPrivate !== true) throw new Error('Backup repository must be private');
const existing = process.argv.includes('--source') ? process.argv[process.argv.indexOf('--source') + 1] : null;
const outputDir = existing ? path.resolve(existing) : createBackupDir('private-offsite');
const evidence = { status: 'failed', startedAt: new Date().toISOString(), database: false, storage: false, offsite: false, integrityVerified: false, databaseRestored: false };
const client = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
try {
  if (!existing) {
    const database = await backupDatabase(outputDir);
    const storage = await backupStorage(outputDir);
    const configuration = snapshotConfigInventory(outputDir);
    const native = await dumpFullDatabase(path.join(outputDir, 'database'));
    writeJson(path.join(outputDir, 'backup-manifest.json'), { createdAt: new Date().toISOString(), database, storage, configuration, native });
  }
  fs.cpSync('supabase/functions', path.join(outputDir, 'configuration', 'functions'), { recursive: true, filter: source => !path.basename(source).startsWith('.env') });
  const manifest = JSON.parse(fs.readFileSync(path.join(outputDir, 'backup-manifest.json'), 'utf8'));
  if (!manifest.database?.tables?.length || !Array.isArray(manifest.storage?.buckets) || manifest.storage.buckets.some(bucket => bucket.failed > 0 || bucket.downloaded !== bucket.objects)) throw new Error('A complete database and storage backup is required');
  const databaseDir = path.join(outputDir, 'database');
  const snapshotFile = fs.existsSync(path.join(databaseDir, 'native-full-manifest.json')) ? 'native-full-manifest.json' : 'native-database-manifest.json';
  const capturedAt = JSON.parse(fs.readFileSync(path.join(databaseDir, snapshotFile), 'utf8')).capturedAt;
  const snapshotAge = Date.now() - Date.parse(capturedAt);
  if (!Number.isFinite(snapshotAge) || snapshotAge < -300000 || snapshotAge > 30 * 3600000) throw new Error('Database snapshot is stale or invalid');
  evidence.snapshotCapturedAt = capturedAt;
  const restore = await verifyNativeRestore(path.join(outputDir, 'database'), path.join(outputDir, 'native-restore-evidence.json'));
  if (!restore.restored) throw new Error('An isolated restore must pass before upload');
  evidence.database = true;
  evidence.storage = true;
  evidence.databaseRestored = true;
  evidence.tablesRestored = restore.tablesCompared;
  evidence.rowsRestored = restore.rowsCompared;
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'baytmiftah-offsite-'));
  const archive = path.join(staging, 'backup.tar.gz');
  run('tar', ['-czf', archive, '--exclude=*.log', '--exclude=native-data', '--exclude=database.schema.dump', '-C', outputDir, '.']);
  const encrypted = path.join(staging, 'backup.tar.gz.enc');
  const cryptoEvidence = await encryptArchive(archive, encrypted, env.BACKUP_ENCRYPTION_KEY);
  const tag = 'recovery-' + new Date().toISOString().replace(/[:.]/g, '-');
  run('gh', ['release', 'create', tag, encrypted, '--repo', repo, '--title', 'Encrypted recovery copy ' + tag.slice(9), '--notes', 'AES-256-GCM encrypted database, storage and configuration backup. Restore and download integrity verified before reporting success.', '--latest=false']);
  const download = path.join(staging, 'download');
  fs.mkdirSync(download);
  run('gh', ['release', 'download', tag, '--repo', repo, '--pattern', 'backup.tar.gz.enc', '--dir', download]);
  const retrieved = path.join(download, 'backup.tar.gz.enc');
  if (await archiveHash(retrieved) !== cryptoEvidence.sha256) throw new Error('Offsite download checksum mismatch');
  const recovered = path.join(download, 'verified.tar.gz');
  await decryptArchive(retrieved, recovered, env.BACKUP_ENCRYPTION_KEY);
  if (await archiveHash(recovered) !== await archiveHash(archive)) throw new Error('Recovered archive does not match the verified original');
  Object.assign(evidence, { status: 'completed', completedAt: new Date().toISOString(), offsite: true, integrityVerified: true, encrypted: true, algorithm: cryptoEvidence.algorithm, sha256: cryptoEvidence.sha256, bytes: cryptoEvidence.bytes, repository: repo, releaseTag: tag });
  writeJson(path.join(outputDir, 'offsite-verification.json'), evidence);
  run('gh', ['release', 'upload', tag, path.join(outputDir, 'offsite-verification.json'), '--repo', repo]);
} catch (error) {
  evidence.reason = error instanceof Error ? error.message : 'Backup verification failed';
  process.exitCode = 1;
} finally {
  writeJson('backups/latest-run.json', evidence);
  const { error } = await client.from('operational_events').insert({ service: 'offsite-backup', event_type: 'backup_result', severity: evidence.status === 'completed' ? 'info' : 'error', message: `Private encrypted backup ${evidence.status}`, metadata: evidence });
  if (error) { process.exitCode = 1; console.error('Backup evidence could not be recorded'); }
  console.log(JSON.stringify(evidence, null, 2));
}
