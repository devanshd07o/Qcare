const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

test('PostgreSQL schema and baseline migration stay strictly in sync with schema.prisma', () => {
  const root = path.resolve(__dirname, '..');

  // Verify parity + Prisma validate (automatically uses placeholder postgres:// URL if local .env uses SQLite)
  execFileSync(process.execPath, [path.join(root, 'scripts', 'sync-postgres-schema.cjs'), '--check'], {
    cwd: root,
    stdio: 'pipe',
  });

  const migrationsDir = path.join(root, 'prisma', 'postgres', 'migrations');
  const lockContent = readFileSync(path.join(migrationsDir, 'migration_lock.toml'), 'utf8');
  assert.match(lockContent, /provider\s*=\s*"postgresql"/);

  const sqliteSchema = readFileSync(path.join(root, 'prisma', 'schema.prisma'), 'utf8');
  const pgSql = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => readFileSync(path.join(migrationsDir, entry.name, 'migration.sql'), 'utf8'))
    .join('\n');

  const models = [...sqliteSchema.matchAll(/^model\s+([A-Za-z0-9_]+)\s*\{/gm)].map((m) => m[1]);
  assert.ok(models.length >= 13, 'Expected at least 13 Prisma models in schema.prisma');

  for (const model of models) {
    assert.ok(
      pgSql.includes(`CREATE TABLE "${model}"`),
      `Missing PostgreSQL CREATE TABLE "${model}" across migrations`,
    );
  }
});
