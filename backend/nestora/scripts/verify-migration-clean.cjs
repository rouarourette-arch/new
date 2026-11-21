#!/usr/bin/env node
/**
 * Stage 6 – Migration Verification on a clean test database.
 * Uses the same Postgres credentials as the dev DB but targets `nestora_migration_test`.
 * NEVER touches `nestora_db` (the development database).
 *
 * Run from: c:\Users\pc\Desktop\Pfe\backend\nestora
 *   node scripts/verify-migration-clean.cjs
 */

'use strict';

const { Client } = require('pg');
const { execSync } = require('child_process');
const path = require('path');

// The script lives at <nestora-dir>/scripts/verify-migration-clean.cjs
const NESTORA_DIR = path.resolve(__dirname, '..');
// The prisma config lives one level up from nestora
const BACKEND_DIR = path.resolve(NESTORA_DIR, '..');

const BASE_URL = 'postgresql://postgres:root@localhost:5432';
const TEST_DB = 'nestora_migration_test';
const TEST_URL = `${BASE_URL}/${TEST_DB}?schema=public`;

function exec(cmd, opts = {}) {
  return execSync(cmd, { stdio: 'pipe', ...opts }).toString().trim();
}

async function main() {
  // ── 1. Admin setup ──────────────────────────────────────────────────────────
  const admin = new Client({ connectionString: `${BASE_URL}/postgres` });
  await admin.connect();
  console.log('✅ Connected to postgres admin database');

  // Terminate any existing connections to test DB (safe reset)
  await admin.query(`
    SELECT pg_terminate_backend(pid)
    FROM pg_stat_activity
    WHERE datname = '${TEST_DB}' AND pid <> pg_backend_pid()
  `).catch(() => {});

  await admin.query(`DROP DATABASE IF EXISTS "${TEST_DB}"`);
  console.log('✅ Dropped existing test database (if any): ' + TEST_DB);

  await admin.query(`CREATE DATABASE "${TEST_DB}"`);
  console.log('✅ Created clean test database: ' + TEST_DB);
  await admin.end();

  // ── 2. Run migrate deploy against the test DB ──────────────────────────────
  const env = { ...process.env, DATABASE_URL: TEST_URL };
  console.log('\n📦 Running: prisma migrate deploy on ' + TEST_DB + ' ...');

  // Prisma CLI is installed in the parent backend directory, not in nestora sub-project
  const prismaBin = path.join(BACKEND_DIR, 'node_modules', '.bin', 'prisma.cmd');
  const prismaConfig = path.join(BACKEND_DIR, 'prisma7.config.ts');

  const deployOutput = exec(
    '"' + prismaBin + '" migrate deploy --config "' + prismaConfig + '"',
    { env, cwd: BACKEND_DIR }
  );
  console.log(deployOutput);

  // ── 3. Introspect the test DB ───────────────────────────────────────────────
  const testClient = new Client({ connectionString: TEST_URL });
  await testClient.connect();
  console.log('\n✅ Connected to test database: ' + TEST_DB);

  const tablesResult = await testClient.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);
  const tables = tablesResult.rows.map(r => r.table_name);
  console.log('\n📋 Tables created (' + tables.length + ' total):');
  tables.forEach(t => console.log('   • ' + t));

  const enumsResult = await testClient.query(`
    SELECT typname
    FROM pg_type
    WHERE typtype = 'e'
    ORDER BY typname
  `);
  const enums = enumsResult.rows.map(r => r.typname);
  console.log('\n📋 Enums created (' + enums.length + ' total):');
  enums.forEach(e => console.log('   • ' + e));

  // ── 4. Check migration status ───────────────────────────────────────────────
  const statusOutput = exec(
    '"' + prismaBin + '" migrate status --config "' + prismaConfig + '"',
    { env, cwd: BACKEND_DIR }
  );
  console.log('\n📊 Migration status:\n' + statusOutput);

  await testClient.end();

  // ── 5. Assert results ──────────────────────────────────────────────────────
  // The Prisma schema defines 7 explicit PostgreSQL enum types.
  // The 2 migrations together create 43 tables (including junction + _prisma_migrations).
  const EXPECTED_TABLE_MIN = 40;
  const EXPECTED_ENUM_EXACT = 7;

  if (tables.length < EXPECTED_TABLE_MIN) {
    throw new Error('FAIL: Expected at least ' + EXPECTED_TABLE_MIN + ' tables, got ' + tables.length);
  }
  if (enums.length !== EXPECTED_ENUM_EXACT) {
    throw new Error('FAIL: Expected exactly ' + EXPECTED_ENUM_EXACT + ' PostgreSQL enums, got ' + enums.length);
  }
  if (!statusOutput.includes('up to date')) {
    throw new Error('FAIL: prisma migrate status does not show "up to date"');
  }
  // Verify both migrations appeared in deploy output
  const deployedMigrations = (deployOutput.match(/20\d{12}_\w+/g) || []);
  if (deployedMigrations.length < 2) {
    throw new Error('FAIL: Expected 2 migrations deployed, got ' + deployedMigrations.length);
  }
  console.log('\n✅ All assertions passed:');
  console.log('   Tables: ' + tables.length + ' (>= ' + EXPECTED_TABLE_MIN + ')');
  console.log('   Enums: ' + enums.length + ' (= ' + EXPECTED_ENUM_EXACT + ')');
  console.log('   Deployed migrations: ' + deployedMigrations.length);
  console.log('   Status: up to date');

  // ── 6. Cleanup ──────────────────────────────────────────────────────────────
  const cleanup = new Client({ connectionString: `${BASE_URL}/postgres` });
  await cleanup.connect();
  await cleanup.query('DROP DATABASE IF EXISTS "' + TEST_DB + '"');
  await cleanup.end();
  console.log('\n✅ Test database ' + TEST_DB + ' cleaned up.');
  console.log('\n🎉 Migration verification PASSED.');
}

main().catch(err => {
  console.error('\n❌ Migration verification FAILED:', err.message);
  process.exit(1);
});
