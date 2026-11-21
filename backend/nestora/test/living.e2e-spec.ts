import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Nestora Living (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let ownerToken: string;
  let ownerUser: any;

  let roommateToken: string;
  let roommateUser: any;

  let householdId: string;
  let expenseId: string;
  let debtId: string;
  let taskId: string;
  let shoppingListId: string;
  let shoppingItemId: string;
  let billId: string;
  let reminderId: string;
  let eventId: string;
  let budgetId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    // 1. Register Owner (Roommate 1)
    const res1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Living Roommate One',
        email: `living_rm1_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    ownerToken = res1.body.accessToken;
    ownerUser = res1.body.user;

    // 2. Register Roommate 2
    const res2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Living Roommate Two',
        email: `living_rm2_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    roommateToken = res2.body.accessToken;
    roommateUser = res2.body.user;

    // 3. Create Household Workspace
    const wsRes = await request(app.getHttpServer())
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'The Living Loft',
        description: 'Modern student flatshare',
        type: 'HOUSEHOLD',
        address: '55 Avenue Habib Thameur',
      })
      .expect(201);
    householdId = wsRes.body.workspace.id;

    // 4. Add Roommate 2 to household
    const roommateRole = await prisma.role.findFirst({
      where: { workspaceId: null, name: 'ROOMMATE' },
    });
    expect(roommateRole).toBeDefined();

    await prisma.membership.create({
      data: {
        userId: roommateUser.id,
        workspaceId: householdId,
        roleId: roommateRole!.id,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('1. Household Details & Access (L-US01, L-US02)', () => {
    it('GET /api/households/:id retrieves household overview', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/households/${householdId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.household.id).toBe(householdId);
      expect(res.body.household.name).toBe('The Living Loft');
      expect(res.body.household.memberCount).toBe(2);
    });

    it('PATCH /api/households/:id updates household information', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/households/${householdId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'The Living Loft - Renovated',
          description: 'Updated flat description',
        })
        .expect(200);

      expect(res.body.household.name).toBe('The Living Loft - Renovated');
    });

    it('GET /api/households/:id/members lists roommates', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/members`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .expect(200);

      expect(Array.isArray(res.body.members)).toBe(true);
      expect(res.body.members.length).toBe(2);
    });
  });

  describe('2. Shared Expenses & Multi-Split Engine (L-US03, L-US04)', () => {
    it('POST /api/households/:id/expenses creates expense with EQUAL split and generates debt', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/expenses`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Carrefour Weekly Groceries',
          description: 'Food and pantry essentials',
          amount: 100,
          category: 'GROCERIES',
          splitMethod: 'EQUAL',
          participants: [
            { userId: ownerUser.id },
            { userId: roommateUser.id },
          ],
        })
        .expect(201);

      expect(res.body.expense).toBeDefined();
      expect(res.body.expense.shares).toHaveLength(2);
      expect(res.body.expense.debts).toHaveLength(1);

      const debt = res.body.expense.debts[0];
      expect(debt.debtorId).toBe(roommateUser.id);
      expect(debt.creditorId).toBe(ownerUser.id);
      expect(debt.remainingAmount).toBe('50');

      expenseId = res.body.expense.id;
      debtId = debt.id;
    });

    it('GET /api/households/:id/expenses lists expenses', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/expenses`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .expect(200);

      expect(res.body.expenses.length).toBeGreaterThanOrEqual(1);
      expect(res.body.expenses[0].title).toBe('Carrefour Weekly Groceries');
    });
  });

  describe('3. Debts & Settlements (L-US05, L-US06)', () => {
    it('GET /api/households/:id/debts/summary returns net balance matrix', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/debts/summary`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .expect(200);

      expect(res.body.summary.totalIOwe).toBe(50);
      expect(res.body.summary.totalOwedToMe).toBe(0);
      expect(res.body.summary.netBalance).toBe(-50);
    });

    it('POST /api/households/:id/debts/:id/settlements records partial settlement', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/debts/${debtId}/settlements`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .send({
          amount: 20,
          method: 'CASH',
          note: 'Handed 20 TND cash in living room',
        })
        .expect(201);

      expect(res.body.debt.status).toBe('PARTIALLY_PAID');
      expect(res.body.debt.remainingAmount).toBe('30');
    });

    it('POST /api/households/:id/debts/:id/settlements rejects overpayment', async () => {
      await request(app.getHttpServer())
        .post(`/api/households/${householdId}/debts/${debtId}/settlements`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .send({
          amount: 40, // 40 > remaining 30
          method: 'CASH',
        })
        .expect(400);
    });

    it('POST /api/households/:id/debts/:id/settlements completes full settlement', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/debts/${debtId}/settlements`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .send({
          amount: 30,
          method: 'BANK_TRANSFER',
        })
        .expect(201);

      expect(res.body.debt.status).toBe('PAID');
      expect(res.body.debt.remainingAmount).toBe('0');
    });
  });

  describe('4. Tasks & Assignments (L-US07, L-US08)', () => {
    it('POST /api/households/:id/tasks creates task with multiple assignees and dispatches notifications', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Clean the kitchen and living room',
          description: 'Mop floor and wash dishes together',
          priority: 'HIGH',
          dueDate: '2026-11-10',
          assignedUserIds: [ownerUser.id, roommateUser.id],
        })
        .expect(201);

      expect(res.body.task.title).toBe('Clean the kitchen and living room');
      expect(res.body.task.assignees).toHaveLength(2);
      const assigneeIds = res.body.task.assignees.map((a: any) => a.id);
      expect(assigneeIds).toContain(ownerUser.id);
      expect(assigneeIds).toContain(roommateUser.id);
      expect(res.body.task.status).toBe('TODO');
      taskId = res.body.task.id;

      // Verify in-app notification was created for roommate
      const notif = await prisma.notification.findFirst({
        where: {
          userId: roommateUser.id,
          type: 'TASK_ASSIGNMENT',
        },
      });
      expect(notif).toBeDefined();
    });

    it('POST /api/households/:id/tasks supports empty assignments (unassigned chores)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Unassigned communal chore',
          assignedUserIds: [],
        })
        .expect(201);

      expect(res.body.task.assignees).toHaveLength(0);
    });

    it('POST /api/households/:id/tasks rejects assignment of users not in household or inactive', async () => {
      await request(app.getHttpServer())
        .post(`/api/households/${householdId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Invalid Assignment Task',
          assignedUserIds: ['00000000-0000-0000-0000-000000000000'],
        })
        .expect(400);
    });

    it('PATCH /api/households/:id/tasks/:id atomically updates task assignments', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/households/${householdId}/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          assignedUserIds: [roommateUser.id], // removed owner, kept roommate
        })
        .expect(200);

      expect(res.body.task.assignees).toHaveLength(1);
      expect(res.body.task.assignees[0].id).toBe(roommateUser.id);
    });

    it('GET /api/households/:id/tasks filters tasks by assignedUserId', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/tasks?assignedUserId=${roommateUser.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.tasks.length).toBeGreaterThanOrEqual(1);
      res.body.tasks.forEach((t: any) => {
        const ids = t.assignees.map((a: any) => a.id);
        expect(ids).toContain(roommateUser.id);
      });
    });

    it('PATCH /api/households/:id/tasks/:id/status updates task status to COMPLETED', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/households/${householdId}/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .send({
          status: 'COMPLETED',
        })
        .expect(200);

      expect(res.body.task.status).toBe('COMPLETED');
    });
  });

  describe('5. Shopping Lists (L-US09)', () => {
    it('creates shopping list and adds items', async () => {
      const listRes = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/shopping-lists`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Pantry Essentials',
        })
        .expect(201);

      shoppingListId = listRes.body.list.id;

      const itemRes = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/shopping-lists/${shoppingListId}/items`)
        .set('Authorization', `Bearer ${roommateToken}`)
        .send({
          name: 'Milk 1L',
          quantity: 2,
        })
        .expect(201);

      expect(itemRes.body.item.name).toBe('Milk 1L');
      expect(itemRes.body.item.isPurchased).toBe(false);
      shoppingItemId = itemRes.body.item.id;
    });

    it('marks shopping item as purchased', async () => {
      const res = await request(app.getHttpServer())
        .patch(
          `/api/households/${householdId}/shopping-lists/${shoppingListId}/items/${shoppingItemId}`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          isPurchased: true,
        })
        .expect(200);

      expect(res.body.item.isPurchased).toBe(true);
    });
  });

  describe('6. Bills & Reminders (L-US10, L-US11)', () => {
    it('creates recurring household bill', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/bills`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Topnet ADSL',
          amount: 55.0,
          dueDate: '2026-11-25',
          isRecurring: true,
        })
        .expect(201);

      expect(res.body.bill.name).toBe('Topnet ADSL');
      expect(res.body.bill.isRecurring).toBe(true);
      billId = res.body.bill.id;
    });

    it('creates reminder alert', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/reminders`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Pay Topnet invoice',
          message: 'Pay before the 25th of November',
          reminderDate: '2026-11-24T10:00:00Z',
        })
        .expect(201);

      expect(res.body.reminder.title).toBe('Pay Topnet invoice');
      reminderId = res.body.reminder.id;
    });
  });

  describe('7. Shared Calendar (L-US12)', () => {
    it('creates shared calendar event', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/calendar-events`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Roommates Movie Night',
          description: 'Popcorn and Netflix in the living room',
          startDate: '2026-11-20T20:00:00Z',
          endDate: '2026-11-20T23:00:00Z',
        })
        .expect(201);

      expect(res.body.event.title).toBe('Roommates Movie Night');
      eventId = res.body.event.id;
    });
  });

  describe('8. Budgets & Financial Analytics (L-US13, L-US14)', () => {
    it('creates budget and calculates spending adherence', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/households/${householdId}/budgets`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'November Living Budget',
          amount: 500,
          period: 'MONTHLY',
          startDate: '2026-11-01',
          endDate: '2026-11-30',
        })
        .expect(201);

      expect(res.body.budget.name).toBe('November Living Budget');
      budgetId = res.body.budget.id;

      // Check budget tracking calculation
      const budgetsRes = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/budgets`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(budgetsRes.body.budgets.length).toBeGreaterThanOrEqual(1);
      const b = budgetsRes.body.budgets[0];
      expect(b.actualSpent).toBeGreaterThanOrEqual(100); // from previous 100 TND grocery expense
      expect(b.remaining).toBeLessThanOrEqual(400);
    });

    it('GET /api/households/:id/reports/spending aggregates spending analytics', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/households/${householdId}/reports/spending`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.report.summary.totalExpensesCount).toBeGreaterThanOrEqual(1);
      expect(res.body.report.summary.totalSpending).toBeGreaterThanOrEqual(100);
      expect(res.body.report.categoryBreakdown.length).toBeGreaterThanOrEqual(1);
      expect(res.body.report.participantBreakdown.length).toBeGreaterThanOrEqual(2);
    });
  });
});

