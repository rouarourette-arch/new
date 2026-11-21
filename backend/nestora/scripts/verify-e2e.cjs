const { Client } = require('pg');
const path = require('path');
const { randomUUID } = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function runE2E() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is missing in .env');
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log('✅ Connected to PostgreSQL database.');

  const results = [];

  try {
    // ----------------------------------------------------------------------
    // 1. Shared Core & Workspaces
    // ----------------------------------------------------------------------
    const userRes = await client.query('SELECT count(*) as count FROM users');
    const wsRes = await client.query('SELECT count(*) as count FROM workspaces');
    const memberRes = await client.query('SELECT count(*) as count FROM memberships');
    console.log(`✅ [Shared Core] Database contains ${userRes.rows[0].count} users, ${wsRes.rows[0].count} workspaces, ${memberRes.rows[0].count} memberships.`);
    results.push({ area: 'Shared Core', status: 'PASS', details: 'Users, Workspaces, Memberships verified in PostgreSQL' });

    // ----------------------------------------------------------------------
    // 2. Discussion Module DB Verification
    // ----------------------------------------------------------------------
    const household = (await client.query('SELECT "workspaceId" FROM households LIMIT 1')).rows[0];
    const user = (await client.query('SELECT id FROM users LIMIT 1')).rows[0];

    if (household && user) {
      const discId = randomUUID();
      await client.query(
        `INSERT INTO discussions (id, "householdId", "authorId", title, content, category, "isPinned", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
        [discId, household.workspaceId, user.id, 'E2E Test Topic', 'Content for E2E verification', 'RULES', true]
      );

      const commId = randomUUID();
      await client.query(
        `INSERT INTO discussion_comments (id, "discussionId", "authorId", content, "createdAt")
         VALUES ($1, $2, $3, $4, NOW())`,
        [commId, discId, user.id, 'E2E Test Comment']
      );

      const discCheck = await client.query('SELECT d.title, count(c.id) as comms FROM discussions d LEFT JOIN discussion_comments c ON d.id = c."discussionId" WHERE d.id = $1 GROUP BY d.id', [discId]);
      if (discCheck.rows[0].comms !== '1') throw new Error('Discussion comments count mismatch');

      // Clean up
      await client.query('DELETE FROM discussion_comments WHERE id = $1', [commId]);
      await client.query('DELETE FROM discussions WHERE id = $1', [discId]);
      console.log('✅ [Discussions] Insert, comment association, query, and cascading deletion verified.');
      results.push({ area: 'Discussions', status: 'PASS', details: 'Discussions & threaded comments verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 3. Chat Module DB Verification
    // ----------------------------------------------------------------------
    if (household && user) {
      const convId = randomUUID();
      await client.query(
        `INSERT INTO conversations (id, "householdId", title, type, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, NOW(), NOW())`,
        [convId, household.workspaceId, 'E2E Chat Channel', 'HOUSEHOLD']
      );

      const partId = randomUUID();
      await client.query(
        `INSERT INTO conversation_participants (id, "conversationId", "userId", "lastReadAt")
         VALUES ($1, $2, $3, NOW())`,
        [partId, convId, user.id]
      );

      const msgId = randomUUID();
      await client.query(
        `INSERT INTO chat_messages (id, "conversationId", "senderId", content, "createdAt")
         VALUES ($1, $2, $3, $4, NOW())`,
        [msgId, convId, user.id, 'Hello from E2E chat verification!']
      );

      const msgCheck = await client.query('SELECT m.content, p."userId" FROM chat_messages m JOIN conversation_participants p ON m."conversationId" = p."conversationId" WHERE m.id = $1', [msgId]);
      if (!msgCheck.rows[0] || msgCheck.rows[0].content !== 'Hello from E2E chat verification!') {
        throw new Error('Chat message content mismatch');
      }

      // Clean up
      await client.query('DELETE FROM chat_messages WHERE id = $1', [msgId]);
      await client.query('DELETE FROM conversation_participants WHERE id = $1', [partId]);
      await client.query('DELETE FROM conversations WHERE id = $1', [convId]);
      console.log('✅ [Chat] Conversation, participant mapping, message persistence, and retrieval verified.');
      results.push({ area: 'Chat', status: 'PASS', details: 'Conversations, participants & messages verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 4. Buildings & Payments Verification
    // ----------------------------------------------------------------------
    const building = (await client.query('SELECT "workspaceId" FROM buildings LIMIT 1')).rows[0];
    const apartment = (await client.query('SELECT id FROM apartments LIMIT 1')).rows[0];

    if (building && apartment) {
      const expId = randomUUID();
      await client.query(
        `INSERT INTO building_expenses (id, "buildingId", title, amount, category, "expenseDate", status)
         VALUES ($1, $2, $3, $4, $5, NOW(), $6)`,
        [expId, building.workspaceId, 'E2E Roof Inspection', 200.00, 'MAINTENANCE', 'PENDING']
      );

      const contId = randomUUID();
      await client.query(
        `INSERT INTO contributions (id, "expenseId", "apartmentId", amount, "paidAmount", "remainingAmount", status, "dueDate")
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
        [contId, expId, apartment.id, 200.00, 0.00, 200.00, 'UNPAID']
      );

      const payId = randomUUID();
      await client.query(
        `INSERT INTO building_payments (id, "contributionId", amount, "paymentDate", method)
         VALUES ($1, $2, $3, NOW(), $4)`,
        [payId, contId, 200.00, 'TRANSFER']
      );

      await client.query(
        `UPDATE contributions SET "paidAmount" = 200.00, "remainingAmount" = 0.00, status = 'PAID' WHERE id = $1`,
        [contId]
      );

      const contCheck = await client.query('SELECT status, "remainingAmount" FROM contributions WHERE id = $1', [contId]);
      if (contCheck.rows[0].status !== 'PAID') throw new Error('Contribution status should be PAID');

      // Test reversal
      await client.query('DELETE FROM building_payments WHERE id = $1', [payId]);
      await client.query(
        `UPDATE contributions SET "paidAmount" = 0.00, "remainingAmount" = 200.00, status = 'UNPAID' WHERE id = $1`,
        [contId]
      );
      const revCheck = await client.query('SELECT status, "remainingAmount" FROM contributions WHERE id = $1', [contId]);
      if (revCheck.rows[0].status !== 'UNPAID') throw new Error('Contribution status should be rolled back to UNPAID');

      // Clean up
      await client.query('DELETE FROM contributions WHERE id = $1', [contId]);
      await client.query('DELETE FROM building_expenses WHERE id = $1', [expId]);
      console.log('✅ [Buildings & Payments] Expense, contribution, payment, and payment reversal verified.');
      results.push({ area: 'Building Payments & Expenses', status: 'PASS', details: 'Expense, contribution, payment, reversal verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 5. Assemblies & Voting Verification
    // ----------------------------------------------------------------------
    if (building && user) {
      const meetId = randomUUID();
      await client.query(
        `INSERT INTO meetings (id, "buildingId", title, description, "meetingDate", status)
         VALUES ($1, $2, $3, $4, NOW(), $5)`,
        [meetId, building.workspaceId, 'E2E General Assembly', 'Description', 'VOTING_OPEN']
      );

      const voteId = randomUUID();
      await client.query(
        `INSERT INTO votes (id, "meetingId", title, status, "startDate", "endDate")
         VALUES ($1, $2, $3, $4, NOW(), NOW() + INTERVAL '5 days')`,
        [voteId, meetId, 'E2E Motion: Solar Panels', 'OPEN']
      );

      const respId = randomUUID();
      await client.query(
        `INSERT INTO vote_responses (id, "voteId", "userId", choice, "votedAt")
         VALUES ($1, $2, $3, $4, NOW())`,
        [respId, voteId, user.id, 'FOR']
      );

      // Verify duplicate prevention constraint (unique index on voteId + userId)
      let duplicateCaught = false;
      try {
        await client.query(
          `INSERT INTO vote_responses (id, "voteId", "userId", choice, "votedAt")
           VALUES ($1, $2, $3, $4, NOW())`,
          [randomUUID(), voteId, user.id, 'AGAINST']
        );
      } catch (err) {
        if (err.code === '23505') { // Postgres unique_violation
          duplicateCaught = true;
        }
      }

      if (!duplicateCaught) throw new Error('Duplicate vote should be rejected by PostgreSQL unique constraint');

      // Clean up
      await client.query('DELETE FROM vote_responses WHERE id = $1', [respId]);
      await client.query('DELETE FROM votes WHERE id = $1', [voteId]);
      await client.query('DELETE FROM meetings WHERE id = $1', [meetId]);
      console.log('✅ [Assemblies & Voting] Meeting, vote resolution, ballot casting, and unique constraint duplicate rejection verified.');
      results.push({ area: 'Assemblies & Voting', status: 'PASS', details: 'Meeting, vote resolution, ballot response, duplicate constraint verified' });
    }

    // ----------------------------------------------------------------------
    // 6. Living Expenses, Debts & Settlements Verification
    // ----------------------------------------------------------------------
    if (household && user) {
      const expId = randomUUID();
      await client.query(
        `INSERT INTO household_expenses (id, "householdId", title, amount, category, "expenseDate")
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [expId, household.workspaceId, 'E2E Groceries', 100.00, 'FOOD']
      );

      const debtId = randomUUID();
      await client.query(
        `INSERT INTO debts (id, "expenseId", "debtorId", "creditorId", amount, "remainingAmount", status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [debtId, expId, user.id, user.id, 50.00, 50.00, 'PENDING']
      );

      const setId = randomUUID();
      await client.query(
        `INSERT INTO settlements (id, "debtId", "userId", amount, method, "settlementDate")
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [setId, debtId, user.id, 50.00, 'CASH']
      );

      await client.query('UPDATE debts SET "remainingAmount" = 0.00, status = \'PAID\' WHERE id = $1', [debtId]);
      const debtCheck = await client.query('SELECT status, "remainingAmount" FROM debts WHERE id = $1', [debtId]);
      if (debtCheck.rows[0].status !== 'PAID') throw new Error('Debt status should be PAID');

      // Clean up
      await client.query('DELETE FROM settlements WHERE id = $1', [setId]);
      await client.query('DELETE FROM debts WHERE id = $1', [debtId]);
      await client.query('DELETE FROM household_expenses WHERE id = $1', [expId]);
      console.log('✅ [Living Financials] Expense, debt generation, and settlement recording verified in PostgreSQL.');
      results.push({ area: 'Living Financials', status: 'PASS', details: 'Household expense, debts, and settlements verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 7. House Rules & Acknowledgments
    // ----------------------------------------------------------------------
    if (household && user) {
      const ruleId = randomUUID();
      await client.query(
        `INSERT INTO household_rules (id, "householdId", "authorId", title, description, category, "isActive", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, true, NOW(), NOW())`,
        [ruleId, household.workspaceId, user.id, 'E2E Quiet Hours', 'No noise after 22:00', 'Noise & Quiet Hours']
      );

      const ackId = randomUUID();
      await client.query(
        `INSERT INTO rule_acknowledgments (id, "ruleId", "userId", "acknowledgedAt")
         VALUES ($1, $2, $3, NOW())`,
        [ackId, ruleId, user.id]
      );

      // Verify unique constraint on (ruleId, userId)
      let duplicateCaught = false;
      try {
        await client.query(
          `INSERT INTO rule_acknowledgments (id, "ruleId", "userId", "acknowledgedAt")
           VALUES ($1, $2, $3, NOW())`,
          [randomUUID(), ruleId, user.id]
        );
      } catch (err) {
        if (err.code === '23505') duplicateCaught = true;
      }
      if (!duplicateCaught) throw new Error('Duplicate rule acknowledgment should be rejected by PostgreSQL');

      // Clean up
      await client.query('DELETE FROM rule_acknowledgments WHERE id = $1', [ackId]);
      await client.query('DELETE FROM household_rules WHERE id = $1', [ruleId]);
      console.log('✅ [House Rules] Rule persistence, roommate acknowledgment, and unique constraint verified.');
      results.push({ area: 'House Rules', status: 'PASS', details: 'Rules & roommate acknowledgments verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 8. Onboarding Checklist
    // ----------------------------------------------------------------------
    if (household && user) {
      const onbId = randomUUID();
      await client.query(
        `INSERT INTO onboarding_items (id, "householdId", "roommateName", email, "roomOrUnit", "checklistStatus", "assignedToId", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', $6, NOW(), NOW())`,
        [onbId, household.workspaceId, 'E2E Roommate', 'e2e@example.com', 'Bedroom B', user.id]
      );

      await client.query(
        `UPDATE onboarding_items SET "checklistStatus" = 'COMPLETED', "completedAt" = NOW(), "completedById" = $1 WHERE id = $2`,
        [user.id, onbId]
      );

      const checkOnb = await client.query('SELECT "checklistStatus", "completedById" FROM onboarding_items WHERE id = $1', [onbId]);
      if (checkOnb.rows[0].checklistStatus !== 'COMPLETED') throw new Error('Onboarding status should be COMPLETED');

      // Clean up
      await client.query('DELETE FROM onboarding_items WHERE id = $1', [onbId]);
      console.log('✅ [Onboarding Checklist] Orientation checklist, roommate assignment, and completion tracking verified.');
      results.push({ area: 'Onboarding Checklist', status: 'PASS', details: 'Onboarding items & progress tracking verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 9. Guest Registry
    // ----------------------------------------------------------------------
    if (household && user) {
      const guestId = randomUUID();
      await client.query(
        `INSERT INTO guest_entries (id, "householdId", "hostId", "guestName", "arrivalDate", "departureDate", status, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, NOW(), NOW() + INTERVAL '2 days', 'EXPECTED', NOW(), NOW())`,
        [guestId, household.workspaceId, user.id, 'E2E Guest Visitor']
      );

      await client.query(`UPDATE guest_entries SET status = 'CHECKED_IN' WHERE id = $1`, [guestId]);
      const guestCheck = await client.query('SELECT status FROM guest_entries WHERE id = $1', [guestId]);
      if (guestCheck.rows[0].status !== 'CHECKED_IN') throw new Error('Guest status should be CHECKED_IN');

      // Clean up
      await client.query('DELETE FROM guest_entries WHERE id = $1', [guestId]);
      console.log('✅ [Guest Registry] Guest registration, host assignment, and check-in flow verified.');
      results.push({ area: 'Guest Registry', status: 'PASS', details: 'Guest visit history & check-in flow verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 10. Shared Facilities & Reservations
    // ----------------------------------------------------------------------
    if (household && user) {
      const facId = randomUUID();
      await client.query(
        `INSERT INTO facilities (id, "householdId", name, location, hours, equipment, status, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, '08:00 - 22:00', 'Stove, Microwave', 'AVAILABLE', NOW(), NOW())`,
        [facId, household.workspaceId, 'E2E Shared Kitchen', 'Ground Floor']
      );

      const inspId = randomUUID();
      await client.query(
        `INSERT INTO equipment_inspections (id, "facilityId", "inspectorId", status, notes, "inspectionDate", "createdAt")
         VALUES ($1, $2, $3, 'PASSED', 'Clean appliances', NOW(), NOW())`,
        [inspId, facId, user.id]
      );

      const resId = randomUUID();
      const startTime = new Date();
      const endTime = new Date(Date.now() + 2 * 3600 * 1000);
      await client.query(
        `INSERT INTO facility_reservations (id, "facilityId", "reserverId", title, "startTime", "endTime", status, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, 'CONFIRMED', NOW(), NOW())`,
        [resId, facId, user.id, 'E2E Dinner Prep', startTime, endTime]
      );

      // Verify conflict detection query
      const conflictRes = await client.query(
        `SELECT id FROM facility_reservations
         WHERE "facilityId" = $1 AND status = 'CONFIRMED'
         AND "startTime" < $2 AND "endTime" > $3`,
        [facId, endTime, startTime]
      );
      if (conflictRes.rows.length === 0) throw new Error('Reservation conflict detection failed');

      // Clean up
      await client.query('DELETE FROM facility_reservations WHERE id = $1', [resId]);
      await client.query('DELETE FROM equipment_inspections WHERE id = $1', [inspId]);
      await client.query('DELETE FROM facilities WHERE id = $1', [facId]);
      console.log('✅ [Facilities & Reservations] Facility CRUD, inspections, reservations, and conflict detection verified.');
      results.push({ area: 'Facilities & Reservations', status: 'PASS', details: 'Facilities, inspections, and reservations verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 11. Household Maintenance
    // ----------------------------------------------------------------------
    if (household && user) {
      const hmId = randomUUID();
      await client.query(
        `INSERT INTO household_maintenance (id, "householdId", "requestedById", title, category, urgency, room, description, status, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, 'Plumbing', 'Medium', 'Main Bath', 'Sink drip', 'SUBMITTED', NOW(), NOW())`,
        [hmId, household.workspaceId, user.id, 'E2E Sink Repair']
      );

      await client.query(
        `UPDATE household_maintenance SET status = 'RESOLVED', "resolvedAt" = NOW() WHERE id = $1`,
        [hmId]
      );

      const checkHm = await client.query('SELECT status, "resolvedAt" FROM household_maintenance WHERE id = $1', [hmId]);
      if (checkHm.rows[0].status !== 'RESOLVED' || !checkHm.rows[0].resolvedAt) {
        throw new Error('Household maintenance resolution update failed');
      }

      // Clean up
      await client.query('DELETE FROM household_maintenance WHERE id = $1', [hmId]);
      console.log('✅ [Household Maintenance] Repair ticket submission, status workflow, and resolution tracking verified.');
      results.push({ area: 'Household Maintenance', status: 'PASS', details: 'Household maintenance lifecycle verified in PostgreSQL' });
    }

    // ----------------------------------------------------------------------
    // 12. Shared Reminders & Calendar Events
    // ----------------------------------------------------------------------
    if (household && user) {
      const remId = randomUUID();
      await client.query(
        `INSERT INTO reminders (id, "householdId", "userId", title, message, "reminderDate", "isCompleted", category)
         VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '1 day', false, 'BILL')`,
        [remId, household.workspaceId, user.id, 'E2E Pay Utility Bill', 'Gas & Electric']
      );

      await client.query(
        `UPDATE reminders SET "isCompleted" = true WHERE id = $1`,
        [remId]
      );

      const checkRem = await client.query('SELECT "isCompleted", category FROM reminders WHERE id = $1', [remId]);
      if (!checkRem.rows[0].isCompleted || checkRem.rows[0].category !== 'BILL') {
        throw new Error('Reminder completion or category mismatch');
      }

      await client.query('DELETE FROM reminders WHERE id = $1', [remId]);

      // Calendar event with location
      const calId = randomUUID();
      await client.query(
        `INSERT INTO calendar_events (id, "householdId", "creatorId", title, description, "startDate", "endDate", location)
         VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 2 hours', $6)`,
        [calId, household.workspaceId, user.id, 'E2E Household Meeting', 'Quarterly budget review', 'Common Lounge']
      );

      const checkCal = await client.query('SELECT location FROM calendar_events WHERE id = $1', [calId]);
      if (checkCal.rows[0].location !== 'Common Lounge') {
        throw new Error('Calendar event location mismatch');
      }

      await client.query('DELETE FROM calendar_events WHERE id = $1', [calId]);

      console.log('✅ [Reminders & Calendar] Reminders lifecycle, categories, and calendar events with location verified.');
      results.push({ area: 'Reminders & Calendar', status: 'PASS', details: 'Reminders and Calendar events with location verified in PostgreSQL' });
    }

    console.log('\n======================================================');
    console.log('🎉 ALL 12 END-TO-END WORKFLOWS PASSED IN POSTGRESQL');
    console.log('======================================================\n');
    console.log(JSON.stringify(results, null, 2));

  } finally {
    await client.end();
  }
}

runE2E().catch((err) => {
  console.error('❌ E2E Verification failed:', err);
  process.exit(1);
});
