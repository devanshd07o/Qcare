/**
 * Keeps backend/prisma/postgres/schema.prisma strictly synchronized with
 * backend/prisma/schema.prisma (SQLite source of truth for local dev/tests).
 *
 * Usage:
 *   node scripts/sync-postgres-schema.cjs          # regenerate postgres schema
 *   node scripts/sync-postgres-schema.cjs --check  # fail on drift or invalid schema
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const PRISMA_DIR = path.resolve(__dirname, '../prisma');
const SOURCE_SCHEMA = path.join(PRISMA_DIR, 'schema.prisma');
const TARGET_SCHEMA = path.join(PRISMA_DIR, 'postgres', 'schema.prisma');

const HEADER_BANNER =
  '// AUTO-GENERATED from ../schema.prisma for PostgreSQL production deployments.\n' +
  '// Do not edit manually; run `npm run db:sync:postgres` after editing schema.prisma.\n\n';

function buildPostgresSchema(sqliteSource) {
  const normalized = sqliteSource.replace(/\r\n/g, '\n');
  const swapped = normalized.replace(
    /datasource\s+db\s*\{[\s\S]*?\}/,
    (block) => {
      if (!/provider\s*=\s*"sqlite"/.test(block)) {
        throw new Error('Expected datasource db { provider = "sqlite" } in schema.prisma');
      }
      return block.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
    },
  );
  if (swapped === normalized) {
    throw new Error('Failed to transform SQLite datasource provider to PostgreSQL');
  }
  return HEADER_BANNER + swapped;
}

function validatePostgresSchema() {
  const envUrl = process.env.DATABASE_URL || '';
  const validateUrl = envUrl.startsWith('postgres://') || envUrl.startsWith('postgresql://')
    ? envUrl
    : 'postgresql://placeholder:placeholder@localhost:5432/qcare';

  execFileSync(
    process.execPath,
    [require.resolve('prisma/build/index.js'), 'validate', '--schema', TARGET_SCHEMA],
    {
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: validateUrl },
    },
  );
}

const sourceText = fs.readFileSync(SOURCE_SCHEMA, 'utf8');
const expectedPostgres = buildPostgresSchema(sourceText);
const checkOnly = process.argv.includes('--check');

if (checkOnly) {
  if (!fs.existsSync(TARGET_SCHEMA)) {
    console.error('Missing prisma/postgres/schema.prisma. Run: npm run db:sync:postgres');
    process.exit(1);
  }
  const current = fs.readFileSync(TARGET_SCHEMA, 'utf8').replace(/\r\n/g, '\n');
  if (current !== expectedPostgres) {
    console.error('PostgreSQL schema drift detected! Run: npm run db:sync:postgres');
    process.exit(1);
  }
  validatePostgresSchema();
  console.log('OK: PostgreSQL schema synced and valid.');
  process.exit(0);
}

fs.mkdirSync(path.dirname(TARGET_SCHEMA), { recursive: true });
fs.writeFileSync(TARGET_SCHEMA, expectedPostgres, 'utf8');
validatePostgresSchema();
console.log(`Synced and validated ${path.relative(process.cwd(), TARGET_SCHEMA)}`);
