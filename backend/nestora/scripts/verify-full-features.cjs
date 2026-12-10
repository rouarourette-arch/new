/**
 * verify-full-features.cjs
 * Comprehensive Acceptance Test for Shared Core (A1-A3) and Nestora Buildings (B1-B10)
 * Verifies backend APIs, RBAC rules, business workflows, and direct PostgreSQL persistence.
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
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
  console.log('================================================================');
  console.log('  NESTORA FUNCTIONAL VERIFICATION SUITE (CORE + BUILDINGS)       ');
  console.log('================================================================\n');

  const results = [];

  function record(section, name, passed, detail = '') {
    results.push({ section, name, passed, detail });
    const mark = passed ? '✓ PASS' : '✗ FAIL';
    console.log(`[${mark}] [${section}] ${name}${detail ? ` (${detail})` : ''}`);
  }

  // 1. Authenticate Demo Users
  console.log('--- Step 1: Authentication & Roles ---');
  const demoUsers = {
    owner: { email: 'building.owner@nestora.demo', pass: 'NestoraDemo2026!' },
    manager: { email: 'manager@nestora.demo', pass: 'NestoraDemo2026!' },
    resident1: { email: 'resident1@nestora.demo', pass: 'NestoraDemo2026!' },
    resident2: { email: 'resident2@nestora.demo', pass: 'NestoraDemo2026!' },
    provider: { email: 'provider@nestora.demo', pass: 'NestoraDemo2026!' },
    admin: { email: 'admin@nestora.app', pass: 'Admin1234!' },
  };

  const tokens = {};
  const userIds = {};

  for (const [key, creds] of Object.entries(demoUsers)) {
    const res = await request('POST', '/api/auth/login', {
      email: creds.email,
      password: creds.pass,
    });
    if (res.status === 200 || res.status === 201) {
      tokens[key] = res.body?.accessToken;
      userIds[key] = res.body?.user?.id;
      record('AUTH', `Login ${key} (${creds.email})`, true, `status ${res.status}`);
    } else {
      record('AUTH', `Login ${key} (${creds.email})`, false, `status ${res.status}`);
    }
  }

  // Register dedicated test building owner so demo accounts stay pristine
  const testOwnerEmail = `test.owner.${ts}@example.com`;
  const regRes = await request('POST', '/api/auth/register', {
    email: testOwnerEmail,
    password: 'TestPassword123!',
    fullName: 'Test Suite Owner',
    workspaceType: 'BUILDING',
  });
  tokens.testOwner = regRes.body?.accessToken;
  userIds.testOwner = regRes.body?.user?.id;
  record('AUTH', 'Register Dedicated Test Owner', regRes.status === 201 && !!tokens.testOwner);

  // --- PART A1: Workspace Management ---
  console.log('\n--- Part A1: Workspace Management ---');
  let testWorkspaceId = null;

  // Create Workspace using testOwner
  const createWsRes = await request('POST', '/api/workspaces', {
    name: `Test Fleet Complex ${ts}`,
    type: 'BUILDING',
    description: 'E2E automated test workspace for building operations',
    address: '100 Boulevard Habib Bourguiba',
    city: 'Tunis',
    numberOfFloors: 5,
  }, tokens.testOwner);

  if (createWsRes.status === 201 && createWsRes.body?.workspace?.id) {
    testWorkspaceId = createWsRes.body.workspace.id;
    record('A1.WORKSPACE', 'Create Building Workspace', true, `id: ${testWorkspaceId}`);
  } else {
    record('A1.WORKSPACE', 'Create Building Workspace', false, `status ${createWsRes.status}`);
  }

  // View Workspace details
  const getWsRes = await request('GET', `/api/workspaces/${testWorkspaceId}`, null, tokens.testOwner);
  const getWsOk = getWsRes.status === 200 && getWsRes.body?.workspace?.name.includes('Test Fleet');
  record('A1.WORKSPACE', 'View Workspace Details', getWsOk, `status ${getWsRes.status}`);

  // Edit Workspace information
  const patchWsRes = await request('PATCH', `/api/workspaces/${testWorkspaceId}`, {
    name: `Updated Complex ${ts}`,
    address: '102 Boulevard Habib Bourguiba',
    city: 'Ariana',
    numberOfFloors: 6,
  }, tokens.testOwner);
  const patchWsOk = patchWsRes.status === 200;
  record('A1.WORKSPACE', 'Edit Workspace Information', patchWsOk, `status ${patchWsRes.status}`);

  // Verify in PostgreSQL
  const dbWs = await pgClient.query('SELECT * FROM workspaces WHERE id = $1', [testWorkspaceId]);
  const dbBuilding = await pgClient.query('SELECT * FROM buildings WHERE "workspaceId" = $1', [testWorkspaceId]);
  const wsPersisted = dbWs.rows.length === 1 && dbBuilding.rows[0]?.city === 'Ariana';
  record('A1.WORKSPACE', 'PostgreSQL Workspace & Building Persistence', wsPersisted, `floors: ${dbBuilding.rows[0]?.numberOfFloors}`);

  // Unauthorized user cannot edit
  const unauthorizedEdit = await request('PATCH', `/api/workspaces/${testWorkspaceId}`, {
    name: 'Hacked Workspace',
  }, tokens.resident1);
  record('A1.WORKSPACE', 'RBAC: Resident Cannot Edit Workspace', unauthorizedEdit.status === 403, `status ${unauthorizedEdit.status}`);

  // --- PART A2: Member Management ---
  console.log('\n--- Part A2: Member Management ---');

  // Add/Invite member
  const inviteRes = await request('POST', `/api/workspaces/${testWorkspaceId}/invitations`, {
    email: 'newbie.member@example.com',
  }, tokens.testOwner);
  record('A2.MEMBERS', 'Invite New Member to Workspace', inviteRes.status === 201 || inviteRes.status === 200, `status ${inviteRes.status}`);

  // View members
  const membersRes = await request('GET', `/api/workspaces/${testWorkspaceId}/members`, null, tokens.testOwner);
  const membersList = membersRes.body?.members || [];
  record('A2.MEMBERS', 'View Workspace Members List', membersRes.status === 200 && membersList.length >= 1, `count: ${membersList.length}`);

  // Add resident1 as member to this test workspace via DB for membership lifecycle testing
  const residentRoleRes = await pgClient.query(
    `SELECT id FROM roles WHERE name = 'RESIDENT' AND ("workspaceId" = $1 OR "workspaceId" IS NULL) ORDER BY "workspaceId" DESC NULLS LAST LIMIT 1`,
    [testWorkspaceId]
  );
  const residentRoleId = residentRoleRes.rows[0]?.id;
  let testMemberId = null;

  if (residentRoleId && userIds.resident1) {
    const memInsert = await pgClient.query(
      'INSERT INTO memberships (id, "userId", "workspaceId", "roleId", status) VALUES (gen_random_uuid(), $1, $2, $3, $4) RETURNING id',
      [userIds.resident1, testWorkspaceId, residentRoleId, 'ACTIVE']
    );
    testMemberId = memInsert.rows[0]?.id;
  }
  record('A2.MEMBERS', 'Add Existing Resident to Test Workspace', !!testMemberId, `memberId: ${testMemberId}`);

  // Change member role
  const managerRoleRes = await pgClient.query(
    `SELECT id FROM roles WHERE name = 'MANAGER' AND ("workspaceId" = $1 OR "workspaceId" IS NULL) ORDER BY "workspaceId" DESC NULLS LAST LIMIT 1`,
    [testWorkspaceId]
  );
  const managerRoleId = managerRoleRes.rows[0]?.id;
  if (testMemberId && managerRoleId) {
    const rolePatchRes = await request('PATCH', `/api/workspaces/${testWorkspaceId}/members/${testMemberId}`, {
      roleId: managerRoleId,
    }, tokens.testOwner);
    record('A2.MEMBERS', 'Update Member Role', rolePatchRes.status === 200, `status ${rolePatchRes.status}`);
  }

  // Transfer ownership safely
  if (userIds.manager) {
    // Add manager as member first
    const mgrRoleRes = await pgClient.query(
      `SELECT id FROM roles WHERE name = 'MANAGER' AND ("workspaceId" = $1 OR "workspaceId" IS NULL) ORDER BY "workspaceId" DESC NULLS LAST LIMIT 1`,
      [testWorkspaceId]
    );
    await pgClient.query(
      'INSERT INTO memberships (id, "userId", "workspaceId", "roleId", status) VALUES (gen_random_uuid(), $1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [userIds.manager, testWorkspaceId, mgrRoleRes.rows[0]?.id, 'ACTIVE']
    );

    const transferRes = await request('POST', `/api/workspaces/${testWorkspaceId}/transfer-ownership`, {
      targetUserId: userIds.manager,
    }, tokens.testOwner);
    const transferOk = transferRes.status === 200 || transferRes.status === 201;
    record('A2.MEMBERS', 'Transfer Workspace Ownership Safely', transferOk, `status ${transferRes.status}`);

    // Verify ownership in DB
    const ownerCheck = await pgClient.query(
      `SELECT m.*, r.name as role_name FROM memberships m 
       JOIN roles r ON m."roleId" = r.id 
       WHERE m."workspaceId" = $1 AND m."userId" = $2`,
      [testWorkspaceId, userIds.manager]
    );
    record('A2.MEMBERS', 'Ownership Transfer Persisted in PostgreSQL', ownerCheck.rows[0]?.role_name === 'OWNER');
  }

  // Remove member test
  const tempRoleRes = await pgClient.query(
    `SELECT id FROM roles WHERE name = 'RESIDENT' AND ("workspaceId" = $1 OR "workspaceId" IS NULL) ORDER BY "workspaceId" DESC NULLS LAST LIMIT 1`,
    [testWorkspaceId]
  );
  const memInsert2 = await pgClient.query(
    'INSERT INTO memberships (id, "userId", "workspaceId", "roleId", status) VALUES (gen_random_uuid(), $1, $2, $3, $4) RETURNING id',
    [userIds.resident2, testWorkspaceId, tempRoleRes.rows[0]?.id, 'ACTIVE']
  );
  const memberToRemove = memInsert2.rows[0]?.id;
  const removeRes = await request('DELETE', `/api/workspaces/${testWorkspaceId}/members/${memberToRemove}`, null, tokens.admin);
  record('A2.MEMBERS', 'Remove Member from Workspace', removeRes.status === 200 || removeRes.status === 204, `status ${removeRes.status}`);

  // --- PART B1 & B2: Building & Apartment Management ---
  console.log('\n--- Part B1 & B2: Apartment / Unit Management ---');

  // Create Unit
  const createUnitRes = await request('POST', `/api/buildings/${testWorkspaceId}/apartments`, {
    number: '101',
    floor: 1,
    area: 85.5,
    description: 'Ground floor garden apartment',
  }, tokens.admin);
  const apt1 = createUnitRes.body?.apartment;
  record('B1.UNITS', 'Create Apartment Unit (101)', createUnitRes.status === 201 && !!apt1?.id, `aptId: ${apt1?.id}`);

  // Create Second Unit for Pro-Rata testing
  const createUnit2Res = await request('POST', `/api/buildings/${testWorkspaceId}/apartments`, {
    number: '201',
    floor: 2,
    area: 114.5,
    description: 'Second floor corner apartment',
  }, tokens.admin);
  const apt2 = createUnit2Res.body?.apartment;
  record('B1.UNITS', 'Create Second Apartment Unit (201)', createUnit2Res.status === 201 && !!apt2?.id);

  // Edit Unit
  const patchUnitRes = await request('PATCH', `/api/buildings/${testWorkspaceId}/apartments/${apt1?.id}`, {
    description: 'Renovated ground floor garden apartment with terrace',
    area: 90.0,
  }, tokens.admin);
  record('B2.UNITS', 'Edit Apartment Unit Properties', patchUnitRes.status === 200, `status ${patchUnitRes.status}`);

  // Assign Ownership
  const assignOwnerRes = await request('POST', `/api/buildings/${testWorkspaceId}/apartments/${apt1?.id}/ownerships`, {
    userId: userIds.resident1,
    startDate: '2026-01-01',
  }, tokens.admin);
  record('B2.UNITS', 'Assign Deed Ownership to Unit', assignOwnerRes.status === 201, `status ${assignOwnerRes.status}`);

  // Assign Residency
  const assignResidencyRes = await request('POST', `/api/buildings/${testWorkspaceId}/apartments/${apt1?.id}/residencies`, {
    userId: userIds.resident1,
    startDate: '2026-01-01',
    isPrimary: true,
  }, tokens.admin);
  record('B2.UNITS', 'Assign Primary Residency to Unit', assignResidencyRes.status === 201, `status ${assignResidencyRes.status}`);

  // Verify in PostgreSQL
  const dbAptCheck = await pgClient.query(
    'SELECT a.*, o.id AS "ownershipRecordId", r."isPrimary" FROM apartments a ' +
    'LEFT JOIN apartment_ownerships o ON a.id = o."apartmentId" ' +
    'LEFT JOIN residencies r ON a.id = r."apartmentId" ' +
    'WHERE a.id = $1',
    [apt1?.id]
  );
  record('B2.UNITS', 'Apartment Ownership & Residency Persisted in DB', dbAptCheck.rows.length === 1 && !!dbAptCheck.rows[0]?.ownershipRecordId);

  // --- PART B4 & B5: Expenses & Contributions Allocations ---
  console.log('\n--- Part B4 & B5: Building Expenses & Contributions ---');

  // Record the shared operating cost, then finalize its monthly equal allocation.
  const billingMonth = new Date().toISOString().slice(0, 7);
  const expenseRes = await request('POST', `/api/buildings/${testWorkspaceId}/expenses`, {
    title: 'Central Heating Boiler Overhaul',
    amount: 1000,
    category: 'REPAIRS',
    expenseDate: `${billingMonth}-01`,
  }, tokens.admin);
  const expense = expenseRes.body?.expense;
  record('B4.EXPENSES', 'Record Shared Operating Expense', expenseRes.status === 201 && !!expense?.id, `expId: ${expense?.id}`);

  const duesRes = await request('POST', `/api/buildings/${testWorkspaceId}/contributions/monthly-dues/generate?month=${billingMonth}`, {}, tokens.admin);
  record('B5.CONTRIBUTIONS', 'Generate Equal Monthly Dues', duesRes.status === 201 && duesRes.body?.generated === true, `status ${duesRes.status}`);

  // Check generated contributions
  const contsRes = await request('GET', `/api/buildings/${testWorkspaceId}/contributions`, null, tokens.admin);
  const conts = contsRes.body?.contributions || [];
  const contributionsGenerated = conts.length >= 1;
  const totalAllocated = conts.reduce((acc, c) => acc + Number(c.amount || c.amountDue || 0), 0);
  record('B5.CONTRIBUTIONS', 'Monthly Contributions Persisted', contributionsGenerated, `count: ${conts.length}, total: ${totalAllocated}`);

  // Verify Cent-Exact Rounding (Total allocated matches expense total of 1000)
  record('B5.CONTRIBUTIONS', 'Cent-Rounding Precision (Sum matches expense)', Math.abs(totalAllocated - 1000) < 0.05, `sum: ${totalAllocated}`);

  // --- PART B6: Accounting Payment Tracking ---
  console.log('\n--- Part B6: Accounting Payment Tracking ---');
  let testContId = conts[0]?.id;

  if (testContId) {
    const payRes = await request('POST', `/api/buildings/${testWorkspaceId}/contributions/${testContId}/payments`, {
      amount: 250.0,
      paymentDate: '2026-11-15',
      method: 'BANK_TRANSFER',
      proofUrl: 'https://nestora.app/receipts/transfer_101.pdf',
    }, tokens.admin);
    const payOk = payRes.status === 201 && payRes.body?.payment?.id;
    record('B6.PAYMENTS', 'Record Accounting Payment on Contribution', payOk, `status ${payRes.status}`);

    // Verify Payment in PostgreSQL
    const dbPay = await pgClient.query('SELECT * FROM building_payments WHERE "contributionId" = $1', [testContId]);
    record('B6.PAYMENTS', 'Payment Persisted in PostgreSQL', dbPay.rows.length >= 1, `amount: ${dbPay.rows[0]?.amount}`);

    // Verify Contribution Balance Updated
    const updatedContRes = await pgClient.query('SELECT * FROM contributions WHERE id = $1', [testContId]);
    record('B6.PAYMENTS', 'Contribution Balance Reconciled in PostgreSQL', Number(updatedContRes.rows[0]?.paidAmount) === 250);
  }

  // --- PART B7: Maintenance Workflow & Provider Interventions ---
  console.log('\n--- Part B7: Maintenance Workflow & Interventions ---');

  // Resident submits maintenance request
  const maintReqRes = await request('POST', `/api/buildings/${testWorkspaceId}/maintenance-requests`, {
    title: 'Water Pressure Drop in Master Bath',
    description: 'Pressure drops severely during peak morning hours',
    priority: 'HIGH',
    category: 'PLUMBING',
    apartmentId: apt1?.id,
  }, tokens.resident1);
  const maintReq = maintReqRes.body?.request;
  record('B7.MAINTENANCE', 'Resident Submits Maintenance Request', maintReqRes.status === 201 && !!maintReq?.id, `ticketId: ${maintReq?.id}`);

  // Manager reviews and accepts request
  const reviewRes = await request('PATCH', `/api/buildings/${testWorkspaceId}/maintenance-requests/${maintReq?.id}/review`, {
    status: 'ACCEPTED',
  }, tokens.admin);
  record('B7.MAINTENANCE', 'Manager Reviews and Accepts Request', reviewRes.status === 200, `status ${reviewRes.status}`);

  // Create Service Provider profile for test workspace if not already present
  const spRes = await request('POST', `/api/buildings/${testWorkspaceId}/service-providers`, {
    companyName: 'Otis Mechanics & Plumbing SARL',
    contactName: 'Karim Mansour',
    email: 'provider@nestora.demo',
    phone: '+216 71 888 999',
    category: 'PLUMBING',
    userId: userIds.provider,
  }, tokens.admin);
  const sp = spRes.body?.serviceProvider || spRes.body?.provider;
  record('B7.MAINTENANCE', 'Register Service Provider in Building', (spRes.status === 201 || spRes.status === 200) && !!sp?.id, `spId: ${sp?.id}`);

  // Ensure provider user has PROVIDER role membership in this test building workspace
  const provRoleRes = await pgClient.query(
    `SELECT id FROM roles WHERE name = 'PROVIDER' AND ("workspaceId" = $1 OR "workspaceId" IS NULL) ORDER BY "workspaceId" DESC NULLS LAST LIMIT 1`,
    [testWorkspaceId]
  );
  if (provRoleRes.rows[0]?.id && userIds.provider) {
    await pgClient.query(
      'INSERT INTO memberships (id, "userId", "workspaceId", "roleId", status) VALUES (gen_random_uuid(), $1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [userIds.provider, testWorkspaceId, provRoleRes.rows[0].id, 'ACTIVE']
    );
  }

  // Dispatch Intervention to Service Provider
  const intvRes = await request('POST', `/api/buildings/${testWorkspaceId}/interventions`, {
    maintenanceRequestId: maintReq?.id,
    serviceProviderId: sp?.id,
    instructions: 'Check the pressure regulator valve in sub-level riser room',
    plannedDate: '2026-11-18',
  }, tokens.admin);
  const intv = intvRes.body?.intervention;
  record('B7.MAINTENANCE', 'Dispatch Contractor Intervention', intvRes.status === 201 && !!intv?.id, `intvId: ${intv?.id}`);

  // Service Provider updates progress to 75%
  const provProgressRes = await request('PATCH', `/api/buildings/${testWorkspaceId}/interventions/${intv?.id}`, {
    progress: 75,
    status: 'IN_PROGRESS',
  }, tokens.provider);
  record('B7.MAINTENANCE', 'Service Provider Updates Intervention Progress', provProgressRes.status === 200, `progress: 75%`);

  // Service Provider completes intervention
  const provCompleteRes = await request('PATCH', `/api/buildings/${testWorkspaceId}/interventions/${intv?.id}`, {
    progress: 100,
    status: 'COMPLETED',
  }, tokens.provider);
  record('B7.MAINTENANCE', 'Service Provider Completes Intervention (100%)', provCompleteRes.status === 200, `status: COMPLETED`);

  // Verify in PostgreSQL
  const dbIntv = await pgClient.query('SELECT * FROM interventions WHERE id = $1', [intv?.id]);
  record('B7.MAINTENANCE', 'Intervention Completion Persisted in DB', dbIntv.rows[0]?.status === 'COMPLETED' && dbIntv.rows[0]?.progress === 100);

  // --- PART B8: Document Management ---
  console.log('\n--- Part B8: Document Upload & Deletion ---');

  const docRes = await request('POST', `/api/buildings/${testWorkspaceId}/documents`, {
    name: '2026_Elevator_Safety_Inspection.pdf',
    category: 'SAFETY_INSPECTIONS',
    fileUrl: 'https://nestora.app/docs/safety_2026.pdf',
    accessLevel: 'ALL_RESIDENTS',
    description: 'Certified annual safety inspection compliance certificate',
  }, tokens.admin);
  const doc = docRes.body?.document;
  record('B8.DOCUMENTS', 'Upload Co-Ownership Document', docRes.status === 201 && !!doc?.id, `docId: ${doc?.id}`);

  // Delete Document
  const deleteDocRes = await request('DELETE', `/api/buildings/${testWorkspaceId}/documents/${doc?.id}`, null, tokens.admin);
  record('B8.DOCUMENTS', 'Delete Document', deleteDocRes.status === 200 || deleteDocRes.status === 204, `status ${deleteDocRes.status}`);

  // Verify removed from DB
  const dbDocCheck = await pgClient.query('SELECT * FROM building_documents WHERE id = $1', [doc?.id]);
  record('B8.DOCUMENTS', 'Document Deletion Persisted in PostgreSQL', dbDocCheck.rows.length === 0);

  // --- PART B9: Announcements Management ---
  console.log('\n--- Part B9: Announcements ---');

  const ancRes = await request('POST', `/api/buildings/${testWorkspaceId}/announcements`, {
    title: 'Water Supply Maintenance Window',
    content: 'Scheduled maintenance on Friday from 10:00 to 12:00. Please plan accordingly.',
    targetAudience: 'ALL_RESIDENTS',
    isPinned: true,
  }, tokens.admin);
  const anc = ancRes.body?.announcement;
  record('B9.ANNOUNCEMENTS', 'Create Announcement with Target Audience', ancRes.status === 201 && !!anc?.id, `ancId: ${anc?.id}`);

  // Edit Announcement
  const patchAncRes = await request('PATCH', `/api/buildings/${testWorkspaceId}/announcements/${anc?.id}`, {
    title: 'Updated: Water Supply Maintenance Window',
    content: 'Maintenance extended until 13:00.',
  }, tokens.admin);
  record('B9.ANNOUNCEMENTS', 'Edit Announcement', patchAncRes.status === 200, `status ${patchAncRes.status}`);

  // Delete Announcement
  const deleteAncRes = await request('DELETE', `/api/buildings/${testWorkspaceId}/announcements/${anc?.id}`, null, tokens.admin);
  record('B9.ANNOUNCEMENTS', 'Delete Announcement', deleteAncRes.status === 200 || deleteAncRes.status === 204, `status ${deleteAncRes.status}`);

  // --- PART B10: Financial & Operational Reports ---
  console.log('\n--- Part B10: Real Financial Reports ---');

  const repRes = await request('GET', `/api/buildings/${testWorkspaceId}/reports/financial`, null, tokens.admin);
  const rep = repRes.body?.report || repRes.body;
  const repData = rep?.summary || rep;
  const reportValid =
    repRes.status === 200 &&
    typeof repData?.totalExpenses === 'number' &&
    typeof repData?.totalBilled === 'number' &&
    typeof repData?.totalCollected === 'number' &&
    Array.isArray(rep?.unitBalances);

  record('B10.REPORTS', 'Financial Report Aggregations from Backend API', reportValid,
    `expenses: $${repData?.totalExpenses}, billed: $${repData?.totalBilled}, collected: $${repData?.totalCollected}`);

  // Clean up test workspace by archiving / deleting
  console.log('\n--- Cleanup: Safe Workspace Archive ---');
  const deleteWsRes = await request('DELETE', `/api/workspaces/${testWorkspaceId}`, null, tokens.admin);
  record('A1.WORKSPACE', 'Archive / Delete Workspace Safely', deleteWsRes.status === 200 || deleteWsRes.status === 204);

  const dbArchived = await pgClient.query('SELECT status FROM workspaces WHERE id = $1', [testWorkspaceId]);
  record('A1.WORKSPACE', 'Safe Archival Soft-Delete Verified in DB', dbArchived.rows[0]?.status === 'ARCHIVED');

  await pgClient.end();

  // Summary Table
  console.log('\n================================================================');
  console.log('                 VERIFICATION RESULTS SUMMARY                   ');
  console.log('================================================================');
  const totalTests = results.length;
  const passedTests = results.filter((r) => r.passed).length;
  const failedTests = results.filter((r) => !r.passed).length;
  console.log(`TOTAL CHECKS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${failedTests}`);

  if (failedTests > 0) {
    console.error('\nFAILED TESTS:');
    results.filter((r) => !r.passed).forEach((r) => console.error(` - [${r.section}] ${r.name}: ${r.detail}`));
    process.exit(1);
  } else {
    console.log('\nALL SHARED CORE AND BUILDINGS OPERATIONS VERIFIED AND PASSING!\n');
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('Test Suite Fatal Error:', err);
  process.exit(1);
});
