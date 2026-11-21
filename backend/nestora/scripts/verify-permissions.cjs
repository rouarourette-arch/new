/**
 * verify-permissions.cjs
 * Tests workspace isolation and permission enforcement
 */
const http = require('http');

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: 'localhost', port: 3000, path, method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
    };
    const req = http.request(opts, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, body: raw }); }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function run() {
  const ts = Date.now();
  let pass = 0, fail = 0;

  function check(label, actual, expected) {
    if (actual === expected) {
      console.log(`  ✅ PASS — ${label} (${actual})`);
      pass++;
    } else {
      console.log(`  ❌ FAIL — ${label}: got ${actual}, expected ${expected}`);
      fail++;
    }
  }

  // 1. Register User A
  console.log('\n=== 1. Register User A ===');
  const regA = await request('POST', '/api/auth/register', {
    fullName: 'Owner Alpha', email: `owner_alpha_${ts}@test.com`,
    password: 'Password1!', phone: '+21698000001',
  });
  check('Register User A HTTP 201', regA.status, 201);
  const tokenA = regA.body?.accessToken;

  // 2. User A creates Workspace A
  console.log('\n=== 2. User A creates Workspace A ===');
  const wsA = await request('POST', '/api/workspaces', {
    name: `PermTest Alpha ${ts}`, type: 'HOUSEHOLD',
  }, tokenA);
  check('Create Workspace A HTTP 201', wsA.status, 201);
  const workspaceAId = wsA.body?.workspace?.id;
  console.log(`  Workspace A ID: ${workspaceAId}`);

  // 3. Register User B (different workspace)
  console.log('\n=== 3. Register User B (Outsider) ===');
  const regB = await request('POST', '/api/auth/register', {
    fullName: 'Outsider Beta', email: `outsider_beta_${ts}@test.com`,
    password: 'Password1!', phone: '+21698000002',
  });
  check('Register User B HTTP 201', regB.status, 201);
  const tokenB = regB.body?.accessToken;

  // 4. User B tries Workspace A's expenses — must get 403
  console.log('\n=== 4. User B accesses Workspace A expenses (expect 403) ===');
  const resB = await request('GET', `/api/households/${workspaceAId}/expenses`, null, tokenB);
  check('Non-member blocked from workspace A (403)', resB.status, 403);

  // 5. Non-admin User A tries admin stats — must get 403
  console.log('\n=== 5. Non-admin User A accesses /api/admin/stats (expect 403) ===');
  const resAdminA = await request('GET', '/api/admin/stats', null, tokenA);
  check('Non-admin blocked from admin routes (403)', resAdminA.status, 403);

  // 6. Admin can access admin stats
  console.log('\n=== 6. Platform Admin accesses /api/admin/stats (expect 200) ===');
  const adminLogin = await request('POST', '/api/auth/login', {
    email: 'admin@nestora.app', password: 'Admin1234!',
  });
  const adminToken = adminLogin.body?.accessToken;
  const resAdminOk = await request('GET', '/api/admin/stats', null, adminToken);
  check('Platform Admin reaches admin stats (200)', resAdminOk.status, 200);
  if (resAdminOk.status === 200) {
    console.log(`  Stats: users=${resAdminOk.body.users?.total}, workspaces=${resAdminOk.body.workspaces?.total}`);
  }

  // 7. User A accesses own workspace (expect 200)
  console.log('\n=== 7. User A accesses own Workspace A expenses (expect 200) ===');
  const resA = await request('GET', `/api/households/${workspaceAId}/expenses`, null, tokenA);
  check('Owner accesses own workspace (200)', resA.status, 200);

  // 8. Unauthenticated — must 401
  console.log('\n=== 8. Unauthenticated request to /api/workspaces (expect 401) ===');
  const resUnauth = await request('GET', '/api/workspaces', null, null);
  check('Unauthenticated request blocked (401)', resUnauth.status, 401);

  // 9. Invalid credentials login — must 401
  console.log('\n=== 9. Invalid credentials login (expect 401) ===');
  const resBadLogin = await request('POST', '/api/auth/login', {
    email: 'fake@example.com', password: 'wrongpassword',
  });
  check('Invalid credentials rejected (401)', resBadLogin.status, 401);

  // 10. Admin can list all users
  console.log('\n=== 10. Admin lists all platform users (expect 200) ===');
  const adminUsers = await request('GET', '/api/admin/users', null, adminToken);
  check('Admin fetches all users (200)', adminUsers.status, 200);

  // 11. Admin can list all workspaces
  console.log('\n=== 11. Admin lists all workspaces (expect 200) ===');
  const adminWs = await request('GET', '/api/admin/workspaces', null, adminToken);
  check('Admin fetches all workspaces (200)', adminWs.status, 200);

  console.log(`\n>>> PERMISSIONS VERIFICATION: ${pass} PASS, ${fail} FAIL <<<\n`);
  if (fail > 0) process.exit(1);
}

run().catch(e => { console.error('Error:', e.message); process.exit(1); });
