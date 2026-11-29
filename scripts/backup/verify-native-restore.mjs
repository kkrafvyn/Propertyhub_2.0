import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { POSTGRES_IMAGE } from './dump-full-database.mjs';

/** All restore writes are confined to a new network-isolated disposable container. */
export async function verifyNativeRestore(databaseDir, evidenceFile) {
  const name = `baytmiftah-restore-${Date.now()}`;
  const password = crypto.randomBytes(32).toString('hex');
  const docker = (args, options = {}) => spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, ...options });
  const start = docker(['run', '--rm', '-d', '--network', 'none', '--name', name, '--env', 'POSTGRES_PASSWORD', '--volume', `${path.resolve(databaseDir)}:/backup:ro`, POSTGRES_IMAGE, 'postgres', '-c', 'config_file=/etc/postgresql/postgresql.conf', '-c', 'cron.database_name=recovery', '-c', 'cron.launch_active_jobs=off'], { env: { ...process.env, POSTGRES_PASSWORD: password } });
  if (start.status !== 0) throw new Error('Isolated restore container could not start');
  const id = start.stdout.trim();
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Unexpected restore container identifier');
  const evidence = { checkedAt: new Date().toISOString(), isolated: true, network: 'none', restored: false, tablesCompared: 0, rowsCompared: 0, mismatches: [] };
  const exec = args => docker(['exec', '--user', 'postgres', id, ...args]);
  const sql = (query, db = 'postgres') => exec(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'supabase_admin', '-d', db, '-Atc', query]);
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      const main = exec(['cat', '/proc/1/comm']);
      const probe = exec(['pg_isready', '-U', 'postgres']);
      evidence.startupProbe = { main: main.stdout.trim(), mainStatus: main.status, databaseStatus: probe.status };
      if (main.stdout.trim().includes('postgres') && probe.status === 0) { ready = true; break; }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if (!ready) throw new Error('Isolated PostgreSQL did not become ready');
    const roles = JSON.parse(fs.readFileSync(path.join(databaseDir, 'database-roles.json'), 'utf8'));
    const existing = sql('SELECT rolname FROM pg_roles;');
    if (existing.status !== 0) throw new Error('Recovery administrator could not connect');
    const existingRoles = new Set(existing.stdout.trim().split('\n'));
    for (const role of roles) {
      if (existingRoles.has(role)) continue;
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(role)) throw new Error('Unsupported role identifier in recovery archive');
      const created = sql(`DO $$ BEGIN CREATE ROLE "${role}" NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`);
      if (created.status !== 0) { fs.writeFileSync(evidenceFile + '.restore-error.log', created.stderr); throw new Error('Recovery roles could not be prepared'); }
    }
    if (sql('CREATE DATABASE recovery TEMPLATE template0;').status !== 0) throw new Error('Recovery database could not be created');
    const restored = exec(['pg_restore', '--exit-on-error', '--no-owner', '-U', 'supabase_admin', '-d', 'recovery', '/backup/database.full.dump']);
    if (restored.status !== 0) {
      fs.writeFileSync(evidenceFile + '.restore-error.log', restored.stderr || restored.error?.message || 'Restore failed');
      throw new Error('Native restore failed; local restore-error.log contains details');
    }
    const manifestPath = fs.existsSync(path.join(databaseDir, 'native-full-manifest.json')) ? 'native-full-manifest.json' : 'native-database-manifest.json';
    const manifest = JSON.parse(fs.readFileSync(path.join(databaseDir, manifestPath), 'utf8'));
    for (const table of manifest.tables.filter(table => !table.excludedFromCount)) {
      const quote = value => '"' + value.replaceAll('"', '""') + '"';
      const result = sql(`SELECT count(*) FROM ${quote(table.schema)}.${quote(table.table)};`, 'recovery');
      if (result.status !== 0) throw new Error('A restored table could not be checked');
      const count = Number(result.stdout.trim());
      evidence.tablesCompared++;
      evidence.rowsCompared += count;
      if (count !== table.rows) evidence.mismatches.push({ schema: table.schema, table: table.table, expected: table.rows, actual: count });
    }
    evidence.restored = evidence.mismatches.length === 0;
    if (!evidence.restored) throw new Error('Restored row counts do not match the consistent snapshot');
    return evidence;
  } finally {
    if (!evidence.restored) { const logs = docker(['logs', '--tail', '70', id]); fs.writeFileSync(evidenceFile + '.container.log', logs.stdout + logs.stderr); }
    fs.writeFileSync(evidenceFile, JSON.stringify(evidence, null, 2));
    // The exact ID came from this invocation, never a user/container-name pattern.
    docker(['stop', '--timeout', '2', id]);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2] || !process.argv[3]) throw new Error('Database directory and evidence file required');
  console.log(JSON.stringify(await verifyNativeRestore(process.argv[2], process.argv[3])));
}
