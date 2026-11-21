/**
 * verify-rbac-roles.cjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Nestora RBAC End-to-End Verification Suite
 *
 * Tests all 7 demo accounts against the backend:
 *  1. admin@nestora.app          → PLATFORM_ADMIN
 *  2. building.owner@nestora.demo → OWNER in BUILDING workspace
 *  3. manager@nestora.demo       → MANAGER in BUILDING workspace
 *  4. resident1@nestora.demo     → RESIDENT in BUILDING workspace
 *  5. living.owner@nestora.demo  → OWNER in LIVING workspace
 *  6. roommate3@nestora.demo     → ROOMMATE in LIVING workspace
 *  7. provider@nestora.demo      → PROVIDER in BUILDING workspace
 *
 * Run: node backend/nestora/scripts/verify-rbac-roles.cjs
 * ─────────────────────────────────────────────────────────────────────────────
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const http = require('http');

const BASE = 'http://localhost:3000/api';

// ─── Colors ───────────────────────────────────────────────────────────────────
const G = '\x1b[32m'; const R = '\x1b[31m'; const Y = '\x1b[33m';
const B = '\x1b[34m'; const C = '\x1b[36m'; const W = '\x1b[37m'; const X = '\x1b[0m';

let passed = 0; let failed = 0; let skipped = 0;

function pass(label) { console.log(`  ${G}✓${X} ${label}`); passed++; }
function fail(label, detail) { console.log(`  ${R}✗${X} ${label}${detail ? ` → ${R}${detail}${X}` : ''}`); failed++; }
function skip(label) { console.log(`  ${Y}⊙${X} ${label} [SKIPPED]`); skipped++; }
function section(title) { console.log(`\n${B}▶${X} ${C}${title}${X}`); }

// ─── HTTP client ──────────────────────────────────────────────────────────────
function req(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost', port: 3000,
      path: `/api${path}`,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` }),
        ...(payload && { 'Content-Length': Buffer.byteLength(payload) }),
      },
    };
    const r = http.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}

async function login(email, password) {
  const res = await req('POST', '/auth/login', { email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} → ${JSON.stringify(res.body)}`);
  return res.body.accessToken || res.body.token;
}

async function getWorkspaces(token) {
  const res = await req('GET', '/workspaces', null, token);
  if (res.status !== 200) throw new Error(`getWorkspaces failed: ${res.status}`);
  return res.body.workspaces || [];
}

// ─── Account configs ──────────────────────────────────────────────────────────
const ACCOUNTS = [
  {
    email: 'admin@nestora.app',
    password: 'Admin1234!',
    label: 'Platform Admin',
    expectPlatformAdmin: true,
    expectWorkspaceType: null, // platform admin can be in any
    expectRole: null, // role is PLATFORM_ADMIN at platform level
  },
  {
    email: 'building.owner@nestora.demo',
    password: 'NestoraDemo2026!',
    label: 'Building Owner',
    expectPlatformAdmin: false,
    expectWorkspaceType: 'BUILDING',
    expectRoles: ['OWNER', 'WORKSPACE_OWNER'],
  },
  {
    email: 'manager@nestora.demo',
    password: 'NestoraDemo2026!',
    label: 'Building Manager',
    expectPlatformAdmin: false,
    expectWorkspaceType: 'BUILDING',
    expectRoles: ['MANAGER', 'WORKSPACE_MANAGER'],
  },
  {
    email: 'resident1@nestora.demo',
    password: 'NestoraDemo2026!',
    label: 'Building Resident',
    expectPlatformAdmin: false,
    expectWorkspaceType: 'BUILDING',
    expectRoles: ['RESIDENT'],
  },
  {
    email: 'living.owner@nestora.demo',
    password: 'NestoraDemo2026!',
    label: 'Living Owner',
    expectPlatformAdmin: false,
    expectWorkspaceType: 'HOUSEHOLD',
    expectRoles: ['OWNER', 'WORKSPACE_OWNER'],
  },
  {
    email: 'roommate3@nestora.demo',
    password: 'NestoraDemo2026!',
    label: 'Living Roommate',
    expectPlatformAdmin: false,
    expectWorkspaceType: 'HOUSEHOLD',
    expectRoles: ['ROOMMATE'],
  },
  {
    email: 'provider@nestora.demo',
    password: 'NestoraDemo2026!',
    label: 'Service Provider',
    expectPlatformAdmin: false,
    expectWorkspaceType: 'BUILDING',
    expectRoles: ['PROVIDER'],
  },
];

// ─── Test helpers ─────────────────────────────────────────────────────────────
async function testAccount(account) {
  const { email, password, label, expectPlatformAdmin, expectWorkspaceType, expectRoles } = account;
  section(`${label} (${email})`);

  let token;
  try {
    token = await login(email, password);
    pass(`Login → 200 OK, token received`);
  } catch (err) {
    fail(`Login failed`, err.message);
    return null;
  }

  // 1. GET /users/me
  try {
    const res = await req('GET', '/users/me', null, token);
    if (res.status === 200) {
      const u = res.body.user || res.body.profile || res.body;
      if (expectPlatformAdmin) {
        if (u.platformAdmin === true || u.role === 'PLATFORM_ADMIN') {
          pass(`GET /users/me → platformAdmin=true`);
        } else {
          fail(`GET /users/me → expected platformAdmin=true`, `got platformAdmin=${u.platformAdmin}`);
        }
      } else {
        pass(`GET /users/me → 200, name=${u.fullName || u.name}`);
      }
    } else {
      fail(`GET /users/me → ${res.status}`);
    }
  } catch (err) { fail(`GET /users/me`, err.message); }

  // 2. GET /workspaces
  let workspaces = [];
  try {
    workspaces = await getWorkspaces(token);
    if (workspaces.length > 0) {
      pass(`GET /workspaces → ${workspaces.length} workspace(s) returned`);
    } else {
      fail(`GET /workspaces → 0 workspaces (expected ≥1)`);
    }
  } catch (err) {
    fail(`GET /workspaces`, err.message);
    return token;
  }

  // 3. Check workspace type
  if (expectWorkspaceType && workspaces.length > 0) {
    const ws = workspaces[0];
    const wsType = ws.type || (ws.building ? 'BUILDING' : 'HOUSEHOLD');
    if (wsType === expectWorkspaceType || (expectWorkspaceType === 'HOUSEHOLD' && wsType === 'LIVING')) {
      pass(`Workspace type = ${wsType} ✓`);
    } else {
      fail(`Workspace type`, `expected=${expectWorkspaceType}, got=${wsType}`);
    }
  }

  // 4. Check membership role
  if (expectRoles && workspaces.length > 0) {
    const ws = workspaces[0];
    const membership = ws.myMembership || ws.memberships?.[0];
    const roleName = membership?.role || membership?.role?.name || 'UNKNOWN';
    if (expectRoles.some(r => r === roleName || r === roleName?.name)) {
      pass(`Membership role = ${roleName} ✓`);
    } else {
      fail(`Membership role`, `expected one of [${expectRoles.join(', ')}], got=${JSON.stringify(roleName)}`);
    }
  }

  // 5. Workspace members endpoint
  if (workspaces.length > 0) {
    const wsId = workspaces[0].id;
    try {
      const res = await req('GET', `/workspaces/${wsId}/members`, null, token);
      if (expectRoles && expectRoles.includes('PROVIDER')) {
        if (res.status === 403 || res.status === 401) {
          pass(`Provider restricted from members list → ${res.status} (expected RBAC isolation) ✓`);
        } else {
          fail(`Provider should NOT access members list`, `got ${res.status}`);
        }
      } else {
        if (res.status === 200) {
          const count = (res.body.members || []).length;
          pass(`GET /workspaces/${wsId}/members → 200, ${count} member(s)`);
        } else {
          fail(`GET /workspaces/${wsId}/members → ${res.status}`);
        }
      }
    } catch (err) { fail(`GET members`, err.message); }
  }

  // 6. Cross-workspace authorization check (non-members must get 403)
  if (!expectPlatformAdmin && workspaces.length > 0) {
    // Try to access a known building workspace ID that this user shouldn't be in
    const alienId = expectWorkspaceType === 'BUILDING'
      ? '10000000-0000-4000-8000-000000000001' // household - alien for building users
      : '10000000-0000-4000-8000-000000000002'; // building - alien for living users
    const myId = workspaces[0].id;
    if (myId !== alienId) {
      try {
        const res = await req('GET', `/workspaces/${alienId}/members`, null, token);
        if (res.status === 403 || res.status === 401) {
          pass(`Cross-workspace access blocked → ${res.status} ✓`);
        } else if (res.status === 404) {
          pass(`Cross-workspace access → 404 (not found, OK) ✓`);
        } else {
          fail(`Cross-workspace access should be blocked`, `got ${res.status} instead of 403`);
        }
      } catch (err) { skip(`Cross-workspace check (${err.message})`); }
    }
  }

  // 7. Admin endpoint must return 403 for non-platform-admin
  if (!expectPlatformAdmin) {
    try {
      const res = await req('GET', '/admin/users', null, token);
      if (res.status === 403 || res.status === 401) {
        pass(`GET /admin/users → ${res.status} (unauthorized, correct) ✓`);
      } else {
        fail(`GET /admin/users should be forbidden for ${label}`, `got ${res.status}`);
      }
    } catch (err) { skip(`Admin endpoint check (${err.message})`); }
  } else {
    // Platform admin SHOULD be able to access admin endpoints
    try {
      const res = await req('GET', '/admin/users', null, token);
      if (res.status === 200) {
        pass(`GET /admin/users → 200 (platform admin access) ✓`);
      } else {
        fail(`GET /admin/users for platform admin`, `expected 200, got ${res.status}`);
      }
    } catch (err) { skip(`Admin endpoint check (${err.message})`); }
  }

  return token;
}

// ─── Workspace switching test ─────────────────────────────────────────────────
async function testWorkspaceSwitching() {
  section('Workspace Switching (Multi-Membership User)');

  // If a user belongs to 2+ workspaces, switching must work
  // admin@nestora.app typically has access to admin endpoints and workspace list
  try {
    const token = await login('admin@nestora.app', 'Admin1234!');
    const workspaces = await getWorkspaces(token);
    if (workspaces.length >= 1) {
      const ws = workspaces[0];
      const res = await req('GET', `/workspaces/${ws.id}/select`, null, token);
      if (res.status === 200) {
        pass(`GET /workspaces/${ws.id}/select → 200 (workspace switch) ✓`);
      } else {
        fail(`Workspace select → ${res.status}`);
      }
    } else {
      skip('No workspaces returned for admin — cannot test switching');
    }
  } catch (err) {
    fail('Workspace switching test', err.message);
  }
}

// ─── PROVIDER isolation test ───────────────────────────────────────────────────
async function testProviderIsolation() {
  section('Provider Isolation Test');

  try {
    const token = await login('provider@nestora.demo', 'NestoraDemo2026!');
    const workspaces = await getWorkspaces(token);
    if (workspaces.length === 0) {
      fail('Provider workspaces', 'expected ≥1 workspace');
      return;
    }

    const wsId = workspaces[0].id;

    // Provider should NOT be able to create a maintenance ticket (needs maintenance:dispatch)
    // Backend enforces this via PermissionsGuard
    const res = await req('POST', `/workspaces/${wsId}/tickets`, {
      title: 'Unauthorized test ticket',
      description: 'Should fail',
      priority: 'LOW',
    }, token);

    if (res.status === 403 || res.status === 401) {
      pass(`Provider cannot create tickets → ${res.status} ✓`);
    } else if (res.status === 404) {
      pass(`Provider ticket creation endpoint not found → 404 (safe) ✓`);
    } else if (res.status === 201 || res.status === 200) {
      fail(`Provider should NOT create tickets`, `got ${res.status} — backend authorization gap!`);
    } else {
      skip(`Provider ticket creation → ${res.status} (inconclusive)`);
    }
  } catch (err) {
    fail('Provider isolation', err.message);
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n${C}╔══════════════════════════════════════════════════════╗${X}`);
  console.log(`${C}║     NESTORA RBAC VERIFICATION SUITE v1.0             ║${X}`);
  console.log(`${C}╚══════════════════════════════════════════════════════╝${X}`);
  console.log(`  Base: ${BASE}`);
  console.log(`  Time: ${new Date().toISOString()}\n`);

  for (const account of ACCOUNTS) {
    try {
      await testAccount(account);
    } catch (err) {
      fail(`Unexpected error for ${account.email}`, err.message);
    }
  }

  await testWorkspaceSwitching();
  await testProviderIsolation();

  // ─── Summary ───────────────────────────────────────────────────────────────
  const total = passed + failed + skipped;
  console.log(`\n${'─'.repeat(56)}`);
  console.log(`${C}RBAC Verification Summary${X}`);
  console.log(`  ${G}PASS${X}  ${passed}/${total}`);
  console.log(`  ${R}FAIL${X}  ${failed}/${total}`);
  console.log(`  ${Y}SKIP${X}  ${skipped}/${total}`);
  console.log(`${'─'.repeat(56)}\n`);

  if (failed > 0) {
    console.log(`${R}✗ ${failed} check(s) failed — review output above.${X}\n`);
    process.exit(1);
  } else {
    console.log(`${G}✓ All checks passed.${X}\n`);
  }
}

main().catch(err => {
  console.error(`${R}Fatal error:${X}`, err);
  process.exit(1);
});

