/**
 * Add or repair only the demo Provider identities and assignment records.
 * Requires the existing demo household/building and roles to have been seeded.
 * Safe to re-run: every changed row is scoped to the two dedicated demo
 * provider accounts and their provider assignment records.
 */
const { Client } = require('pg');
const path = require('path');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const PASSWORD = 'NestoraDemo2026!';
const LIVING = '10000000-0000-4000-8000-000000000001';
const BUILDING = '10000000-0000-4000-8000-000000000002';
const LIVING_PROFILE = 'a0000000-0000-4000-8000-000000000002';
const BUILDING_PROFILE = 'a0000000-0000-4000-8000-000000000003';
const LIVING_ASSIGNMENT = 'a2000000-0000-4000-8000-000000000001';
const BUILDING_ASSIGNMENT = 'a2000000-0000-4000-8000-000000000002';
const LIVING_ROLE = 'a4000000-0000-4000-8000-000000000001';

async function upsert(client, table, row, keys = ['id']) {
  const columns = Object.keys(row);
  const values = Object.values(row);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  const conflict = keys.map(key => `"${key}"`).join(', ');
  const updates = columns.filter(column => !keys.includes(column)).map(column => `"${column}" = EXCLUDED."${column}"`);
  await client.query(`INSERT INTO "${table}" (${columns.map(column => `"${column}"`).join(', ')}) VALUES (${placeholders.join(', ')}) ON CONFLICT (${conflict}) ${updates.length ? `DO UPDATE SET ${updates.join(', ')}` : 'DO NOTHING'}`, values);
}

async function getOrCreateDemoUser(client, email, fullName, phone, hash) {
  const found = await client.query('SELECT id FROM users WHERE email = $1', [email]);
  const id = found.rows[0]?.id || require('crypto').randomUUID();
  await upsert(client, 'users', { id, fullName, email, passwordHash: hash, phone, isActive: true });
  await upsert(client, 'account_settings', { id: require('crypto').randomUUID(), userId: id, language: 'en', theme: 'system', emailNotifications: true, pushNotifications: true }, ['userId']);
  return id;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    const workspaceIds = await client.query('SELECT id FROM workspaces WHERE id = ANY($1::uuid[])', [[LIVING, BUILDING]]);
    if (workspaceIds.rowCount !== 2) throw new Error('Seed the existing demo Living and Building workspaces first.');
    const roles = await client.query('SELECT id FROM roles WHERE "workspaceId" IS NULL AND name = $1', ['PROVIDER']);
    if (!roles.rowCount) throw new Error('Run seed-core.cjs first to create the PROVIDER role.');

    await client.query(`INSERT INTO roles (id, name, description, "isCustom", "workspaceId") VALUES ($1, 'PROVIDER', 'Living household service provider', false, $2) ON CONFLICT ("workspaceId", name) DO NOTHING`, [LIVING_ROLE, LIVING]);
    const livingRole = await client.query(`SELECT id FROM roles WHERE "workspaceId" = $1 AND name = 'PROVIDER'`, [LIVING]);
    const livingPermissionIds = await client.query('SELECT id FROM permissions WHERE code = ANY($1::text[])', [['living:maintenance:view_assigned','living:maintenance:update_assigned']]);
    await client.query('DELETE FROM "_PermissionToRole" WHERE "B" = $1', [livingRole.rows[0].id]);
    for (const permission of livingPermissionIds.rows) await client.query('INSERT INTO "_PermissionToRole" ("A","B") VALUES ($1,$2) ON CONFLICT DO NOTHING', [permission.id,livingRole.rows[0].id]);

    const hash = await bcrypt.hash(PASSWORD, 12);
    const livingUser = await getOrCreateDemoUser(client, 'living.provider@nestora.demo', 'Nadia Home Services', '+21620000010', hash);
    const building = await client.query('SELECT id FROM users WHERE email = $1', ['provider@nestora.demo']);
    if (!building.rowCount) throw new Error('The existing Building Provider demo account is missing; run seed-demo.cjs first.');
    const buildingUser = building.rows[0].id;

    for (const [userId, workspaceId, roleId] of [[livingUser, LIVING, livingRole.rows[0].id], [buildingUser, BUILDING, roles.rows[0].id]]) {
      const membershipId = require('crypto').randomUUID();
      await upsert(client, 'memberships', { id: membershipId, userId, workspaceId, roleId, status: 'ACTIVE', joinedAt: new Date() }, ['userId', 'workspaceId']);
    }

    const now = new Date();
    await upsert(client, 'provider_profiles', { id: LIVING_PROFILE, userId: livingUser, displayName: 'Nadia Home Services', companyName: 'Nadia Home Services', contactName: 'Nadia Home Services', phone: '+21620000010', serviceCategories: ['PLUMBING', 'ELECTRICAL', 'GENERAL'], description: 'Demo Living household maintenance provider', isActive: true, createdAt: now, updatedAt: now }, ['userId']);
    await upsert(client, 'provider_profiles', { id: BUILDING_PROFILE, userId: buildingUser, displayName: 'Fares Maintenance', companyName: 'FixIt Services', contactName: 'Fares Maintenance', phone: '+21620000009', serviceCategories: ['ELECTRICAL', 'ELEVATOR', 'GENERAL'], description: 'Demo Building maintenance provider', isActive: true, createdAt: now, updatedAt: now }, ['userId']);
    await upsert(client, 'service_providers', { id: 'a0000000-0000-4000-8000-000000000001', companyName: 'FixIt Services', contactName: 'Fares Maintenance', phone: '+21620000009', email: 'provider@nestora.demo', userId: buildingUser });
    await upsert(client, 'provider_assignments', { id: LIVING_ASSIGNMENT, providerProfileId: LIVING_PROFILE, workspaceId: LIVING, status: 'APPROVED', requestMessage: 'Seeded Living provider assignment', reviewerId: (await client.query('SELECT id FROM users WHERE email = $1', ['living.owner@nestora.demo'])).rows[0]?.id, reviewedAt: now, createdAt: now, updatedAt: now });
    await upsert(client, 'provider_assignments', { id: BUILDING_ASSIGNMENT, providerProfileId: BUILDING_PROFILE, workspaceId: BUILDING, status: 'APPROVED', requestMessage: 'Existing seeded Building provider relationship', reviewerId: (await client.query('SELECT id FROM users WHERE email = $1', ['building.owner@nestora.demo'])).rows[0]?.id, reviewedAt: now, createdAt: now, updatedAt: now });
    const livingOwnerId = (await client.query('SELECT id FROM users WHERE email = $1', ['living.owner@nestora.demo'])).rows[0]?.id;
    const buildingOwnerId = (await client.query('SELECT id FROM users WHERE email = $1', ['building.owner@nestora.demo'])).rows[0]?.id;
    await client.query('INSERT INTO provider_assignment_events (id, "assignmentId", "actorId", status) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING', ['a3000000-0000-4000-8000-000000000001', LIVING_ASSIGNMENT, livingOwnerId, 'APPROVED']);
    await client.query('INSERT INTO provider_assignment_events (id, "assignmentId", "actorId", status) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING', ['a3000000-0000-4000-8000-000000000002', BUILDING_ASSIGNMENT, buildingOwnerId, 'APPROVED']);
    await client.query('UPDATE household_maintenance SET "providerAssignmentId" = $1 WHERE id = $2 AND "householdId" = $3', [LIVING_ASSIGNMENT, '77000000-0000-4000-9000-000000000001', LIVING]);
    await client.query('COMMIT');
    console.log('Provider demo accounts and assignment links are ready.');
    console.log(`Demo password for the dedicated accounts: ${PASSWORD}`);
    console.log('Living: living.provider@nestora.demo → Demo Shared Home');
    console.log('Building: provider@nestora.demo → Demo Residence');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch(error => { console.error('Provider demo seed failed:', error.message); process.exitCode = 1; });
