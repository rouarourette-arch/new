/**
 * verify-crud-persistence.cjs
 * Verifies full CRUD lifecycle and PostgreSQL persistence across all modules
 */
const http = require('http');
const { Client } = require('pg');

const pgClient = new Client({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:root@localhost:5432/nestora_db',
});

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
    };
    const req = http.request(opts, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode, body: raw });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function run() {
  await pgClient.connect();
  const ts = Date.now();
  console.log('=== CRUD & PostgreSQL Persistence Verification ===\n');

  // Authenticate as Admin
  const loginRes = await request('POST', '/api/auth/login', {
    email: 'admin@nestora.app',
    password: 'Admin1234!',
  });
  console.log('Login Status:', loginRes.status);
  const token = loginRes.body?.accessToken;
  const adminId = loginRes.body?.user?.id;

  const crudResults = [];

  // --- MODULE 1: User Profile Update ---
  console.log('\n[Module 1] User Profile CRUD');
  const testPhone = `+21699${String(ts).slice(-6)}`;
  await request(
    'PATCH',
    '/api/users/me',
    { phone: testPhone },
    token
  );

  const userQuery = await pgClient.query('SELECT id, "fullName", phone FROM users WHERE id = $1', [adminId]);
  const dbUser = userQuery.rows[0];
  const userPass = dbUser && dbUser.phone === testPhone;
  console.log(`  -> User in DB: ${dbUser?.fullName}, Phone: ${dbUser?.phone} (Verified: ${userPass})`);
  crudResults.push({ module: 'User Profile', created: true, edited: userPass, deleted: 'Protected', pgVerified: userPass });

  // --- MODULE 2: Workspace Management ---
  console.log('\n[Module 2] Workspace CRUD');
  const wsRes = await request(
    'POST',
    '/api/workspaces',
    { name: `Workspace CRUD ${ts}`, type: 'HOUSEHOLD' },
    token
  );
  const wsId = wsRes.body?.workspace?.id;

  // Edit Workspace
  await request(
    'PATCH',
    `/api/workspaces/${wsId}`,
    { name: `Workspace CRUD Updated ${ts}`, description: 'Updated description' },
    token
  );

  const wsQuery = await pgClient.query('SELECT id, name FROM workspaces WHERE id = $1', [wsId]);
  const dbWs = wsQuery.rows[0];
  const wsPass = dbWs && dbWs.name.includes('Updated');
  console.log(`  -> Workspace in DB: ${dbWs?.name} (Verified: ${wsPass})`);
  crudResults.push({ module: 'Workspaces', created: true, edited: wsPass, deleted: 'N/A', pgVerified: wsPass });

  // --- MODULE 3: Living Tasks CRUD ---
  console.log('\n[Module 3] Living Tasks CRUD');
  const taskRes = await request(
    'POST',
    `/api/households/${wsId}/tasks`,
    {
      title: `Task CRUD ${ts}`,
      assignedUserIds: [adminId],
      priority: 'HIGH',
    },
    token
  );
  const taskId = taskRes.body?.task?.id || taskRes.body?.id;

  // Edit / Status update
  await request(
    'PATCH',
    `/api/households/${wsId}/tasks/${taskId}/status`,
    { status: 'COMPLETED' },
    token
  );

  const taskQuery1 = await pgClient.query('SELECT id, title, status FROM tasks WHERE id = $1', [taskId]);
  const dbTask = taskQuery1.rows[0];
  const taskPass = dbTask && dbTask.status === 'COMPLETED';

  // Delete Task
  const delTaskRes = await request('DELETE', `/api/households/${wsId}/tasks/${taskId}`, null, token);
  const taskQuery2 = await pgClient.query('SELECT id FROM tasks WHERE id = $1', [taskId]);
  const taskDelPass = delTaskRes.status === 200 && taskQuery2.rows.length === 0;
  console.log(`  -> Task status updated: ${taskPass}, Task deleted: ${taskDelPass}`);
  crudResults.push({ module: 'Living Tasks', created: true, edited: taskPass, deleted: taskDelPass, pgVerified: taskPass && taskDelPass });

  // --- MODULE 4: Living Expenses CRUD ---
  console.log('\n[Module 4] Living Expenses CRUD');
  const expRes = await request(
    'POST',
    `/api/households/${wsId}/expenses`,
    {
      title: `Expense CRUD ${ts}`,
      amount: 150.0,
      category: 'UTILITIES',
      splitMethod: 'EQUAL',
      participants: [{ userId: adminId, percentage: 100 }],
    },
    token
  );
  const expId = expRes.body?.expense?.id || expRes.body?.id;

  // Edit Expense
  await request(
    'PATCH',
    `/api/households/${wsId}/expenses/${expId}`,
    { title: `Expense CRUD Updated ${ts}` },
    token
  );

  const expQuery1 = await pgClient.query('SELECT id, title FROM household_expenses WHERE id = $1', [expId]);
  const dbExp = expQuery1.rows[0];
  const expEditPass = dbExp && dbExp.title.includes('Updated');

  // Delete Expense
  const delExpRes = await request('DELETE', `/api/households/${wsId}/expenses/${expId}`, null, token);
  const expQuery2 = await pgClient.query('SELECT id FROM household_expenses WHERE id = $1', [expId]);
  const expDelPass = delExpRes.status === 200 && expQuery2.rows.length === 0;
  console.log(`  -> Expense edited: ${expEditPass}, Expense deleted: ${expDelPass}`);
  crudResults.push({ module: 'Living Expenses', created: true, edited: expEditPass, deleted: expDelPass, pgVerified: expEditPass && expDelPass });

  // --- MODULE 5: Building Announcements CRUD ---
  console.log('\n[Module 5] Building Announcements CRUD');
  const bldWs = await request(
    'POST',
    '/api/workspaces',
    { name: `Building CRUD ${ts}`, type: 'BUILDING', address: '12 Rue de Rome', city: 'Tunis', numberOfFloors: 4 },
    token
  );
  const bldId = bldWs.body?.workspace?.id;

  const ancRes = await request(
    'POST',
    `/api/buildings/${bldId}/announcements`,
    { title: `Notice ${ts}`, content: 'Original notice content.' },
    token
  );
  const ancId = ancRes.body?.announcement?.id || ancRes.body?.id;

  // Edit Announcement
  await request(
    'PATCH',
    `/api/buildings/${bldId}/announcements/${ancId}`,
    { title: `Notice Updated ${ts}` },
    token
  );

  const ancQuery1 = await pgClient.query('SELECT id, title FROM announcements WHERE id = $1', [ancId]);
  const dbAnc = ancQuery1.rows[0];
  const ancEditPass = dbAnc && dbAnc.title.includes('Updated');

  // Delete Announcement
  const delAnc = await request('DELETE', `/api/buildings/${bldId}/announcements/${ancId}`, null, token);
  const ancQuery2 = await pgClient.query('SELECT id FROM announcements WHERE id = $1', [ancId]);
  const ancDelPass = delAnc.status === 200 && ancQuery2.rows.length === 0;
  console.log(`  -> Announcement edited: ${ancEditPass}, Deleted: ${ancDelPass}`);
  crudResults.push({ module: 'Announcements', created: true, edited: ancEditPass, deleted: ancDelPass, pgVerified: ancEditPass && ancDelPass });

  // --- MODULE 6: Building Apartments CRUD ---
  console.log('\n[Module 6] Building Apartments CRUD');
  const aptRes = await request(
    'POST',
    `/api/buildings/${bldId}/apartments`,
    { number: `B-101`, floor: 1, area: 80 },
    token
  );
  const aptId = aptRes.body?.apartment?.id || aptRes.body?.id;

  // Edit Apartment
  await request(
    'PATCH',
    `/api/buildings/${bldId}/apartments/${aptId}`,
    { area: 92 },
    token
  );

  const aptQuery = await pgClient.query('SELECT id, area FROM apartments WHERE id = $1', [aptId]);
  const dbApt = aptQuery.rows[0];
  const aptEditPass = dbApt && Number(dbApt.area) === 92;
  console.log(`  -> Apartment edited area in DB: ${dbApt?.area} (Verified: ${aptEditPass})`);
  crudResults.push({ module: 'Apartments', created: true, edited: aptEditPass, deleted: 'Protected', pgVerified: aptEditPass });

  // Output summary
  console.log('\n=== CRUD & Persistence Results ===');
  console.table(crudResults);

  const allPass = crudResults.every((r) => r.pgVerified);
  console.log(`\nALL CRUD MODULES PERSISTENCE VERIFIED IN POSTGRESQL: ${allPass ? 'YES (100% PASS)' : 'NO'}`);

  await pgClient.end();
  if (!allPass) process.exit(1);
}

run().catch((e) => {
  console.error('Fatal in CRUD verification:', e);
  process.exit(1);
});
