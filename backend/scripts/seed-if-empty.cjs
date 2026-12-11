/**
 * Idempotent production bootstrapper for hosts without interactive shells (e.g. Render Free).
 * Runs prisma/seed.ts ONLY when the Hospital table is completely empty, preserving live edits on restarts.
 */
const { PrismaClient } = require('@prisma/client');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

async function main() {
  const prisma = new PrismaClient();
  try {
    const hospitalCount = await prisma.hospital.count();
    if (hospitalCount > 0) {
      console.log(`[QCare Bootstrap] Database already has ${hospitalCount} hospital(s); skipping seed.`);
      return;
    }

    if (!process.env.SEED_STAFF_PASSWORD || !process.env.SEED_STATION_PIN) {
      console.warn('[QCare Bootstrap] Empty DB detected, skipping seed because SEED_STAFF_PASSWORD / SEED_STATION_PIN are unset.');
      return;
    }

    console.log('[QCare Bootstrap] Empty database detected — running initial seed...');
    const tsxBin = path.resolve(__dirname, '../node_modules/tsx/dist/cli.mjs');
    const seedPath = path.resolve(__dirname, '../prisma/seed.ts');
    execFileSync(process.execPath, [tsxBin, seedPath], { stdio: 'inherit' });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[QCare Bootstrap] Failed:', err);
  process.exit(1);
});
