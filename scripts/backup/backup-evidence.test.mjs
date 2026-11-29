import { describe, it, expect } from 'vitest';
import { assessBackupEvidence, backupConfiguration } from './lib/backup-evidence.mjs';
describe('backup readiness evidence', () => {
  const now = Date.now();
  const good = { status:'completed', completedAt:new Date(now).toISOString(), database:true, storage:true, offsite:true, integrityVerified:true, databaseRestored:true };
  it('requires fresh complete backup and actual restore evidence', () => {
    expect(assessBackupEvidence(good,{now}).ok).toBe(true);
    expect(assessBackupEvidence({...good,databaseRestored:false},{now}).ok).toBe(false);
    expect(assessBackupEvidence({...good,completedAt:new Date(now-31*3600000).toISOString()},{now}).ok).toBe(false);
    expect(assessBackupEvidence({...good,offsite:false},{now}).ok).toBe(false);
  });
  it('never treats missing, skipped, disabled or failed as a backup', () => {
    for(const status of ['skipped','disabled','failed']) expect(assessBackupEvidence({...good,status},{now}).ok).toBe(false);
    expect(assessBackupEvidence(null,{now}).ok).toBe(false);
    expect(backupConfiguration({}).status).toBe('failed');
    expect(backupConfiguration({BACKUP_ENABLED:'false'}).status).toBe('disabled');
  });
  it('accepts an encrypted GitHub destination without requiring an S3 subscription', () => {
    const env = { SUPABASE_DB_PASSWORD: 'fixture', SUPABASE_SERVICE_ROLE_KEY: 'fixture', BACKUP_GITHUB_REPOSITORY: 'owner/private-backups', BACKUP_ENCRYPTION_KEY: 'ab'.repeat(32) };
    expect(backupConfiguration(env).status).toBe('ready');
    expect(backupConfiguration({...env, BACKUP_ENCRYPTION_KEY: ''}).status).toBe('failed');
    expect(backupConfiguration({...env, BACKUP_ENCRYPTION_KEY: 'short'}).status).toBe('failed');
  });
});
