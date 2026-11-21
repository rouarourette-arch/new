const http = require('http');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve('backend/.env') });

const pgClient = new Client({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:root@localhost:5432/nestora_db',
});

function request(method, urlPath, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const fullPath = urlPath.startsWith('/api') ? urlPath : '/api' + (urlPath.startsWith('/') ? urlPath : '/' + urlPath);
    const options = {
      method,
      hostname: '127.0.0.1',
      port: 3000,
      path: fullPath,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = data ? JSON.parse(data) : null;
        } catch (_) {
          json = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json,
        });
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function run() {
  await pgClient.connect();
  console.log('\n======================================================');
  console.log('STARTING NESTORA LIVING FULL FEATURE VERIFICATION');
  console.log('======================================================\n');

  const ts = Date.now();
  const ownerEmail = `living_owner_${ts}@nestora.demo`;
  const roommateEmail = `living_roommate_${ts}@nestora.demo`;

  try {
    // 1. Register Owner with LIVING Workspace
    console.log('--- Step 1: Register Living Owner & Workspace ---');
    const regRes = await request('POST', '/auth/register', {
      email: ownerEmail,
      password: 'StrongPassword123',
      fullName: 'Living Roommate Owner',
      communityType: 'LIVING',
      workspaceName: `Living Suite ${ts}`,
    });
    assert(regRes.statusCode === 201, `Living owner registered (status: ${regRes.statusCode})`);
    const ownerToken = regRes.data.accessToken || regRes.data.tokens?.accessToken;
    const ownerId = regRes.data.user.id;
    const workspaceId = regRes.data.workspace.id;
    assert(!!ownerToken && !!workspaceId, 'Owner token and Living Workspace ID received');

    // 2. Register Second Roommate User
    console.log('\n--- Step 2: Register Second Roommate User ---');
    const regRomRes = await request('POST', '/auth/register', {
      email: roommateEmail,
      password: 'StrongPassword123',
      fullName: 'Alex Roommate',
      communityType: 'LIVING',
      workspaceName: `Temp Living ${ts}`,
    });
    assert(regRomRes.statusCode === 201, `Second roommate registered (status: ${regRomRes.statusCode})`);
    const roommateToken = regRomRes.data.accessToken || regRomRes.data.tokens?.accessToken;
    const roommateId = regRomRes.data.user.id;

    // 3. Add Roommate to Living Workspace
    console.log('\n--- Step 3: Add Roommate Member to Living Workspace ---');
    // Ensure membership in database
    const roommateRoleRes = await pgClient.query("SELECT id FROM roles WHERE name = 'ROOMMATE' LIMIT 1");
    const roommateRoleId = roommateRoleRes.rows[0]?.id;
    await pgClient.query(
      'INSERT INTO memberships (id, "userId", "workspaceId", "roleId", status) VALUES (gen_random_uuid(), $1, $2, $3, $4)',
      [roommateId, workspaceId, roommateRoleId, 'ACTIVE']
    );
    const membersRes = await request('GET', `/workspaces/${workspaceId}/members`, null, ownerToken);
    assert(membersRes.statusCode === 200, 'Workspace members retrieved');
    assert(membersRes.data.members.length >= 2, 'Living workspace has at least 2 members');

    // 4. Create Shared Expense with Multi-Split
    console.log('\n--- Step 4: Create Shared Household Expense with Multi-Split & Debt Generation ---');
    const expRes = await request('POST', `/households/${workspaceId}/expenses`, {
      title: 'Weekly Trader Joes Groceries',
      amount: 100.0,
      category: 'GROCERIES',
      expenseDate: '2026-11-16',
      splitMethod: 'EQUAL',
      payerUserId: ownerId,
      participants: [
        { userId: ownerId },
        { userId: roommateId },
      ],
      description: 'Communal supplies, eggs, and milk',
    }, ownerToken);

    assert(expRes.statusCode === 201, `Shared expense created (status: ${expRes.statusCode})`);
    const expenseId = expRes.data.expense.id;
    assert(Number(expRes.data.expense.amount) === 100.0, 'Expense amount is 100.00');

    // 5. Query Household Debts
    console.log('\n--- Step 5: Query Household Debts Generated by Split Engine ---');
    const debtsRes = await request('GET', `/households/${workspaceId}/debts`, null, roommateToken);
    assert(debtsRes.statusCode === 200, 'Debts retrieved');
    const debts = debtsRes.data.debts;
    assert(debts.length >= 1, `Found ${debts.length} debt record(s)`);
    const activeDebt = debts.find((d) => d.expenseId === expenseId);
    assert(!!activeDebt, 'Found active debt for Trader Joes expense');
    assert(Number(activeDebt.remainingAmount) === 50.0, `Roommate owes 50.00 (got: ${activeDebt.remainingAmount})`);
    assert(activeDebt.status === 'PENDING', 'Debt status is PENDING');

    // 6. Record Partial Settlement
    console.log('\n--- Step 6: Record Partial Settlement Payment ---');
    const partialSettlementRes = await request('POST', `/households/${workspaceId}/debts/${activeDebt.id}/settlements`, {
      amount: 20.0,
      method: 'CASH',
      note: 'Part 1 of repayment in cash',
      settlementDate: '2026-11-16',
    }, roommateToken);

    assert(partialSettlementRes.statusCode === 201, 'Partial settlement recorded');
    assert(partialSettlementRes.data.debt.status === 'PARTIALLY_PAID', 'Debt status updated to PARTIALLY_PAID');
    assert(Number(partialSettlementRes.data.debt.remainingAmount) === 30.0, 'Remaining debt amount is 30.00');

    // 7. Record Remaining Settlement to Fully Clear Debt
    console.log('\n--- Step 7: Record Final Settlement Payment to Fully Settle Debt ---');
    const finalSettlementRes = await request('POST', `/households/${workspaceId}/debts/${activeDebt.id}/settlements`, {
      amount: 30.0,
      method: 'BANK_TRANSFER',
      note: 'Part 2 of repayment via wire',
      settlementDate: '2026-11-16',
    }, roommateToken);

    assert(finalSettlementRes.statusCode === 201, 'Final settlement recorded');
    assert(finalSettlementRes.data.debt.status === 'PAID', 'Debt status updated to PAID');
    assert(Number(finalSettlementRes.data.debt.remainingAmount) === 0.0, 'Remaining debt amount is 0.00');

    // 8. Verify Settlements Endpoint
    console.log('\n--- Step 8: Verify Settlements Query Endpoint ---');
    const allSetsRes = await request('GET', `/households/${workspaceId}/debts/settlements`, null, ownerToken);
    assert(allSetsRes.statusCode === 200, 'Settlements endpoint returned 200');
    assert(allSetsRes.data.settlements.length >= 2, `Retrieved ${allSetsRes.data.settlements.length} settlement records`);

    // 9. Tasks & Chores Management
    console.log('\n--- Step 9: Create, Update Status & Delete Household Task ---');
    const taskRes = await request('POST', `/households/${workspaceId}/tasks`, {
      title: 'Scrub Kitchen Sink & Counters',
      description: 'Use disinfectant spray under sink',
      priority: 'HIGH',
      assignedUserIds: [roommateId],
      dueDate: '2026-11-18',
    }, ownerToken);
    assert(taskRes.statusCode === 201, 'Household task created');
    const taskId = taskRes.data.task.id;

    // Update status
    const taskStatusRes = await request('PATCH', `/households/${workspaceId}/tasks/${taskId}/status`, {
      status: 'COMPLETED',
    }, roommateToken);
    assert(taskStatusRes.statusCode === 200, 'Task status updated to COMPLETED');

    // Delete task
    const delTaskRes = await request('DELETE', `/households/${workspaceId}/tasks/${taskId}`, null, ownerToken);
    assert(delTaskRes.statusCode === 200, 'Task deleted successfully');

    // 10. Shopping Lists & Items
    console.log('\n--- Step 10: Shopping Lists & Items CRUD ---');
    const listRes = await request('POST', `/households/${workspaceId}/shopping-lists`, {
      name: 'Costco Run Weekend',
    }, ownerToken);
    assert(listRes.statusCode === 201, 'Shopping list created');
    const listId = listRes.data.list.id;

    const itemRes = await request('POST', `/households/${workspaceId}/shopping-lists/${listId}/items`, {
      name: 'Paper Towels 12-Pack',
      quantity: 2,
    }, roommateToken);
    assert(itemRes.statusCode === 201, 'Shopping item added');
    const itemId = itemRes.data.item.id;

    const itemUpdateRes = await request('PATCH', `/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`, {
      isPurchased: true,
      quantity: 3,
    }, roommateToken);
    assert(itemUpdateRes.statusCode === 200, 'Shopping item updated with purchased=true');

    const delItemRes = await request('DELETE', `/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`, null, ownerToken);
    assert(delItemRes.statusCode === 200, 'Shopping item deleted');

    const delListRes = await request('DELETE', `/households/${workspaceId}/shopping-lists/${listId}`, null, ownerToken);
    assert(delListRes.statusCode === 200, 'Shopping list deleted');

    // 11. Household Bills Management
    console.log('\n--- Step 11: Household Bills Management ---');
    const billRes = await request('POST', `/households/${workspaceId}/bills`, {
      name: 'Sonic High-Speed Internet',
      amount: 75.0,
      dueDate: '2026-11-25',
      isRecurring: true,
    }, ownerToken);
    assert(billRes.statusCode === 201, 'Household bill created');
    const billId = billRes.data.bill.id;

    const billUpdateRes = await request('PATCH', `/households/${workspaceId}/bills/${billId}`, {
      amount: 80.0,
    }, ownerToken);
    assert(billUpdateRes.statusCode === 200, 'Household bill updated');

    const delBillRes = await request('DELETE', `/households/${workspaceId}/bills/${billId}`, null, ownerToken);
    assert(delBillRes.statusCode === 200, 'Household bill deleted');

    // 12. Budgets Management
    console.log('\n--- Step 12: Household Budgets & Tracking ---');
    const budgetRes = await request('POST', `/households/${workspaceId}/budgets`, {
      name: 'November Utilities Ceiling',
      amount: 350.0,
      period: 'MONTHLY',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    }, ownerToken);
    assert(budgetRes.statusCode === 201, 'Household budget created');
    const budgetId = budgetRes.data.budget.id;

    const budgetListRes = await request('GET', `/households/${workspaceId}/budgets`, null, ownerToken);
    assert(budgetListRes.statusCode === 200, 'Budgets list retrieved');
    assert(budgetListRes.data.budgets.some((b) => b.id === budgetId), 'Budget found in list');

    const delBudgetRes = await request('DELETE', `/households/${workspaceId}/budgets/${budgetId}`, null, ownerToken);
    assert(delBudgetRes.statusCode === 200, 'Budget deleted');

    // 13. Calendar Events & Reminders
    console.log('\n--- Step 13: Calendar Events & Reminders ---');
    const eventRes = await request('POST', `/households/${workspaceId}/calendar-events`, {
      title: 'Apartment Deep Clean Session',
      startDate: '2026-11-21T10:00:00Z',
      endDate: '2026-11-21T13:00:00Z',
      description: 'Everyone participates',
      location: 'Main Living Room',
    }, ownerToken);
    assert(eventRes.statusCode === 201, 'Calendar event created');
    const eventId = eventRes.data.event.id;

    const delEventRes = await request('DELETE', `/households/${workspaceId}/calendar-events/${eventId}`, null, ownerToken);
    assert(delEventRes.statusCode === 200, 'Calendar event deleted');

    const remRes = await request('POST', `/households/${workspaceId}/reminders`, {
      title: 'Move trash bins to curb',
      message: 'Garbage truck arrives 7am Tuesday',
      reminderDate: '2026-11-17T20:00:00Z',
      category: 'GENERAL',
    }, ownerToken);
    assert(remRes.statusCode === 201, 'Household reminder created');
    const remId = remRes.data.reminder.id;

    const delRemRes = await request('DELETE', `/households/${workspaceId}/reminders/${remId}`, null, ownerToken);
    assert(delRemRes.statusCode === 200, 'Household reminder deleted');

    // 14. House Rules & Roommate Acknowledgment via HTTP
    console.log('\n--- Step 14: House Rules & Acknowledgment ---');
    const ruleRes = await request('POST', `/households/${workspaceId}/rules`, {
      title: 'No loud music after 22:00',
      description: 'Respect quiet study and rest hours',
      category: 'Noise & Quiet Hours',
    }, ownerToken);
    assert(ruleRes.statusCode === 201, 'House rule created via HTTP');
    const ruleId = ruleRes.data.rule.id;

    const ackRes = await request('POST', `/households/${workspaceId}/rules/${ruleId}/acknowledge`, {}, roommateToken);
    assert(ackRes.statusCode === 201, 'Roommate acknowledged house rule via HTTP');
    assert(ackRes.data.rule.hasUserAgreed === true, 'Rule hasUserAgreed is true');

    const rulesListRes = await request('GET', `/households/${workspaceId}/rules`, null, roommateToken);
    assert(rulesListRes.statusCode === 200, 'Rules list retrieved');
    assert(rulesListRes.data.rules.length >= 1, 'Rule found in household rules list');

    const delRuleRes = await request('DELETE', `/households/${workspaceId}/rules/${ruleId}`, null, ownerToken);
    assert(delRuleRes.statusCode === 200, 'House rule deleted via HTTP');

    // 15. Onboarding Items & Toggle via HTTP
    console.log('\n--- Step 15: Onboarding Items & Progress ---');
    const onbRes = await request('POST', `/households/${workspaceId}/onboarding`, {
      roommateName: 'New Roommate',
      email: 'newroommate@test.com',
      roomOrUnit: 'Bedroom B',
      notes: 'Provide wifi details and spare key',
    }, ownerToken);
    assert(onbRes.statusCode === 201, 'Onboarding item created via HTTP');
    const onbId = onbRes.data.item.id;

    const toggleOnbRes = await request('PATCH', `/households/${workspaceId}/onboarding/${onbId}/toggle`, {}, ownerToken);
    assert(toggleOnbRes.statusCode === 200, 'Onboarding item toggled to COMPLETED');
    assert(toggleOnbRes.data.item.checklistStatus === 'COMPLETED', 'Onboarding status is COMPLETED');

    const delOnbRes = await request('DELETE', `/households/${workspaceId}/onboarding/${onbId}`, null, ownerToken);
    assert(delOnbRes.statusCode === 200, 'Onboarding item deleted via HTTP');

    // 16. Guest Registry via HTTP
    console.log('\n--- Step 16: Guest Registry Lifecycle ---');
    const guestRes = await request('POST', `/households/${workspaceId}/guests`, {
      guestName: 'Weekend Guest',
      arrivalDate: '2026-11-28T14:00:00Z',
      departureDate: '2026-11-30T11:00:00Z',
      notes: 'Staying in Guest Room',
    }, ownerToken);
    assert(guestRes.statusCode === 201, 'Guest registered via HTTP');
    const guestId = guestRes.data.guest.id;

    const patchGuestRes = await request('PATCH', `/households/${workspaceId}/guests/${guestId}`, {
      status: 'CHECKED_IN',
    }, ownerToken);
    assert(patchGuestRes.statusCode === 200, 'Guest status updated to CHECKED_IN');

    const delGuestRes = await request('DELETE', `/households/${workspaceId}/guests/${guestId}`, null, ownerToken);
    assert(delGuestRes.statusCode === 200, 'Guest record deleted via HTTP');

    // 17. Facilities, Inspections & Reservation Conflict Detection via HTTP
    console.log('\n--- Step 17: Facilities, Inspections & Conflict Detection ---');
    const facRes = await request('POST', `/households/${workspaceId}/facilities`, {
      name: 'Common Kitchen',
      location: 'Ground Floor',
      hours: '06:00 - 23:00',
      equipment: 'Gas Range, Microwave, Dual Sink',
    }, ownerToken);
    assert(facRes.statusCode === 201, 'Facility created via HTTP');
    const facId = facRes.data.facility.id;

    const inspRes = await request('POST', `/households/${workspaceId}/facilities/${facId}/inspections`, {
      status: 'PASSED',
      notes: 'All burners functional, fire extinguisher inspected',
    }, ownerToken);
    assert(inspRes.statusCode === 201, 'Equipment inspection logged via HTTP');

    const resv1 = await request('POST', `/households/${workspaceId}/facilities/${facId}/reservations`, {
      title: 'Batch Cooking',
      startTime: '2026-12-01T17:00:00Z',
      endTime: '2026-12-01T19:00:00Z',
    }, ownerToken);
    assert(resv1.statusCode === 201, 'First reservation confirmed via HTTP');
    const resvId = resv1.data.reservation.id;

    // Conflicting overlapping reservation
    const conflictResv = await request('POST', `/households/${workspaceId}/facilities/${facId}/reservations`, {
      title: 'Dinner Prep (Overlapping)',
      startTime: '2026-12-01T18:00:00Z',
      endTime: '2026-12-01T20:00:00Z',
    }, roommateToken);
    assert(conflictResv.statusCode === 400, 'Conflicting reservation correctly rejected with HTTP 400');

    await request('DELETE', `/households/${workspaceId}/facilities/${facId}/reservations/${resvId}`, null, ownerToken);
    await request('DELETE', `/households/${workspaceId}/facilities/${facId}`, null, ownerToken);

    // 18. Household Maintenance via HTTP
    console.log('\n--- Step 18: Household Maintenance Workflow ---');
    const mtnRes = await request('POST', `/households/${workspaceId}/maintenance`, {
      title: 'Kitchen Sink Drain Slow',
      category: 'Plumbing',
      urgency: 'Medium',
      room: 'Kitchen',
      description: 'Water drains slowly after dishes',
    }, roommateToken);
    assert(mtnRes.statusCode === 201, 'Household maintenance ticket created via HTTP');
    const mtnId = mtnRes.data.request.id;

    const resolveMtn = await request('PATCH', `/households/${workspaceId}/maintenance/${mtnId}`, {
      status: 'RESOLVED',
    }, ownerToken);
    assert(resolveMtn.statusCode === 200, 'Maintenance ticket marked as RESOLVED via HTTP');
    assert(resolveMtn.data.request.status === 'RESOLVED', 'Ticket status confirmed RESOLVED');
    assert(!!resolveMtn.data.request.resolvedAt, 'Ticket has resolvedAt timestamp');

    const delMtn = await request('DELETE', `/households/${workspaceId}/maintenance/${mtnId}`, null, ownerToken);
    assert(delMtn.statusCode === 200, 'Maintenance ticket deleted via HTTP');

    console.log('\n======================================================');
    console.log(`ALL NESTORA LIVING TESTS PASSED! (${passed} tests passed, 0 failed)`);
    console.log('======================================================\n');
  } finally {
    // Cleanup created test records
    try {
      await pgClient.query(`DELETE FROM users WHERE email IN ($1, $2)`, [ownerEmail, roommateEmail]);
    } catch (_) {}
    await pgClient.end();
  }
}

run().catch((err) => {
  console.error('\nVerification failed:', err);
  process.exit(1);
});
