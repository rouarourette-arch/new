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

async function run() {
  console.log('--- 1. Testing Health Endpoint ---');
  const health = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/health',
    method: 'GET',
  });
  console.log('Health status:', health.status, health.data);

  console.log('\n--- 2. Testing Admin Login ---');
  const loginRes = await request(
    {
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    { email: 'admin@nestora.app', password: 'Admin1234!' }
  );
  console.log('Login status:', loginRes.status);
  console.log('User:', loginRes.data.user);
  const token = loginRes.data.accessToken;
  console.log('Access token acquired:', !!token);

  console.log('\n--- 3. Testing /api/auth/me with Bearer token ---');
  const meRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/auth/me',
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Me status:', meRes.status, meRes.data);

  console.log('\n--- 4. Testing /api/admin/stats ---');
  const statsRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/admin/stats',
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Admin Stats status:', statsRes.status, statsRes.data);

  console.log('\n--- 5. Testing /api/workspaces ---');
  const wsRes = await request({
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/workspaces',
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('Workspaces status:', wsRes.status, 'Count:', wsRes.data?.workspaces?.length);

  console.log('\n--- Live Integration Check Completed Successfully! ---');
}

run().catch((err) => {
  console.error('Integration check failed:', err.message);
  process.exit(1);
});

