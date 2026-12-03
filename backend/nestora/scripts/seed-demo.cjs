/**
 * Nestora Demo Data Seed
 *
 * Run from backend/nestora:
 *   node scripts/seed-demo.cjs
 *
 * Requires the same dependencies/configuration as seed-core.cjs:
 *   pg, bcrypt, dotenv
 *
 * Safe to re-run:
 * - Uses stable demo workspace/record IDs.
 * - Uses dedicated @nestora.demo accounts.
 * - Does not delete existing records or touch the platform admin.
 * - Re-seeding resets passwords only for the dedicated demo accounts below.
 */

const { Client } = require('pg');
const path = require('path');
const bcrypt = require('bcrypt');
const { randomUUID, createHash } = require('crypto');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const DEMO_PASSWORD = 'NestoraDemo2026!';
const PASSWORD_HASH_ROUNDS = 12;

const IDS = {
    livingWorkspace: '10000000-0000-4000-8000-000000000001',
    buildingWorkspace: '10000000-0000-4000-8000-000000000002',
    householdExpense1: '20000000-0000-4000-8000-000000000001',
    householdExpense2: '20000000-0000-4000-8000-000000000002',
    buildingExpense1: '30000000-0000-4000-8000-000000000001',
    buildingExpense2: '30000000-0000-4000-8000-000000000002',
    apartment1: '40000000-0000-4000-8000-000000000001',
    apartment2: '40000000-0000-4000-8000-000000000002',
    shoppingList: '50000000-0000-4000-8000-000000000001',
    task1: '60000000-0000-4000-8000-000000000001',
    task2: '60000000-0000-4000-8000-000000000002',
    task3: '60000000-0000-4000-8000-000000000003',
    bill1: '70000000-0000-4000-8000-000000000001',
    bill2: '70000000-0000-4000-8000-000000000002',
    budget1: '80000000-0000-4000-8000-000000000001',
    maintenance1: '90000000-0000-4000-8000-000000000001',
    maintenance2: '90000000-0000-4000-8000-000000000002',
    provider: 'a0000000-0000-4000-8000-000000000001',
    intervention: 'a1000000-0000-4000-8000-000000000001',
    meeting: 'b0000000-0000-4000-8000-000000000001',
    vote: 'b1000000-0000-4000-8000-000000000001',
    aiConversation: 'c0000000-0000-4000-8000-000000000001',
    aiAction: 'c1000000-0000-4000-8000-000000000001',
};

const dateOffset = (days) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
};
const dateTimeOffset = (days, hour = 12) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);
    date.setUTCHours(hour, 0, 0, 0);
    return date;
};

async function upsert(client, table, row, conflictColumns = ['id']) {
    const columns = Object.keys(row);
    const values = Object.values(row);
    const placeholders = columns.map((_, i) => `$${i + 1}`);
    const conflict = conflictColumns.map((column) => `"${column}"`).join(', ');
    const updates = columns
        .filter((column) => !conflictColumns.includes(column))
        .map((column) => `"${column}" = EXCLUDED."${column}"`);

    const sql = `
    INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')})
    VALUES (${placeholders.join(', ')})
    ON CONFLICT (${conflict})
    ${updates.length ? `DO UPDATE SET ${updates.join(', ')}` : 'DO NOTHING'}
  `;
    await client.query(sql, values);
}

async function insertIgnore(client, table, row, conflictColumns) {
    const columns = Object.keys(row);
    const values = Object.values(row);
    const placeholders = columns.map((_, i) => `$${i + 1}`);
    const conflict = conflictColumns.map((column) => `"${column}"`).join(', ');
    await client.query(
        `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')})
     VALUES (${placeholders.join(', ')})
     ON CONFLICT (${conflict}) DO NOTHING`,
        values,
    );
}

async function getOrCreateUser(client, user, passwordHash) {
    const existing = await client.query(
        'SELECT id FROM users WHERE email = $1 LIMIT 1',
        [user.email],
    );
    const id = existing.rows[0]?.id || user.id;

    await upsert(client, 'users', {
        id,
        fullName: user.fullName,
        email: user.email,
        passwordHash,
        phone: user.phone,
        isActive: true,
    });

    await upsert(
        client,
        'account_settings',
        {
            id: randomUUID(),
            userId: id,
            language: 'en',
            theme: 'system',
            emailNotifications: true,
            pushNotifications: true,
        },
        ['userId'],
    );

    return id;
}

async function main() {
    if (!process.env.DATABASE_URL) {
        throw new Error('DATABASE_URL is missing. Check backend/.env.');
    }

    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    console.log('Connected to PostgreSQL for Nestora demo seeding...');

    try {
        await client.query('BEGIN');

        const passwordHash = await bcrypt.hash(DEMO_PASSWORD, PASSWORD_HASH_ROUNDS);

        // Dedicated demo accounts. These are intentionally separate from the
        // existing platform administrator account.
        const users = {};
        const userDefinitions = [
            ['livingOwner', 'living.owner@nestora.demo', 'Lina Ben Salem', '+21620000001'],
            ['roommate1', 'roommate1@nestora.demo', 'Yassine Trabelsi', '+21620000002'],
            ['roommate2', 'roommate2@nestora.demo', 'Mariam Gharbi', '+21620000003'],
            ['roommate3', 'roommate3@nestora.demo', 'Omar Khelifi', '+21620000004'],
            ['buildingOwner', 'building.owner@nestora.demo', 'Amine Mansour', '+21620000005'],
            ['manager', 'manager@nestora.demo', 'Sarra Ben Amor', '+21620000006'],
            ['resident1', 'resident1@nestora.demo', 'Nour Haddad', '+21620000007'],
            ['resident2', 'resident2@nestora.demo', 'Karim Jaziri', '+21620000008'],
            ['providerUser', 'provider@nestora.demo', 'Fares Maintenance', '+21620000009'],
        ];

        for (const [key, email, fullName, phone] of userDefinitions) {
            users[key] = await getOrCreateUser(
                client,
                { id: randomUUID(), email, fullName, phone },
                passwordHash,
            );
        }

        // Two independent workspaces: one household and one residential building.
        await upsert(client, 'workspaces', {
            id: IDS.livingWorkspace,
            name: 'Demo Shared Home',
            description: 'Demo household for testing Nestora Living.',
            status: 'ACTIVE',
            isDiscoverable: true,
            allowJoinRequests: true,
            allowProviderAssignments: true,
        });
        await upsert(client, 'workspaces', {
            id: IDS.buildingWorkspace,
            name: 'Demo Residence',
            description: 'Demo residential building for testing Nestora Buildings.',
            status: 'ACTIVE',
            isDiscoverable: true,
            allowJoinRequests: true,
            allowProviderAssignments: true,
        });

        const roleRows = await client.query(
            `SELECT id, name FROM roles WHERE "workspaceId" IS NULL
       AND name IN ('OWNER', 'MANAGER', 'RESIDENT', 'ROOMMATE', 'PROVIDER')`,
        );
        const roles = Object.fromEntries(roleRows.rows.map((r) => [r.name, r.id]));
        for (const required of ['OWNER', 'MANAGER', 'RESIDENT', 'ROOMMATE', 'PROVIDER']) {
            if (!roles[required]) {
                throw new Error(`Global role ${required} was not found. Run seed-core.cjs first.`);
            }
        }

        const memberships = [
            [users.livingOwner, IDS.livingWorkspace, roles.OWNER],
            [users.roommate1, IDS.livingWorkspace, roles.ROOMMATE],
            [users.roommate2, IDS.livingWorkspace, roles.ROOMMATE],
            [users.roommate3, IDS.livingWorkspace, roles.ROOMMATE],
            [users.buildingOwner, IDS.buildingWorkspace, roles.OWNER],
            [users.manager, IDS.buildingWorkspace, roles.MANAGER],
            [users.resident1, IDS.buildingWorkspace, roles.RESIDENT],
            [users.resident2, IDS.buildingWorkspace, roles.RESIDENT],
            [users.providerUser, IDS.buildingWorkspace, roles.PROVIDER],
        ];

        for (const [userId, workspaceId, roleId] of memberships) {
            await upsert(
                client,
                'memberships',
                {
                    id: randomUUID(),
                    userId,
                    workspaceId,
                    roleId,
                    status: 'ACTIVE',
                    joinedAt: new Date(),
                },
                ['userId', 'workspaceId'],
            );
        }

        // Workspace-specific domain roots.
        await upsert(client, 'households', {
            workspaceId: IDS.livingWorkspace,
            name: 'The Green House',
            address: '12 Rue des Jasmins, Tunis',
            description: 'Four roommates sharing expenses and household tasks.',
        }, ['workspaceId']);

        await upsert(client, 'buildings', {
            workspaceId: IDS.buildingWorkspace,
            address: '24 Avenue de la République',
            city: 'Tunis',
            numberOfFloors: 4,
        }, ['workspaceId']);

        // LIVING: expenses, shares, debts and an internal settlement.
        await upsert(client, 'household_expenses', {
            id: IDS.householdExpense1,
            title: 'Weekly groceries',
            description: 'Shared groceries for the household.',
            amount: '240.00',
            category: 'Groceries',
            expenseDate: dateOffset(-3),
            householdId: IDS.livingWorkspace,
        });
        await upsert(client, 'household_expenses', {
            id: IDS.householdExpense2,
            title: 'Internet subscription',
            description: 'Monthly home internet bill.',
            amount: '120.00',
            category: 'Utilities',
            expenseDate: dateOffset(-8),
            householdId: IDS.livingWorkspace,
        });

        const shares = [
            [IDS.householdExpense1, users.livingOwner, '60.00', '25.00', true],
            [IDS.householdExpense1, users.roommate1, '60.00', '25.00', true],
            [IDS.householdExpense1, users.roommate2, '60.00', '25.00', false],
            [IDS.householdExpense1, users.roommate3, '60.00', '25.00', false],
            [IDS.householdExpense2, users.livingOwner, '30.00', '25.00', true],
            [IDS.householdExpense2, users.roommate1, '30.00', '25.00', false],
            [IDS.householdExpense2, users.roommate2, '30.00', '25.00', false],
            [IDS.householdExpense2, users.roommate3, '30.00', '25.00', false],
        ];
        for (const [expenseId, userId, shareAmount, sharePercentage, isPaid] of shares) {
            await upsert(client, 'expense_shares', {
                id: randomUUID(), expenseId, userId, shareAmount, sharePercentage, isPaid,
            }, ['expenseId', 'userId']);
        }

        const debtId1 = 'd0000000-0000-4000-8000-000000000001';
        const debtId2 = 'd0000000-0000-4000-8000-000000000002';
        await upsert(client, 'debts', {
            id: debtId1,
            amount: '60.00',
            remainingAmount: '60.00',
            status: 'UNPAID',
            expenseId: IDS.householdExpense1,
            debtorId: users.roommate2,
            creditorId: users.livingOwner,
        });
        await upsert(client, 'debts', {
            id: debtId2,
            amount: '30.00',
            remainingAmount: '15.00',
            status: 'PARTIALLY_PAID',
            expenseId: IDS.householdExpense2,
            debtorId: users.roommate1,
            creditorId: users.livingOwner,
        });
        await upsert(client, 'settlements', {
            id: 'd1000000-0000-4000-8000-000000000001',
            amount: '15.00',
            settlementDate: dateOffset(-1),
            method: 'CASH',
            note: 'Demo partial internal settlement.',
            debtId: debtId2,
            userId: users.roommate1,
        });

        // LIVING: tasks and assignees.
        const tasks = [
            [IDS.task1, 'Clean the kitchen', 'Clean counters and wash dishes.', 'MEDIUM', 'TODO', 2, users.livingOwner],
            [IDS.task2, 'Take out recycling', 'Sort and take recycling downstairs.', 'LOW', 'IN_PROGRESS', 1, users.roommate1],
            [IDS.task3, 'Buy household supplies', 'Restock cleaning products.', 'HIGH', 'COMPLETED', -1, users.roommate2],
        ];
        for (const [id, title, description, priority, status, due, creatorId] of tasks) {
            await upsert(client, 'tasks', {
                id, title, description, priority, status, dueDate: dateOffset(due),
                householdId: IDS.livingWorkspace, creatorId,
            });
        }
        const taskAssignments = [
            [IDS.task1, users.roommate2],
            [IDS.task2, users.roommate1],
            [IDS.task3, users.roommate3],
        ];
        for (const [taskId, userId] of taskAssignments) {
            // Prisma implicit many-to-many table: Task is A, User is B.
            await insertIgnore(client, '_TaskAssignees', { A: taskId, B: userId }, ['A', 'B']);
        }

        // LIVING: shopping list, bills, reminders, calendar and budget.
        await upsert(client, 'shopping_lists', {
            id: IDS.shoppingList,
            name: 'Weekly shopping',
            householdId: IDS.livingWorkspace,
        });
        const shoppingItems = [
            ['51000000-0000-4000-8000-000000000001', 'Milk', '2.00', false, users.roommate1],
            ['51000000-0000-4000-8000-000000000002', 'Rice', '1.00', true, users.roommate2],
            ['51000000-0000-4000-8000-000000000003', 'Dish soap', '2.00', false, users.roommate3],
            ['51000000-0000-4000-8000-000000000004', 'Tomatoes', '1.50', false, users.livingOwner],
        ];
        for (const [id, name, quantity, isPurchased, addedById] of shoppingItems) {
            await upsert(client, 'shopping_items', {
                id, name, quantity, isPurchased,
                shoppingListId: IDS.shoppingList, addedById,
            });
        }

        await upsert(client, 'household_bills', {
            id: IDS.bill1, name: 'Electricity', amount: '85.00',
            dueDate: dateOffset(5), isRecurring: true, status: 'PENDING',
            householdId: IDS.livingWorkspace,
        });
        await upsert(client, 'household_bills', {
            id: IDS.bill2, name: 'Water', amount: '32.00',
            dueDate: dateOffset(-2), isRecurring: true, status: 'PAID',
            householdId: IDS.livingWorkspace,
        });
        await upsert(client, 'reminders', {
            id: 'e0000000-0000-4000-8000-000000000001',
            title: 'Pay electricity bill',
            message: 'The electricity bill is due soon.',
            reminderDate: dateTimeOffset(3, 9),
            isCompleted: false,
            householdId: IDS.livingWorkspace,
            userId: users.livingOwner,
        });
        await upsert(client, 'reminders', {
            id: 'e0000000-0000-4000-8000-000000000002',
            title: 'Buy cleaning supplies',
            message: 'Add detergent and bin bags to the shopping list.',
            reminderDate: dateTimeOffset(1, 17),
            isCompleted: false,
            householdId: IDS.livingWorkspace,
            userId: users.roommate1,
        });
        await upsert(client, 'calendar_events', {
            id: 'e1000000-0000-4000-8000-000000000001',
            title: 'House meeting',
            description: 'Review expenses and chores for the week.',
            startDate: dateTimeOffset(2, 18),
            endDate: dateTimeOffset(2, 19),
            householdId: IDS.livingWorkspace,
            creatorId: users.livingOwner,
        });
        await upsert(client, 'budgets', {
            id: IDS.budget1,
            name: 'Monthly household budget',
            amount: '1200.00',
            period: 'MONTHLY',
            startDate: dateOffset(-10),
            endDate: dateOffset(20),
            householdId: IDS.livingWorkspace,
        });

        // BUILDINGS: apartments, owners and residents.
        await upsert(client, 'apartments', {
            id: IDS.apartment1, number: 'A1', floor: 1, area: '85.00',
            description: 'Two-bedroom apartment.',
            buildingId: IDS.buildingWorkspace,
        });
        await upsert(client, 'apartments', {
            id: IDS.apartment2, number: 'B2', floor: 2, area: '105.00',
            description: 'Three-bedroom apartment with balcony.',
            buildingId: IDS.buildingWorkspace,
        });

        const ownerships = [
            ['f0000000-0000-4000-8000-000000000001', IDS.apartment1, users.buildingOwner, '100.00'],
            ['f0000000-0000-4000-8000-000000000002', IDS.apartment2, users.resident2, '100.00'],
        ];
        for (const [id, apartmentId, userId, ownershipPercentage] of ownerships) {
            await upsert(client, 'apartment_ownerships', {
                id, apartmentId, userId, startDate: dateOffset(-300),
                endDate: null, ownershipPercentage,
            });
        }
        const residencies = [
            ['f1000000-0000-4000-8000-000000000001', IDS.apartment1, users.resident1, true],
            ['f1000000-0000-4000-8000-000000000002', IDS.apartment2, users.resident2, true],
        ];
        for (const [id, apartmentId, userId, isPrimary] of residencies) {
            await upsert(client, 'residencies', {
                id, apartmentId, userId, startDate: dateOffset(-180),
                endDate: null, isPrimary,
            });
        }

        // BUILDINGS: expenses, contributions and recorded payments.
        await upsert(client, 'building_expenses', {
            id: IDS.buildingExpense1,
            title: 'Elevator maintenance',
            description: 'Quarterly elevator inspection and servicing.',
            amount: '400.00',
            category: 'Maintenance',
            expenseDate: dateOffset(-5),
            status: 'PARTIALLY_PAID',
            buildingId: IDS.buildingWorkspace,
        });
        await upsert(client, 'building_expenses', {
            id: IDS.buildingExpense2,
            title: 'Staircase cleaning',
            description: 'Monthly common-area cleaning.',
            amount: '160.00',
            category: 'Cleaning',
            expenseDate: dateOffset(-2),
            status: 'PENDING',
            buildingId: IDS.buildingWorkspace,
        });

        const contributions = [
            ['f2000000-0000-4000-8000-000000000001', IDS.buildingExpense1, IDS.apartment1, '200.00', '100.00', '100.00', 'PARTIALLY_PAID'],
            ['f2000000-0000-4000-8000-000000000002', IDS.buildingExpense1, IDS.apartment2, '200.00', '0.00', '200.00', 'UNPAID'],
            ['f2000000-0000-4000-8000-000000000003', IDS.buildingExpense2, IDS.apartment1, '80.00', '80.00', '0.00', 'PAID'],
            ['f2000000-0000-4000-8000-000000000004', IDS.buildingExpense2, IDS.apartment2, '80.00', '0.00', '80.00', 'UNPAID'],
        ];
        for (const [id, expenseId, apartmentId, amount, paidAmount, remainingAmount, status] of contributions) {
            await upsert(client, 'contributions', {
                id, expenseId, apartmentId, amount, paidAmount, remainingAmount,
                status, dueDate: dateOffset(10),
            });
        }
        await upsert(client, 'building_payments', {
            id: 'f3000000-0000-4000-8000-000000000001',
            amount: '100.00',
            paymentDate: dateOffset(-1),
            method: 'CASH',
            proofUrl: null,
            contributionId: 'f2000000-0000-4000-8000-000000000001',
        });
        await upsert(client, 'building_payments', {
            id: 'f3000000-0000-4000-8000-000000000002',
            amount: '80.00',
            paymentDate: dateOffset(-1),
            method: 'BANK_TRANSFER_RECORDED',
            proofUrl: null,
            contributionId: 'f2000000-0000-4000-8000-000000000003',
        });

        // BUILDINGS: maintenance, provider interventions, announcements/documents.
        await upsert(client, 'service_providers', {
            id: IDS.provider,
            companyName: 'FixIt Services',
            contactName: 'Fares Maintenance',
            phone: '+21620000009',
            email: 'provider@nestora.demo',
        });
        await upsert(client, 'maintenance_requests', {
            id: IDS.maintenance1,
            title: 'Elevator making unusual noise',
            description: 'Residents reported a repeated noise between floors 1 and 2.',
            category: 'Elevator',
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            createdAt: dateTimeOffset(-2, 10),
            buildingId: IDS.buildingWorkspace,
            apartmentId: null,
            userId: users.resident1,
        });
        await upsert(client, 'maintenance_requests', {
            id: IDS.maintenance2,
            title: 'Water leak in apartment bathroom',
            description: 'A small leak needs inspection.',
            category: 'Plumbing',
            priority: 'MEDIUM',
            status: 'PENDING',
            createdAt: dateTimeOffset(-1, 14),
            buildingId: IDS.buildingWorkspace,
            apartmentId: IDS.apartment2,
            userId: users.resident2,
        });
        await upsert(client, 'interventions', {
            id: IDS.intervention,
            instructions: 'Inspect the elevator motor and submit a maintenance report.',
            plannedDate: dateOffset(1),
            status: 'ASSIGNED',
            progress: 25,
            completedAt: null,
            maintenanceRequestId: IDS.maintenance1,
            serviceProviderId: IDS.provider,
        });

        await upsert(client, 'announcements', {
            id: 'f4000000-0000-4000-8000-000000000001',
            title: 'Scheduled elevator maintenance',
            content: 'The elevator will be inspected tomorrow. Please expect a short interruption.',
            publishedAt: dateTimeOffset(-1, 9),
            buildingId: IDS.buildingWorkspace,
            creatorId: users.manager,
        });
        await upsert(client, 'building_documents', {
            id: 'f5000000-0000-4000-8000-000000000001',
            name: 'Building internal rules (demo)',
            fileUrl: 'https://example.com/nestora-demo/building-rules.pdf',
            category: 'Rules',
            uploadedAt: dateTimeOffset(-20, 12),
            buildingId: IDS.buildingWorkspace,
            uploaderId: users.manager,
        });

        // BUILDINGS: meeting and voting.
        await upsert(client, 'meetings', {
            id: IDS.meeting,
            title: 'November residents meeting',
            description: 'Discuss maintenance priorities and shared expenses.',
            meetingDate: dateTimeOffset(4, 17),
            status: 'SCHEDULED',
            buildingId: IDS.buildingWorkspace,
        });
        await upsert(client, 'votes', {
            id: IDS.vote,
            title: 'Approve elevator maintenance budget',
            description: 'Vote on the proposed maintenance budget.',
            startDate: dateTimeOffset(-1, 8),
            endDate: dateTimeOffset(5, 20),
            status: 'OPEN',
            meetingId: IDS.meeting,
        });
        await upsert(client, 'vote_responses', {
            id: 'f6000000-0000-4000-8000-000000000001',
            choice: 'APPROVE',
            votedAt: dateTimeOffset(-1, 10),
            voteId: IDS.vote,
            userId: users.resident1,
        });

        // Invitations, notifications and audit history.
        const demoInvitationToken = 'nestora-demo-invitation-living-2026';
        const demoInvitationTokenHash = createHash('sha256').update(demoInvitationToken).digest('hex');

        await upsert(client, 'invitations', {
            id: 'f7000000-0000-4000-8000-000000000001',
            email: 'new.member@nestora.demo',
            tokenHash: demoInvitationTokenHash,
            status: 'PENDING',
            expiresAt: dateTimeOffset(7, 23),
            createdAt: dateTimeOffset(-1, 11),
            updatedAt: dateTimeOffset(-1, 11),
            workspaceId: IDS.livingWorkspace,
            roleId: roles.ROOMMATE,
            invitedById: users.livingOwner,
            invitedUserId: null,
            acceptedAt: null,
        });
        const notifications = [
            ['f9000000-0000-4000-8000-000000000001', users.livingOwner, IDS.livingWorkspace, 'New shared expense', 'Weekly groceries was added.', 'EXPENSE'],
            ['f9000000-0000-4000-8000-000000000002', users.roommate2, IDS.livingWorkspace, 'Payment reminder', 'Your grocery share is still unpaid.', 'REMINDER'],
            ['f9000000-0000-4000-8000-000000000003', users.manager, IDS.buildingWorkspace, 'New maintenance request', 'A water leak was reported.', 'MAINTENANCE'],
            ['f9000000-0000-4000-8000-000000000004', users.resident1, IDS.buildingWorkspace, 'Vote is open', 'Vote on the elevator maintenance budget.', 'VOTE'],
        ];
        for (const [id, userId, workspaceId, title, message, type] of notifications) {
            await upsert(client, 'notifications', {
                id, userId, workspaceId, title, message, type,
                isRead: false, createdAt: new Date(),
            });
        }
        await upsert(client, 'audit_logs', {
            id: 'f8000000-0000-4000-8000-000000000001',
            action: 'DEMO_DATA_SEEDED',
            entityType: 'Workspace',
            entityId: IDS.livingWorkspace,
            createdAt: new Date(),
            userId: users.livingOwner,
            workspaceId: IDS.livingWorkspace,
        });

        // AI: one conversation and a pending proposal. No action is executed.
        await upsert(client, 'ai_conversations', {
            id: IDS.aiConversation,
            createdAt: dateTimeOffset(-1, 16),
            householdId: IDS.livingWorkspace,
            userId: users.livingOwner,
        });
        await upsert(client, 'ai_messages', {
            id: 'c2000000-0000-4000-8000-000000000001',
            content: 'Add a reminder to pay the electricity bill next week.',
            sender: 'USER',
            createdAt: dateTimeOffset(-1, 16),
            conversationId: IDS.aiConversation,
        });
        await upsert(client, 'ai_messages', {
            id: 'c2000000-0000-4000-8000-000000000002',
            content: 'I can create a reminder for the electricity bill. Please review and approve the proposed action.',
            sender: 'ASSISTANT',
            createdAt: dateTimeOffset(-1, 16, 30),
            conversationId: IDS.aiConversation,
        });
        await upsert(client, 'ai_actions', {
            id: IDS.aiAction,
            actionType: 'CREATE_REMINDER',
            payload: {
                title: 'Pay electricity bill',
                message: 'The electricity bill is due soon.',
                reminderDate: dateTimeOffset(6, 9).toISOString(),
            },
            status: 'PROPOSED',
            createdAt: dateTimeOffset(-1, 16, 30),
            approvedAt: null,
            conversationId: IDS.aiConversation,
            approverId: null,
        });

        // =====================================================================
        // STAGE 7: DEMO RECORDS FOR ALL SHARED LIVING & COMMUNITY FEATURES
        // =====================================================================

        // 1. House Rules & Acknowledgments
        const rule1Id = '70000000-0000-4000-9000-000000000001';
        const rule2Id = '70000000-0000-4000-9000-000000000002';
        const rule3Id = '70000000-0000-4000-9000-000000000003';

        await upsert(client, 'household_rules', {
            id: rule1Id,
            householdId: IDS.livingWorkspace,
            authorId: users.livingOwner,
            title: 'Quiet Hours (22:00 – 08:00)',
            description: 'Keep music and TV at low volume. Use headphones in bedrooms during quiet hours.',
            category: 'Noise & Quiet Hours',
            isActive: true,
            createdAt: dateTimeOffset(-15, 10),
            updatedAt: dateTimeOffset(-15, 10),
        });

        await upsert(client, 'household_rules', {
            id: rule2Id,
            householdId: IDS.livingWorkspace,
            authorId: users.roommate1,
            title: 'Clean Kitchen After Cooking',
            description: 'Wipe countertops, wash or load all dishes into the dishwasher immediately after meals.',
            category: 'Cleaning & Common Areas',
            isActive: true,
            createdAt: dateTimeOffset(-14, 11),
            updatedAt: dateTimeOffset(-14, 11),
        });

        await upsert(client, 'household_rules', {
            id: rule3Id,
            householdId: IDS.livingWorkspace,
            authorId: users.roommate2,
            title: 'Overnight Guests Policy',
            description: 'Notify roommates in the chat if a guest is staying more than two consecutive nights.',
            category: 'Guests & Visitors',
            isActive: true,
            createdAt: dateTimeOffset(-12, 14),
            updatedAt: dateTimeOffset(-12, 14),
        });

        // Rule acknowledgments
        await insertIgnore(client, 'rule_acknowledgments', {
            id: '71000000-0000-4000-9000-000000000001',
            ruleId: rule1Id,
            userId: users.livingOwner,
            acknowledgedAt: dateTimeOffset(-14, 12),
        }, ['ruleId', 'userId']);

        await insertIgnore(client, 'rule_acknowledgments', {
            id: '71000000-0000-4000-9000-000000000002',
            ruleId: rule1Id,
            userId: users.roommate1,
            acknowledgedAt: dateTimeOffset(-14, 15),
        }, ['ruleId', 'userId']);

        await insertIgnore(client, 'rule_acknowledgments', {
            id: '71000000-0000-4000-9000-000000000003',
            ruleId: rule2Id,
            userId: users.roommate2,
            acknowledgedAt: dateTimeOffset(-13, 9),
        }, ['ruleId', 'userId']);

        // 2. Onboarding Checklist
        const onb1Id = '72000000-0000-4000-9000-000000000001';
        const onb2Id = '72000000-0000-4000-9000-000000000002';
        const onb3Id = '72000000-0000-4000-9000-000000000003';

        await upsert(client, 'onboarding_items', {
            id: onb1Id,
            householdId: IDS.livingWorkspace,
            roommateName: 'Omar Khelifi',
            email: 'roommate3@nestora.demo',
            roomOrUnit: 'Bedroom C',
            checklistStatus: 'COMPLETED',
            notes: 'Hand over front-door key and set up WiFi password.',
            assignedToId: users.livingOwner,
            completedAt: dateTimeOffset(-5, 11),
            completedById: users.livingOwner,
            createdAt: dateTimeOffset(-10, 9),
            updatedAt: dateTimeOffset(-5, 11),
        });

        await upsert(client, 'onboarding_items', {
            id: onb2Id,
            householdId: IDS.livingWorkspace,
            roommateName: 'Omar Khelifi',
            email: 'roommate3@nestora.demo',
            roomOrUnit: 'Bedroom C',
            checklistStatus: 'PENDING',
            notes: 'Show trash sorting, recycling bins, and shared pantry shelf.',
            assignedToId: users.roommate1,
            completedAt: null,
            completedById: null,
            createdAt: dateTimeOffset(-10, 9),
            updatedAt: dateTimeOffset(-10, 9),
        });

        await upsert(client, 'onboarding_items', {
            id: onb3Id,
            householdId: IDS.livingWorkspace,
            roommateName: 'New Roommate (Fall)',
            email: 'fall.roommate@nestora.demo',
            roomOrUnit: 'Bedroom D',
            checklistStatus: 'PENDING',
            notes: 'Coordinate moving day and provide lease agreement copy.',
            assignedToId: users.livingOwner,
            completedAt: null,
            completedById: null,
            createdAt: dateTimeOffset(-2, 10),
            updatedAt: dateTimeOffset(-2, 10),
        });

        // 3. Guest Registry
        const guest1Id = '73000000-0000-4000-9000-000000000001';
        const guest2Id = '73000000-0000-4000-9000-000000000002';

        await upsert(client, 'guest_entries', {
            id: guest1Id,
            householdId: IDS.livingWorkspace,
            hostId: users.roommate2,
            guestName: 'Selim Gharbi',
            arrivalDate: dateTimeOffset(1, 14),
            departureDate: dateTimeOffset(3, 11),
            status: 'EXPECTED',
            notes: 'Family visit from Sousse. Will sleep in Mariam room.',
            createdAt: dateTimeOffset(-1, 15),
            updatedAt: dateTimeOffset(-1, 15),
        });

        await upsert(client, 'guest_entries', {
            id: guest2Id,
            householdId: IDS.livingWorkspace,
            hostId: users.roommate1,
            guestName: 'Karim B.',
            arrivalDate: dateTimeOffset(-3, 18),
            departureDate: dateTimeOffset(-1, 10),
            status: 'CHECKED_OUT',
            notes: 'Study session for university exams.',
            createdAt: dateTimeOffset(-4, 12),
            updatedAt: dateTimeOffset(-1, 10),
        });

        // 4. Shared Facilities & Amenities
        const fac1Id = '74000000-0000-4000-9000-000000000001';
        const fac2Id = '74000000-0000-4000-9000-000000000002';

        await upsert(client, 'facilities', {
            id: fac1Id,
            householdId: IDS.livingWorkspace,
            name: 'Shared Gourmet Kitchen',
            location: 'Ground Floor, Center',
            hours: '06:30 – 23:30',
            equipment: 'Bosch Induction Cooktop, Convection Oven, Dishwasher, Dual Sink',
            guidelines: 'Clean immediately after use. Empty the sink strainer.',
            status: 'AVAILABLE',
            isActive: true,
            createdAt: dateTimeOffset(-30, 8),
            updatedAt: dateTimeOffset(-30, 8),
        });

        await upsert(client, 'facilities', {
            id: fac2Id,
            householdId: IDS.livingWorkspace,
            name: 'Laundry & Ironing Station',
            location: 'Basement / Utility Room',
            hours: '08:00 – 22:00',
            equipment: 'Samsung 9kg Washer, Condenser Dryer, Steam Iron & Board',
            guidelines: 'Clean lint trap after each drying cycle. Do not leave clothes overnight.',
            status: 'AVAILABLE',
            isActive: true,
            createdAt: dateTimeOffset(-30, 8),
            updatedAt: dateTimeOffset(-30, 8),
        });

        // Equipment inspection
        await upsert(client, 'equipment_inspections', {
            id: '75000000-0000-4000-9000-000000000001',
            facilityId: fac1Id,
            inspectorId: users.livingOwner,
            status: 'PASSED',
            notes: 'Descaled the kettle, cleaned the oven glass and dishwasher filter.',
            inspectionDate: dateTimeOffset(-3, 11),
            createdAt: dateTimeOffset(-3, 11),
        });

        // Facility reservation
        await upsert(client, 'facility_reservations', {
            id: '76000000-0000-4000-9000-000000000001',
            facilityId: fac1Id,
            reserverId: users.roommate1,
            title: 'Sunday Meal Prep',
            startTime: dateTimeOffset(2, 14),
            endTime: dateTimeOffset(2, 17),
            notes: 'Preparing weekly lunches for university.',
            status: 'CONFIRMED',
            createdAt: dateTimeOffset(-1, 10),
            updatedAt: dateTimeOffset(-1, 10),
        });

        // 5. Household Maintenance
        const mtn1Id = '77000000-0000-4000-9000-000000000001';
        const mtn2Id = '77000000-0000-4000-9000-000000000002';

        await upsert(client, 'household_maintenance', {
            id: mtn1Id,
            householdId: IDS.livingWorkspace,
            requestedById: users.roommate2,
            title: 'Bathroom exhaust fan rattling',
            category: 'Ventilation',
            urgency: 'Medium',
            room: 'Upper Bathroom',
            description: 'The extractor fan makes a loud vibrating noise when switched on.',
            status: 'SUBMITTED',
            createdAt: dateTimeOffset(-2, 14),
            updatedAt: dateTimeOffset(-2, 14),
        });

        await upsert(client, 'household_maintenance', {
            id: mtn2Id,
            householdId: IDS.livingWorkspace,
            requestedById: users.livingOwner,
            title: 'Replace burnt hall ceiling bulb',
            category: 'Electrical',
            urgency: 'Low',
            room: 'Main Hallway',
            description: 'Installed replacement warm LED bulb from utility closet.',
            status: 'RESOLVED',
            resolvedAt: dateTimeOffset(-1, 16),
            createdAt: dateTimeOffset(-4, 9),
            updatedAt: dateTimeOffset(-1, 16),
        });

        // 6. Discussions & Comments
        const disc1Id = '78000000-0000-4000-9000-000000000001';
        const disc2Id = '78000000-0000-4000-9000-000000000002';

        await upsert(client, 'discussions', {
            id: disc1Id,
            householdId: IDS.livingWorkspace,
            authorId: users.livingOwner,
            title: 'Spring Deep Cleaning Weekend Schedule',
            content: 'Hey everyone, let us coordinate our spring deep clean next weekend. Please reply with what area you want to tackle (kitchen, living room, patio).',
            category: 'MAINTENANCE',
            isPinned: true,
            createdAt: dateTimeOffset(-3, 10),
            updatedAt: dateTimeOffset(-3, 10),
        });

        await upsert(client, 'discussion_comments', {
            id: '78100000-0000-4000-9000-000000000001',
            discussionId: disc1Id,
            authorId: users.roommate1,
            content: 'I will take the kitchen! I can deep clean the oven and the fridge.',
            createdAt: dateTimeOffset(-2, 11),
        });

        await upsert(client, 'discussion_comments', {
            id: '78100000-0000-4000-9000-000000000002',
            discussionId: disc1Id,
            authorId: users.roommate2,
            content: 'I can do the living room and wipe down the baseboards and windows.',
            createdAt: dateTimeOffset(-2, 14),
        });

        await upsert(client, 'discussions', {
            id: disc2Id,
            householdId: IDS.livingWorkspace,
            authorId: users.roommate3,
            title: 'Internet Speed Upgrade options',
            content: 'Telecom is offering fiber 100Mbps for 15 TND extra per month. That is under 4 TND each. Thoughts?',
            category: 'GENERAL',
            isPinned: false,
            createdAt: dateTimeOffset(-1, 16),
            updatedAt: dateTimeOffset(-1, 16),
        });

        // 7. Roommate Chat Conversation & Messages
        const conv1Id = '79000000-0000-4000-9000-000000000001';

        await upsert(client, 'conversations', {
            id: conv1Id,
            householdId: IDS.livingWorkspace,
            title: 'The Green House - Main Chat',
            type: 'GROUP',
            createdAt: dateTimeOffset(-20, 10),
            updatedAt: dateTimeOffset(0, -1),
        });

        for (const u of [users.livingOwner, users.roommate1, users.roommate2, users.roommate3]) {
            await insertIgnore(client, 'conversation_participants', {
                id: randomUUID(),
                conversationId: conv1Id,
                userId: u,
                lastReadAt: new Date(),
            }, ['conversationId', 'userId']);
        }

        const chatMsgs = [
            ['79100000-0000-4000-9000-000000000001', conv1Id, users.livingOwner, 'Hey roommates, electricity bill is posted for this month.', dateTimeOffset(-2, 18)],
            ['79100000-0000-4000-9000-000000000002', conv1Id, users.roommate1, 'Thanks Lina! Just transferred my share.', dateTimeOffset(-2, 18, 15)],
            ['79100000-0000-4000-9000-000000000003', conv1Id, users.roommate2, 'Received, will settle tomorrow morning.', dateTimeOffset(-2, 19)],
            ['79100000-0000-4000-9000-000000000004', conv1Id, users.roommate3, 'Also added milk and dish soap to the shared shopping list!', dateTimeOffset(-1, 10)],
        ];

        for (const [mId, cId, sId, text, time] of chatMsgs) {
            await upsert(client, 'chat_messages', {
                id: mId,
                conversationId: cId,
                senderId: sId,
                content: text,
                createdAt: time,
            });
        }

        await client.query('COMMIT');

        console.log('\nDemo data seeded successfully.');
        console.log('\nDemo login accounts (password for all: ' + DEMO_PASSWORD + '):');
        for (const [, email, fullName] of userDefinitions) {
            console.log(`- ${email}  |  ${fullName}`);
        }
        console.log('\nWorkspaces:');
        console.log('- Demo Shared Home (Living)');
        console.log('- Demo Residence (Buildings)');
        console.log('\nThe existing Platform Admin account was not modified.');
        console.log('Note: the demo document URL is a placeholder; no real file was uploaded.');
        console.log('Note: demo payment records are accounting records only; no money was transferred.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        await client.end();
    }
}

main().catch((error) => {
    console.error('\nDemo seed failed:', error.message);
    process.exitCode = 1;
});
