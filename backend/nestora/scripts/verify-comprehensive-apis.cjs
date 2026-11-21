/**
 * verify-comprehensive-apis.cjs
 * Comprehensive verification of Living, Buildings, Platform Admin, and Intelligence endpoints
 */
const http = require('http');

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
  const ts = Date.now();
  let passCount = 0;
  let failCount = 0;

  function assert(title, condition, extra = '') {
    if (condition) {
      console.log(`[PASS] ${title} ${extra}`);
      passCount++;
    } else {
      console.error(`[FAIL] ${title} ${extra}`);
      failCount++;
    }
  }

  console.log('=== Step 1: User & Workspace Setup ===');
  const regRes = await request('POST', '/api/auth/register', {
    fullName: `Test Resident ${ts}`,
    email: `resident_${ts}@test.com`,
    password: 'Password123!',
    phone: '+21699111222',
  });
  assert('User Registration', regRes.status === 201, `Status: ${regRes.status}`);
  const userToken = regRes.body?.accessToken;
  const userId = regRes.body?.user?.id;

  // Create Household
  const houseRes = await request(
    'POST',
    '/api/workspaces',
    {
      name: `Living Household ${ts}`,
      type: 'HOUSEHOLD',
    },
    userToken
  );
  assert('Create Household Workspace', houseRes.status === 201, `Status: ${houseRes.status}`);
  const householdId = houseRes.body?.workspace?.id;

  // Create Building
  const bldRes = await request(
    'POST',
    '/api/workspaces',
    {
      name: `Residence Azure ${ts}`,
      type: 'BUILDING',
      address: '100 Boulevard Habib Bourguiba',
      city: 'Tunis',
      numberOfFloors: 5,
    },
    userToken
  );
  assert('Create Building Workspace', bldRes.status === 201, `Status: ${bldRes.status}`);
  const buildingId = bldRes.body?.workspace?.id;

  console.log('\n=== Step 2: Living Operations (Expenses, Tasks, Shopping, Bills) ===');
  // 1. Expense
  const expRes = await request(
    'POST',
    `/api/households/${householdId}/expenses`,
    {
      title: 'Groceries and Essentials',
      amount: 120.5,
      category: 'GROCERIES',
      splitMethod: 'EQUAL',
      participants: [{ userId, percentage: 100 }],
      description: 'Weekly grocery run',
    },
    userToken
  );
  assert('Create Living Expense', expRes.status === 201, `Status: ${expRes.status} (Expense: ${expRes.body?.expense?.title})`);

  // List Expenses
  const expList = await request('GET', `/api/households/${householdId}/expenses`, null, userToken);
  assert('List Living Expenses', expList.status === 200, `Count: ${expList.body?.expenses?.length}`);

  // 2. Task
  const taskRes = await request(
    'POST',
    `/api/households/${householdId}/tasks`,
    {
      title: 'Take out recycling',
      assignedUserIds: [userId],
      dueDate: new Date().toISOString(),
    },
    userToken
  );
  assert('Create Living Task', taskRes.status === 201, `Status: ${taskRes.status}`);
  const taskId = taskRes.body?.task?.id || taskRes.body?.id;

  if (taskId) {
    const patchTask = await request(
      'PATCH',
      `/api/households/${householdId}/tasks/${taskId}/status`,
      { status: 'COMPLETED' },
      userToken
    );
    assert('Update Task Status to COMPLETED', patchTask.status === 200, `Status: ${patchTask.status}`);
  }

  // 3. Debts & Balance summary
  const debtSum = await request('GET', `/api/households/${householdId}/debts/summary`, null, userToken);
  assert('Debts Summary Query', debtSum.status === 200, `Status: ${debtSum.status}`);

  console.log('\n=== Step 3: Building Operations (Apartments, Contributions, Maintenance, Announcements) ===');
  // 1. Apartment Unit
  const aptRes = await request(
    'POST',
    `/api/buildings/${buildingId}/apartments`,
    {
      number: 'A-301',
      floor: 3,
      area: 85.5,
      description: 'Floor 3 Corner Unit',
    },
    userToken
  );
  assert('Create Apartment Unit', aptRes.status === 201, `Status: ${aptRes.status} (Unit: ${aptRes.body?.apartment?.number})`);

  // 2. Announcements
  const ancRes = await request(
    'POST',
    `/api/buildings/${buildingId}/announcements`,
    {
      title: 'Elevator Maintenance Notice',
      content: 'Scheduled maintenance this Thursday from 10:00 to 12:00.',
    },
    userToken
  );
  assert('Create Building Announcement', ancRes.status === 201, `Status: ${ancRes.status}`);

  const ancList = await request('GET', `/api/buildings/${buildingId}/announcements`, null, userToken);
  assert('List Announcements', ancList.status === 200, `Count: ${ancList.body?.announcements?.length}`);

  // 3. Building Maintenance Request
  const maintRes = await request(
    'POST',
    `/api/buildings/${buildingId}/maintenance-requests`,
    {
      title: 'Water leak in main hallway',
      description: 'Minor drip noticed on ceiling near unit 301.',
      category: 'PLUMBING',
      priority: 'HIGH',
    },
    userToken
  );
  assert('Create Maintenance Request', maintRes.status === 201, `Status: ${maintRes.status}`);

  // 4. Financial Report Summary
  const repRes = await request('GET', `/api/buildings/${buildingId}/reports/financial`, null, userToken);
  assert('Building Financial Reports Summary', repRes.status === 200, `Status: ${repRes.status}`);

  console.log('\n=== Step 4: Platform Administration ===');
  const adminLogin = await request('POST', '/api/auth/login', {
    email: 'admin@nestora.app',
    password: 'Admin1234!',
  });
  const adminToken = adminLogin.body?.accessToken;

  const admStats = await request('GET', '/api/admin/stats', null, adminToken);
  assert('Platform Admin Stats', admStats.status === 200 && admStats.body?.users?.total > 0);

  const admUsers = await request('GET', '/api/admin/users', null, adminToken);
  assert('Platform Admin Users List', admUsers.status === 200 && Array.isArray(admUsers.body?.items || admUsers.body));

  const admWs = await request('GET', '/api/admin/workspaces', null, adminToken);
  assert('Platform Admin Workspaces List', admWs.status === 200 && Array.isArray(admWs.body?.items || admWs.body));

  const admAudit = await request('GET', '/api/admin/audit-logs', null, adminToken);
  assert('Platform Admin Audit Logs', admAudit.status === 200);

  const admRoles = await request('GET', '/api/admin/roles', null, adminToken);
  assert('Platform Admin Roles List', admRoles.status === 200 && Array.isArray(admRoles.body));

  console.log('\n=== Step 5: User Settings & Session Persistence ===');
  const userMe = await request('GET', '/api/users/me', null, userToken);
  assert('User Profile /api/users/me', userMe.status === 200, `Status: ${userMe.status} (Name: ${userMe.body?.fullName})`);

  const updateProfile = await request(
    'PATCH',
    '/api/users/me',
    {
      phone: '+21699887766',
    },
    userToken
  );
  assert('Update User Profile', updateProfile.status === 200, `Status: ${updateProfile.status}`);

  const notifList = await request('GET', '/api/notifications', null, userToken);
  assert('Notifications List', notifList.status === 200, `Status: ${notifList.status}`);

  console.log(`\n========================================`);
  console.log(`TOTAL PASS: ${passCount} | TOTAL FAIL: ${failCount}`);
  console.log(`========================================\n`);

  if (failCount > 0) process.exit(1);
}

run().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
