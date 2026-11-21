const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
require('dotenv').config({ path: path.resolve('backend/.env') });

function checkServer() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:3000/api', (res) => {
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function runScript(scriptPath) {
  return new Promise((resolve, reject) => {
    console.log(`\n======================================================`);
    console.log(`Running script: ${path.basename(scriptPath)}`);
    console.log(`======================================================\n`);
    const proc = spawn('node', [scriptPath], { stdio: 'inherit' });
    proc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Script ${path.basename(scriptPath)} exited with code ${code}`));
    });
  });
}

async function main() {
  const backendDist = path.resolve('backend/nestora/dist/nestora/src/main.js');
  console.log('Starting backend server from:', backendDist);

  const proc = spawn('node', [backendDist], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: '3000',
      DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:root@localhost:5432/nestora_db?schema=public',
      JWT_SECRET: process.env.JWT_SECRET || 'nestora-super-secret-jwt-key-2026',
    },
  });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (await checkServer()) {
      ready = true;
      break;
    }
  }

  if (!ready) {
    proc.kill();
    console.error('Backend failed to start on http://127.0.0.1:3000');
    process.exit(1);
  }

  console.log('Backend is listening on http://127.0.0.1:3000. Running test suites...\n');

  try {
    // Initial cleanup
    await runScript(path.resolve('backend/nestora/scripts/cleanup-test-data.cjs'));

    // Suite 1: Registration and Theme verification
    await runScript(path.resolve('backend/nestora/scripts/verify-registration-and-theme.cjs'));
    
    // Suite 2: RBAC and Role-Specific Dashboards verification
    await runScript(path.resolve('backend/nestora/scripts/verify-rbac-roles.cjs'));

    // Suite 3: Shared Core & Nestora Buildings Full Functional Suite
    await runScript(path.resolve('backend/nestora/scripts/verify-full-features.cjs'));

    // Suite 4: Nestora Living Full Functional Suite (Expenses, Splits, Debts, Settlements, Tasks, Shopping, Bills, Budgets, Rules, Onboarding, Guests, Facilities, Maintenance)
    await runScript(path.resolve('backend/nestora/scripts/verify-living-features.cjs'));

    // Suite 5: Workspace Isolation & Permissions Security Verification
    await runScript(path.resolve('backend/nestora/scripts/verify-permissions.cjs'));

    // Post-run cleanup
    await runScript(path.resolve('backend/nestora/scripts/cleanup-test-data.cjs'));

    console.log('\n======================================================');
    console.log('ALL E2E VERIFICATION SUITES COMPLETED SUCCESSFULLY! 🎉');
    console.log('======================================================\n');
    proc.kill();
    process.exit(0);
  } catch (err) {
    console.error('\nE2E Suite failure:', err.message);
    try {
      await runScript(path.resolve('backend/nestora/scripts/cleanup-test-data.cjs'));
    } catch (_) {}
    proc.kill();
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
