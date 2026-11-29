# Encrypted recovery and owner alerts

The private operations repository is `kkrafvyn/baytmiftah-private-backups`.
It runs backups daily at 03:17 UTC and operational checks every 30 minutes.
GitHub schedules can be delayed. Private Actions uses the account's included
allowance; this setup does not purchase a paid plan.

Customer records are never committed. Release assets contain AES-256-GCM
encrypted database, storage and configuration archives. The 32-byte encryption
key is in the owner's ignored root `.env` and the private repository secret
`BACKUP_ENCRYPTION_KEY`. Keep an independent secure copy of that key. Losing it
makes the encrypted backups unrecoverable. Never paste it into chat or commit it.

Each successful run requires:

1. Database export, consistent full PostgreSQL snapshot and complete storage downloads.
2. Restore into a new, network-isolated, disposable Supabase PostgreSQL container.
3. Exact table row counts against the consistent snapshot.
4. Private release upload, download checksum, authenticated decryption and archive checksum.

Success and failure are recorded in `operational_events`, service `offsite-backup`.
Monitoring checks those records and records `scheduled-health` snapshots. Owner
alerts use `OPS_ALERT_EMAIL`, `NOTIFICATION_EMAIL_FROM` and `RESEND_API_KEY`.
Provider acceptance is distinct from confirmed delivery.

Manual backup from the configured source checkout:

```powershell
node scripts/backup/github-private-backup.mjs
node scripts/backup/check-evidence.mjs
```

For recovery, download the encrypted asset from the private release. Use
`decryptArchive` from `scripts/backup/lib/encrypted-archive.mjs` with the saved
key, then extract the authenticated archive to an isolated folder. Run
`scripts/backup/verify-native-restore.mjs <database-directory> <evidence-file>`
to restore and compare counts without touching production. Roles are recreated
without original login passwords. Storage objects and application secrets must
be restored separately during an approved recovery; the isolated database test
does not certify application failover or provider credentials.

The source checkout contains many unrelated uncommitted app changes. Only the
reviewed operations source is committed to the private operations repository.
When changing operations code here, deliberately sync and review its copy there.
