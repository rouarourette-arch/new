const { Client } = require('pg');

async function clean() {
  const c = new Client('postgresql://postgres:root@localhost:5432/nestora_db');
  await c.connect();

  const demoBuildingUsers = [
    'building.owner@nestora.demo',
    'manager@nestora.demo',
    'resident1@nestora.demo',
    'resident2@nestora.demo',
    'provider@nestora.demo',
  ];

  for (const email of demoBuildingUsers) {
    const userRes = await c.query('SELECT id FROM users WHERE email = $1', [email]);
    const userId = userRes.rows[0]?.id;
    if (userId) {
      const del = await c.query(
        `DELETE FROM memberships WHERE "userId" = $1 AND "workspaceId" != '10000000-0000-4000-8000-000000000002'`,
        [userId]
      );
      if (del.rowCount > 0) {
        console.log(`Cleaned up ${del.rowCount} extra memberships for ${email}`);
      }
    }
  }

  const demoLivingUsers = [
    'living.owner@nestora.demo',
    'roommate1@nestora.demo',
    'roommate2@nestora.demo',
    'roommate3@nestora.demo',
  ];

  for (const email of demoLivingUsers) {
    const userRes = await c.query('SELECT id FROM users WHERE email = $1', [email]);
    const userId = userRes.rows[0]?.id;
    if (userId) {
      const del = await c.query(
        `DELETE FROM memberships WHERE "userId" = $1 AND "workspaceId" != '10000000-0000-4000-8000-000000000001'`,
        [userId]
      );
      if (del.rowCount > 0) {
        console.log(`Cleaned up ${del.rowCount} extra memberships for ${email}`);
      }
    }
  }

  // Delete leftover test workspaces
  const delWs = await c.query(`
    DELETE FROM workspaces 
    WHERE id NOT IN ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')
      AND (
        name LIKE 'Test%' 
        OR name LIKE 'Updated%' 
        OR name LIKE 'E2E%' 
        OR name LIKE 'Verification%'
        OR status = 'ARCHIVED'
      )
  `);
  console.log('Removed test workspaces:', delWs.rowCount);

  await c.end();
}

clean().catch(console.error);
