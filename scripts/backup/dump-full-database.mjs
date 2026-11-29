import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { getDbConfig } from './lib/db-config.mjs';
import { loadProjectEnv } from '../load-project-env.mjs';

export const POSTGRES_IMAGE = 'supabase/postgres:17.6.1.136';

/** A consistent native dump includes auth, private schemas, policies and functions. */
export async function dumpFullDatabase(outputDir, env = loadProjectEnv()) {
  fs.mkdirSync(outputDir, { recursive: true });
  const config = getDbConfig(env);
  const parsed = config.connectionString ? new URL(config.connectionString) : null;
  const pgEnv = {
    PGHOST: parsed?.hostname || config.host,
    PGPORT: String(parsed?.port || config.port || 5432),
    PGUSER: parsed ? decodeURIComponent(parsed.username) : config.user,
    PGPASSWORD: parsed ? decodeURIComponent(parsed.password) : config.password,
    PGDATABASE: parsed?.pathname.slice(1) || config.database || 'postgres',
    PGSSLMODE: 'verify-full',
    PGCONNECT_TIMEOUT: '15',
    PGSSLROOTCERT: '/etc/ssl/certs/ca-certificates.crt',
  };
  const mounts = ['--volume', `${path.resolve(outputDir)}:/backup`];
  if (env.SUPABASE_DB_SSL_ROOT_CERT) {
    mounts.push('--volume', `${path.resolve(env.SUPABASE_DB_SSL_ROOT_CERT)}:/run/db-ca.pem:ro`);
    pgEnv.PGSSLROOTCERT = '/run/db-ca.pem';
  }
  const client = new pg.Client(config);
  await client.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows: snapshots } = await client.query("SELECT pg_export_snapshot() AS id");
    const snapshot = snapshots[0].id;
    const { rows } = await client.query("SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname");
    fs.writeFileSync(path.join(outputDir, 'database-roles.json'), JSON.stringify(rows.map(row => row.rolname)));
    const { rows: tables } = await client.query("SELECT table_schema,table_name FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1,2");
    const counts = [];

    for (const table of tables) {
      const quote = value => '"' + value.replaceAll('"', '""') + '"';
      await client.query('SAVEPOINT table_count');
      try {
        const { rows: result } = await client.query(`SELECT count(*)::int AS count FROM ${quote(table.table_schema)}.${quote(table.table_name)}`);
        counts.push({ schema: table.table_schema, table: table.table_name, rows: result[0].count });
      } catch (error) {
        await client.query('ROLLBACK TO SAVEPOINT table_count');
        if (error.code !== '42501') throw error;
        // Managed extension internals may not grant the project role SELECT.
        counts.push({ schema: table.table_schema, table: table.table_name, excludedFromCount: true });
      }
      await client.query('RELEASE SAVEPOINT table_count');
    }
    fs.writeFileSync(path.join(outputDir, 'native-database-manifest.json'), JSON.stringify({ capturedAt: new Date().toISOString(), tables: counts }, null, 2));
  const args = ['run', '--rm', ...mounts, ...Object.keys(pgEnv).flatMap(name => ['--env', name]), '--entrypoint', 'pg_dump', POSTGRES_IMAGE, '--format=custom', '--snapshot=' + snapshot, '--no-owner', '--file=/backup/database.full.dump'];
  const result = spawnSync('docker', args, { env: { ...process.env, ...pgEnv }, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (result.status !== 0) {
    // Native errors are kept local; connection credentials never enter arguments.
    fs.writeFileSync(path.join(outputDir, 'native-dump-error.log'), result.stderr || result.error?.message || 'Native dump failed');
    throw new Error('Native database dump failed; inspect the local native-dump-error.log');
  }
  return { file: 'database.full.dump', bytes: fs.statSync(path.join(outputDir, 'database.full.dump')).size, tables: counts.filter(item => !item.excludedFromCount).length };
  } finally { await client.query('ROLLBACK').catch(() => {}); await client.end(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) throw new Error('Output directory required');
  console.log(JSON.stringify(await dumpFullDatabase(dir)));
}
