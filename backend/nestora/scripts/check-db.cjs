const { Client } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const p = await client.query('SELECT count(*) FROM permissions');
  const r = await client.query('SELECT count(*) FROM roles');
  const m = await client.query('SELECT count(*) FROM "_PermissionToRole"');
  const a = await client.query('SELECT count(*) FROM platform_admins');
  console.log('Seeded database verification:');
  console.log('Permissions count:', p.rows[0].count);
  console.log('Roles count:', r.rows[0].count);
  console.log('Role-Permission links count:', m.rows[0].count);
  console.log('Platform Admins count:', a.rows[0].count);
  await client.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
