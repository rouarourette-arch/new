const { Client } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const client = new Client({ connectionString: process.env.DATABASE_URL });

async function run() {
  await client.connect();
  const tasks = await client.query('SELECT id, title FROM tasks;');
  console.log('Tasks:', tasks.rows);
  const assignees = await client.query('SELECT * FROM "_TaskAssignees";');
  console.log('TaskAssignees records (A=taskId, B=userId):', assignees.rows);
  await client.end();
}

run().catch(console.error);
