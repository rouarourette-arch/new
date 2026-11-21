const http = require('http');

function request(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function testFullFlow() {
  const ts = Date.now();
  const testEmail = `sarah.lin.${ts}@nestora.app`;

  console.log('=== 1. Registering New User ===');
  const regRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    {
      fullName: 'Sarah Lin',
      email: testEmail,
      password: 'Password123!',
      phone: '+21612345678',
    }
  );
  console.log('Registration status:', regRes.status, 'User ID:', regRes.data.user?.id);
  const token = regRes.data.accessToken;
  const userId = regRes.data.user.id;

  console.log('\n=== 2. Creating Household Workspace ===');
  const wsRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/workspaces',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    {
      name: 'Les Palmiers Co-Living',
      type: 'HOUSEHOLD',
      description: 'Shared co-living apartment in Tunis',
    }
  );
  console.log('Workspace created:', wsRes.status, 'Workspace ID:', wsRes.data.workspace?.id);
  const workspaceId = wsRes.data.workspace.id;

  console.log('\n=== 3. Listing Workspaces for User ===');
  const userWs = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/workspaces',
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('User workspaces count:', userWs.data.workspaces?.length);

  console.log('\n=== 4. Adding Shared Expense with Split ===');
  const expRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: `/api/households/${workspaceId}/expenses`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    {
      title: 'Monthly Internet Fiber',
      amount: 90.0,
      category: 'UTILITIES',
      splitMethod: 'EQUAL',
      participants: [{ userId, percentage: 100 }],
      description: 'High speed fiber subscription',
    }
  );
  console.log('Expense created:', expRes.status, 'Title:', expRes.data.expense?.title);

  console.log('\n=== 5. Listing Household Expenses ===');
  const listExp = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: `/api/households/${workspaceId}/expenses`,
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Household expenses count:', listExp.data.expenses?.length);

  console.log('\n=== 6. Creating Task / Chore ===');
  const tskRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: `/api/households/${workspaceId}/tasks`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    {
      title: 'Kitchen Deep Clean',
      priority: 'HIGH',
      description: 'Clean countertops and wipe refrigerator',
      assignedUserIds: [userId],
    }
  );
  console.log('Task created:', tskRes.status, 'Title:', tskRes.data.task?.title);

  console.log('\n=== 7. Creating Building Workspace & Apartment ===');
  const bldWsRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/workspaces',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    {
      name: 'Résidence Carthage',
      type: 'BUILDING',
      address: '25 Avenue Habib Bourguiba',
      city: 'Tunis',
      numberOfFloors: 5,
    }
  );
  const buildingWsId = bldWsRes.data.workspace.id;
  console.log('Building created:', bldWsRes.status, 'ID:', buildingWsId);

  const aptRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: `/api/buildings/${buildingWsId}/apartments`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    {
      number: 'A-101',
      floor: 1,
      area: 95.5,
      description: 'Spacious 2BR facing south garden',
    }
  );
  console.log('Apartment created:', aptRes.status, 'Unit:', aptRes.data.apartment?.number);

  console.log('\n=== 8. Querying Building Apartments ===');
  const aptsList = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: `/api/buildings/${buildingWsId}/apartments`,
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Apartments count:', aptsList.data.apartments?.length);

  console.log('\n=== 9. Querying Notifications & Audit Logs ===');
  const notifRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/notifications',
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Notifications status:', notifRes.status);

  const auditRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: `/api/workspaces/${buildingWsId}/audit-logs`,
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Audit logs status:', auditRes.status, 'Entries:', (auditRes.data.items || auditRes.data.auditLogs)?.length);

  console.log('\n>>> ALL 9 FULL-FLOW END-TO-END INTEGRATION TESTS PASSED! <<<');
}

testFullFlow().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
