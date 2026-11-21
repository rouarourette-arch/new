const { Client } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const client = new Client({ connectionString: process.env.DATABASE_URL });

async function run() {
  await client.connect();
  const users = await client.query('SELECT id, "fullName", email, "isActive" FROM users;');
  console.log('Users (' + users.rows.length + '):', users.rows);
  const workspaces = await client.query('SELECT id, name, status FROM workspaces;');
  console.log('Workspaces (' + workspaces.rows.length + '):', workspaces.rows);
  const households = await client.query('SELECT "workspaceId", name FROM households;');
  console.log('Households (' + households.rows.length + '):', households.rows);
  const buildings = await client.query('SELECT "workspaceId", address, city FROM buildings;');
  console.log('Buildings (' + buildings.rows.length + '):', buildings.rows);
  await client.end();
}

run().catch(console.error);

