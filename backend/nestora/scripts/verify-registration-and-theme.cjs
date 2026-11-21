/**
 * verify-registration-and-theme.cjs
 * Comprehensive end-to-end verification for:
 * 1. Living registration & initial workspace creation
 * 2. Buildings registration & initial workspace creation
 * 3. Login verification for new and existing demo accounts
 * 4. Multi-workspace switching & role assignment
 * 5. Unauthorized workspace boundary enforcement (backend 403 Forbidden)
 * 6. Global theme settings persistence across updates and subsequent sessions
 */
const http = require('http');

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 3000,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function run() {
  const ts = Date.now();
  let passCount = 0;
  let failCount = 0;

  function assert(label, actual, expected) {
    if (actual === expected) {
      console.log(`  [PASS] ${label} -> ${actual}`);
      passCount++;
    } else {
      console.error(`  [FAIL] ${label} -> got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
      failCount++;
    }
  }

  console.log('\n======================================================');
  console.log(' NESTORA REGISTRATION FLOW & GLOBAL THEME VERIFICATION');
  console.log('======================================================\n');

  // 1. Living Registration
  console.log('--- 1. Testing New Living Registration ---');
  const livingEmail = `living_user_${ts}@example.com`;
  const regLiving = await request('POST', '/api/auth/register', {
    fullName: 'Sara Roommate',
    email: livingEmail,
    password: 'StrongPassword123',
    phone: '+21698111222',
    communityType: 'LIVING',
    workspaceName: `Sunny Shared Loft ${ts}`,
  });
  assert('Living register HTTP status', regLiving.status, 201);
  assert('Living register token present', !!regLiving.body?.accessToken, true);
  assert('Living register returns workspace type', regLiving.body?.workspace?.type, 'LIVING');
  const livingToken = regLiving.body?.accessToken;
  const livingWsId = regLiving.body?.workspace?.id;

  // Verify user only sees Living workspace
  const livingWsList = await request('GET', '/api/workspaces', null, livingToken);
  assert('Living user workspace count is 1', livingWsList.body?.workspaces?.length, 1);
  assert('Living user workspace specialization', livingWsList.body?.workspaces?.[0]?.type, 'HOUSEHOLD');
  assert('Living user role is OWNER', livingWsList.body?.workspaces?.[0]?.myMembership?.role, 'OWNER');

  // 2. Buildings Registration
  console.log('\n--- 2. Testing New Buildings Registration ---');
  const buildingEmail = `building_user_${ts}@example.com`;
  const regBuilding = await request('POST', '/api/auth/register', {
    fullName: 'Karim Property Manager',
    email: buildingEmail,
    password: 'StrongPassword123',
    phone: '+21698333444',
    communityType: 'BUILDING',
    workspaceName: `Palm Residence Tower ${ts}`,
    address: '45 Avenue Habib Bourguiba',
    city: 'Tunis',
    numberOfFloors: 5,
  });
  assert('Building register HTTP status', regBuilding.status, 201);
  assert('Building register token present', !!regBuilding.body?.accessToken, true);
  assert('Building register returns workspace type', regBuilding.body?.workspace?.type, 'BUILDING');
  const buildingToken = regBuilding.body?.accessToken;
  const buildingWsId = regBuilding.body?.workspace?.id;

  // Verify user only sees Buildings workspace
  const buildingWsList = await request('GET', '/api/workspaces', null, buildingToken);
  assert('Building user workspace count is 1', buildingWsList.body?.workspaces?.length, 1);
  assert('Building user workspace specialization', buildingWsList.body?.workspaces?.[0]?.type, 'BUILDING');
  assert('Building user role is OWNER', buildingWsList.body?.workspaces?.[0]?.myMembership?.role, 'OWNER');

  // 3. Login After Registration
  console.log('\n--- 3. Testing Login After Registration ---');
  const loginLiving = await request('POST', '/api/auth/login', {
    email: livingEmail,
    password: 'StrongPassword123',
  });
  assert('Login Living HTTP status', loginLiving.status, 200);
  const loginLivingWs = await request('GET', '/api/workspaces', null, loginLiving.body?.accessToken);
  assert('Login Living workspaces count', loginLivingWs.body?.workspaces?.length, 1);
  assert('Login Living workspace type is HOUSEHOLD', loginLivingWs.body?.workspaces?.[0]?.type, 'HOUSEHOLD');

  const loginBuilding = await request('POST', '/api/auth/login', {
    email: buildingEmail,
    password: 'StrongPassword123',
  });
  assert('Login Building HTTP status', loginBuilding.status, 200);
  const loginBuildingWs = await request('GET', '/api/workspaces', null, loginBuilding.body?.accessToken);
  assert('Login Building workspaces count', loginBuildingWs.body?.workspaces?.length, 1);
  assert('Login Building workspace type is BUILDING', loginBuildingWs.body?.workspaces?.[0]?.type, 'BUILDING');

  // 4. Existing Demo Accounts
  console.log('\n--- 4. Testing Existing Demo Accounts ---');
  const demoLiving = await request('POST', '/api/auth/login', {
    email: 'living.owner@nestora.demo',
    password: 'NestoraDemo2026!',
  });
  assert('Demo living.owner login HTTP status', demoLiving.status, 200);
  const demoLivingWs = await request('GET', '/api/workspaces', null, demoLiving.body?.accessToken);
  assert('Demo living.owner only sees 1 workspace', demoLivingWs.body?.workspaces?.length, 1);
  assert('Demo living.owner workspace is HOUSEHOLD/Living', demoLivingWs.body?.workspaces?.[0]?.type, 'HOUSEHOLD');
  assert('Demo living.owner role is OWNER', demoLivingWs.body?.workspaces?.[0]?.myMembership?.role, 'OWNER');

  const demoBuilding = await request('POST', '/api/auth/login', {
    email: 'building.owner@nestora.demo',
    password: 'NestoraDemo2026!',
  });
  assert('Demo building.owner login HTTP status', demoBuilding.status, 200);
  const demoBuildingWs = await request('GET', '/api/workspaces', null, demoBuilding.body?.accessToken);
  assert('Demo building.owner only sees 1 workspace', demoBuildingWs.body?.workspaces?.length, 1);
  assert('Demo building.owner workspace is BUILDING', demoBuildingWs.body?.workspaces?.[0]?.type, 'BUILDING');
  assert('Demo building.owner role is OWNER', demoBuildingWs.body?.workspaces?.[0]?.myMembership?.role, 'OWNER');

  const demoRoommate = await request('POST', '/api/auth/login', {
    email: 'roommate1@nestora.demo',
    password: 'NestoraDemo2026!',
  });
  assert('Demo roommate1 login HTTP status', demoRoommate.status, 200);
  const demoRoommateWs = await request('GET', '/api/workspaces', null, demoRoommate.body?.accessToken);
  assert('Demo roommate1 sees only household', demoRoommateWs.body?.workspaces?.[0]?.type, 'HOUSEHOLD');
  assert('Demo roommate1 role is ROOMMATE', demoRoommateWs.body?.workspaces?.[0]?.myMembership?.role, 'ROOMMATE');

  // 5. Backend Authorization: Direct URL Access Protection
  console.log('\n--- 5. Testing Unauthorized Workspace Boundaries (Backend 403) ---');
  // Living user attempts to access building resources
  const unauthorizedBuildingReq = await request(
    'GET',
    `/api/buildings/${buildingWsId}`,
    null,
    livingToken
  );
  assert('Living user accessing building is 403 Forbidden', unauthorizedBuildingReq.status, 403);

  // Building user attempts to access household resources
  const unauthorizedLivingReq = await request(
    'GET',
    `/api/households/${livingWsId}`,
    null,
    buildingToken
  );
  assert('Building user accessing household is 403 Forbidden', unauthorizedLivingReq.status, 403);

  // 6. Multiple Workspaces & Workspace Switching
  console.log('\n--- 6. Testing User With Multiple Workspaces & Switching ---');
  // Create a second workspace (Building) for the living user
  const createWs2 = await request(
    'POST',
    '/api/workspaces',
    {
      name: `Second Condo Fleet ${ts}`,
      type: 'BUILDING',
      address: '99 Rue de Paris',
      city: 'Tunis',
      numberOfFloors: 4,
    },
    livingToken
  );
  assert('Create second workspace for user HTTP 201', createWs2.status, 201);
  const secondWsId = createWs2.body?.workspace?.id;

  const multiWsList = await request('GET', '/api/workspaces', null, livingToken);
  assert('User now has exactly 2 workspaces', multiWsList.body?.workspaces?.length, 2);

  // Switch to workspace 1 (Household)
  const selectWs1 = await request('GET', `/api/workspaces/${livingWsId}/select`, null, livingToken);
  assert('Select Living workspace HTTP 200', selectWs1.status, 200);
  assert('Selected Living workspace type is HOUSEHOLD', selectWs1.body?.workspace?.type, 'HOUSEHOLD');

  // Switch to workspace 2 (Building)
  const selectWs2 = await request('GET', `/api/workspaces/${secondWsId}/select`, null, livingToken);
  assert('Select Building workspace HTTP 200', selectWs2.status, 200);
  assert('Selected Building workspace type is BUILDING', selectWs2.body?.workspace?.type, 'BUILDING');

  // 7. Global Theme Preferences & Persistence
  console.log('\n--- 7. Testing Theme Persistence Across Updates ---');
  // Set theme to dark
  const setDark = await request('PATCH', '/api/users/me/settings', { theme: 'dark' }, livingToken);
  assert('Update theme to dark HTTP 200', setDark.status, 200);
  assert('Theme response is dark', setDark.body?.settings?.theme, 'dark');

  const getDark = await request('GET', '/api/users/me/settings', null, livingToken);
  assert('Retrieved theme is dark', getDark.body?.settings?.theme, 'dark');

  // Set theme to light
  const setLight = await request('PATCH', '/api/users/me/settings', { theme: 'light' }, livingToken);
  assert('Update theme to light HTTP 200', setLight.status, 200);
  assert('Theme response is light', setLight.body?.settings?.theme, 'light');

  const getLight = await request('GET', '/api/users/me/settings', null, livingToken);
  assert('Retrieved theme is light', getLight.body?.settings?.theme, 'light');

  // Set theme to system
  const setSystem = await request('PATCH', '/api/users/me/settings', { theme: 'system' }, livingToken);
  assert('Update theme to system HTTP 200', setSystem.status, 200);
  assert('Theme response is system', setSystem.body?.settings?.theme, 'system');

  const getSystem = await request('GET', '/api/users/me/settings', null, livingToken);
  assert('Retrieved theme is system', getSystem.body?.settings?.theme, 'system');

  console.log('\n======================================================');
  console.log(` SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('======================================================\n');

  if (failCount > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal error running verification:', err);
  process.exit(1);
});
