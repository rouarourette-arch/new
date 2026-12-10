import { describe, expect, it, vi } from 'vitest';
import { ContributionActionType, TaskStatus } from '../../../../generated/prisma/client.js';
import {
  CONTRIBUTION_POINT_VALUES,
  calculateProportionalContributionPoints,
} from './contribution-points.config.js';
import { ContributionPointsService } from './contribution-points.service.js';
import { TasksService } from '../tasks/tasks.service.js';
import { ChoreOccurrencesService } from '../chore-templates/chore-occurrences.service.js';
import { ShoppingService } from '../shopping/shopping.service.js';
import { BillsService } from '../bills/bills.service.js';
import { DebtsService } from '../debts/debts.service.js';
import { FacilitiesService } from '../facilities/facilities.service.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { RulesService } from '../rules/rules.service.js';
import { HouseholdMaintenanceService } from '../maintenance/household-maintenance.service.js';
import { MembershipsService } from '../../memberships/memberships.service.js';

function createInMemoryPointsPrisma(rolesByUser: Record<string, { role: string; status?: string; isActive?: boolean }>) {
  const records: Array<{
    id: string;
    householdId: string;
    userId: string;
    actionType: ContributionActionType;
    points: number;
    entityType: string;
    entityId: string;
    idempotencyKey: string;
    metadata?: unknown;
    createdAt: Date;
  }> = [];

  const prisma = {
    membership: {
      findUnique: vi.fn(async ({ where }: any) => {
        const userId = where.userId_workspaceId?.userId;
        const entry = rolesByUser[userId];
        if (!entry) return null;
        return {
          userId,
          workspaceId: where.userId_workspaceId.workspaceId,
          status: entry.status ?? 'ACTIVE',
          role: { name: entry.role },
          user: { isActive: entry.isActive ?? true, fullName: `User ${userId}` },
        };
      }),
    },
    householdContributionPoint: {
      findUnique: vi.fn(async ({ where }: any) => {
        const { householdId, idempotencyKey } = where.householdId_idempotencyKey;
        return records.find((r) => r.householdId === householdId && r.idempotencyKey === idempotencyKey) ?? null;
      }),
      create: vi.fn(async ({ data }: any) => {
        if (records.some((r) => r.householdId === data.householdId && r.idempotencyKey === data.idempotencyKey)) {
          const err: any = new Error('Unique constraint failed');
          err.code = 'P2002';
          throw err;
        }
        const row = {
          id: `pt-${records.length + 1}`,
          createdAt: new Date(),
          ...data,
        };
        records.push(row);
        return row;
      }),
      aggregate: vi.fn(async ({ where }: any) => {
        const sum = records
          .filter(
            (r) =>
              r.householdId === where.householdId &&
              r.actionType === where.actionType &&
              r.entityType === where.entityType &&
              r.entityId === where.entityId,
          )
          .reduce((acc, r) => acc + r.points, 0);
        return { _sum: { points: sum } };
      }),
      groupBy: vi.fn(async ({ where }: any) => {
        const map = new Map<string, number>();
        for (const r of records.filter((item) => item.householdId === where.householdId)) {
          map.set(r.userId, (map.get(r.userId) ?? 0) + r.points);
        }
        return Array.from(map.entries()).map(([userId, points]) => ({
          userId,
          _sum: { points },
        }));
      }),
      findMany: vi.fn(async ({ where }: any) =>
        records
          .filter((r) => r.householdId === where.householdId && (!where.userId || r.userId === where.userId))
          .slice()
          .reverse(),
      ),
    },
    records,
  };

  return prisma;
}

describe('Household Contribution Points System', () => {
  const householdId = '10000000-0000-4000-8000-000000000001';
  const ownerId = 'owner-1';
  const roommateId = 'roommate-1';
  const providerId = 'provider-1';

  it('awards points to OWNER and ROOMMATE, and never to PROVIDER or inactive members', async () => {
    const prisma = createInMemoryPointsPrisma({
      [ownerId]: { role: 'OWNER' },
      [roommateId]: { role: 'ROOMMATE' },
      [providerId]: { role: 'PROVIDER' },
      'suspended-1': { role: 'ROOMMATE', status: 'SUSPENDED' },
    });
    const service = new ContributionPointsService(prisma as any);

    const ownerAward = await service.awardContribution({
      householdId,
      userId: ownerId,
      actionType: ContributionActionType.TASK_COMPLETED,
      entityType: 'TASK',
      entityId: 'task-1',
      idempotencyKey: 'TASK_COMPLETED:task-1',
    });
    expect(ownerAward).toEqual({ awarded: true, points: CONTRIBUTION_POINT_VALUES.TASK_COMPLETED });

    const roommateAward = await service.awardContribution({
      householdId,
      userId: roommateId,
      actionType: ContributionActionType.CHORE_COMPLETED,
      entityType: 'CHORE_OCCURRENCE',
      entityId: 'occ-1',
      idempotencyKey: 'CHORE_COMPLETED:occ-1',
    });
    expect(roommateAward).toEqual({ awarded: true, points: CONTRIBUTION_POINT_VALUES.CHORE_COMPLETED });

    const providerAward = await service.awardContribution({
      householdId,
      userId: providerId,
      actionType: ContributionActionType.TASK_COMPLETED,
      entityType: 'TASK',
      entityId: 'task-2',
      idempotencyKey: 'TASK_COMPLETED:task-2',
    });
    expect(providerAward).toEqual({ awarded: false, points: 0, reason: 'INELIGIBLE_MEMBER' });

    const suspendedAward = await service.awardContribution({
      householdId,
      userId: 'suspended-1',
      actionType: ContributionActionType.TASK_COMPLETED,
      entityType: 'TASK',
      entityId: 'task-3',
      idempotencyKey: 'TASK_COMPLETED:task-3',
    });
    expect(suspendedAward).toEqual({ awarded: false, points: 0, reason: 'INELIGIBLE_MEMBER' });

    const totals = await service.getMemberTotals(householdId);
    expect(totals).toEqual({
      [ownerId]: 10,
      [roommateId]: 15,
    });
  });

  it('prevents duplicate points for repeated or retried contributions', async () => {
    const prisma = createInMemoryPointsPrisma({
      [roommateId]: { role: 'ROOMMATE' },
    });
    const service = new ContributionPointsService(prisma as any);

    const first = await service.awardContribution({
      householdId,
      userId: roommateId,
      actionType: ContributionActionType.SHOPPING_ITEM_PURCHASED,
      entityType: 'SHOPPING_ITEM',
      entityId: 'item-1',
      idempotencyKey: 'SHOPPING_ITEM_PURCHASED:item-1',
    });
    const second = await service.awardContribution({
      householdId,
      userId: roommateId,
      actionType: ContributionActionType.SHOPPING_ITEM_PURCHASED,
      entityType: 'SHOPPING_ITEM',
      entityId: 'item-1',
      idempotencyKey: 'SHOPPING_ITEM_PURCHASED:item-1',
    });

    expect(first).toEqual({ awarded: true, points: 8 });
    expect(second).toEqual({ awarded: false, points: 0, duplicate: true, reason: 'DUPLICATE' });
    expect(prisma.records).toHaveLength(1);
  });

  it('awards proportional points for partial payments without rewarding unpaid balance or exceeding cap', async () => {
    expect(calculateProportionalContributionPoints(20, 40, 100, 0)).toBe(8);
    expect(calculateProportionalContributionPoints(20, 60, 100, 8)).toBe(12);
    expect(calculateProportionalContributionPoints(20, 10, 100, 20)).toBe(0);

    const prisma = createInMemoryPointsPrisma({
      [roommateId]: { role: 'ROOMMATE' },
    });
    const service = new ContributionPointsService(prisma as any);

    const p1 = await service.awardProportionalPayment({
      householdId,
      userId: roommateId,
      actionType: 'DEBT_SETTLEMENT_PAID',
      entityType: 'DEBT',
      parentEntityId: 'debt-1',
      paymentEntityId: 'settlement-1',
      paidAmount: 25,
      totalAmount: 100,
      idempotencyKey: 'DEBT_SETTLEMENT:settlement-1',
    });
    expect(p1).toEqual({ awarded: true, points: 5 });

    // Retry of same settlement must not award again
    const p1Dup = await service.awardProportionalPayment({
      householdId,
      userId: roommateId,
      actionType: 'DEBT_SETTLEMENT_PAID',
      entityType: 'DEBT',
      parentEntityId: 'debt-1',
      paymentEntityId: 'settlement-1',
      paidAmount: 25,
      totalAmount: 100,
      idempotencyKey: 'DEBT_SETTLEMENT:settlement-1',
    });
    expect(p1Dup).toEqual({ awarded: false, points: 0, duplicate: true, reason: 'DUPLICATE' });

    // Remaining 75% paid -> awards remaining 15 points (total 20)
    const p2 = await service.awardProportionalPayment({
      householdId,
      userId: roommateId,
      actionType: 'DEBT_SETTLEMENT_PAID',
      entityType: 'DEBT',
      parentEntityId: 'debt-1',
      paymentEntityId: 'settlement-2',
      paidAmount: 75,
      totalAmount: 100,
      idempotencyKey: 'DEBT_SETTLEMENT:settlement-2',
    });
    expect(p2).toEqual({ awarded: true, points: 15 });

    const totals = await service.getMemberTotals(householdId);
    expect(totals[roommateId]).toBe(20);
  });

  it('awards points to actor (not creator) across Tasks, Chores, Shopping, Bills, Debts, Facilities, Onboarding, Rules, Maintenance', async () => {
    const pointsService = {
      awardContribution: vi.fn().mockResolvedValue({ awarded: true, points: 10 }),
      awardProportionalPayment: vi.fn().mockResolvedValue({ awarded: true, points: 10 }),
    } as unknown as ContributionPointsService;

    // 1. Task creation does NOT award points; completing task via updateStatus awards to actor
    const taskTx = {
      task: {
        create: vi.fn().mockResolvedValue({ id: 'task-1', title: 'Trash' }),
        update: vi.fn().mockResolvedValue({ id: 'task-1', status: TaskStatus.COMPLETED }),
      },
      notification: { create: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const taskPrisma: any = {
      household: { findUnique: vi.fn().mockResolvedValue({ workspaceId: householdId }) },
      task: {
        findFirst: vi.fn().mockResolvedValue({ id: 'task-1', householdId, status: TaskStatus.TODO, creatorId: ownerId, assignees: [] }),
        update: taskTx.task.update,
      },
      auditLog: taskTx.auditLog,
      $transaction: vi.fn(async (cb: any) => cb(taskTx)),
    };
    const tasksService = new TasksService(taskPrisma, pointsService);
    await tasksService.create(householdId, ownerId, { title: 'Trash' } as any, []);
    expect(pointsService.awardContribution).not.toHaveBeenCalled();
    await tasksService.updateStatus(householdId, 'task-1', roommateId, TaskStatus.COMPLETED);
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({
        householdId,
        userId: roommateId,
        actionType: ContributionActionType.TASK_COMPLETED,
        entityId: 'task-1',
      }),
    );

    // 2. Recurring chore completion awards to actor
    const choreTx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'occ-1' }]),
      choreOccurrence: {
        findFirst: vi.fn().mockResolvedValue({ id: 'occ-1', status: TaskStatus.TODO, assignedUserId: roommateId, assignedUserNameSnapshot: 'Roommate' }),
        update: vi.fn().mockResolvedValue({ id: 'occ-1', status: TaskStatus.COMPLETED, events: [] }),
      },
      choreOccurrenceEvent: { create: vi.fn().mockResolvedValue({ id: 'ev-1' }) },
      auditLog: { create: vi.fn() },
    };
    const chorePrisma: any = {
      membership: {
        findUnique: vi.fn().mockResolvedValue({
          status: 'ACTIVE',
          user: { id: roommateId, fullName: 'Roommate', isActive: true },
          workspace: { status: 'ACTIVE', household: { workspaceId: householdId }, building: null },
          role: { name: 'ROOMMATE', permissions: [{ code: 'tasks:update_status' }] },
        }),
      },
      $transaction: vi.fn(async (cb: any) => cb(choreTx)),
    };
    const choreService = new ChoreOccurrencesService(chorePrisma, pointsService);
    await choreService.complete(householdId, 'occ-1', roommateId);
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({
        householdId,
        userId: roommateId,
        actionType: ContributionActionType.CHORE_COMPLETED,
        entityId: 'occ-1',
      }),
      choreTx,
    );

    // 3. Shopping item purchase awards only when transitioning isPurchased: false -> true
    const shoppingPrisma: any = {
      membership: {
        findUnique: vi.fn().mockResolvedValue({
          status: 'ACTIVE',
          role: { name: 'ROOMMATE', permissions: [] },
        }),
      },
      shoppingItem: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'item-1',
          name: 'Milk',
          isPurchased: false,
          addedById: roommateId,
          shoppingList: { listType: 'RESTOCK', householdId },
        }),
        update: vi.fn().mockResolvedValue({ id: 'item-1', isPurchased: true }),
      },
      user: { findUnique: vi.fn().mockResolvedValue({ fullName: 'Roommate' }) },
      shoppingItemHistory: { create: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const shoppingService = new ShoppingService(shoppingPrisma, pointsService);
    await shoppingService.updateItem(householdId, 'list-1', 'item-1', roommateId, { isPurchased: true });
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({
        householdId,
        userId: roommateId,
        actionType: ContributionActionType.SHOPPING_ITEM_PURCHASED,
        entityId: 'item-1',
      }),
    );

    // 4. Bill payment awards proportional points to payer
    const billTx = {
      householdBill: {
        findFirst: vi.fn().mockResolvedValue({ id: 'bill-1', name: 'Electricity', amount: 100, dueDate: new Date('2026-12-10'), status: 'UNPAID' }),
        update: vi.fn().mockResolvedValue({ id: 'bill-1', name: 'Electricity', amount: 100, dueDate: new Date('2026-12-10'), status: 'PENDING', payments: [], assignedMember: null }),
      },
      user: { findUnique: vi.fn().mockResolvedValue({ fullName: 'Roommate' }) },
      billPayment: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 } }),
        create: vi.fn().mockResolvedValue({ id: 'bp-1' }),
      },
      reminder: { updateMany: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const billPrisma: any = { $transaction: vi.fn(async (cb: any) => cb(billTx)) };
    const billsService = new BillsService(billPrisma, pointsService);
    await billsService.recordPayment(householdId, 'bill-1', roommateId, { amount: 40 });
    expect(pointsService.awardProportionalPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        householdId,
        userId: roommateId,
        actionType: 'BILL_PAYMENT_RECORDED',
        parentEntityId: 'bill-1',
        paidAmount: 40,
        totalAmount: 100,
      }),
      billTx,
    );

    // 5. Debt payment claims remain pending; proportional points are awarded only after creditor confirmation.
    const debtTx = {
      debt: {
        findFirst: vi.fn().mockResolvedValue({ id: 'debt-1', debtorId: roommateId, creditorId: 'owner-1', debtor: { fullName: 'Roommate' }, expense: null, status: 'PENDING', amount: 100, remainingAmount: 100, source: 'MANUAL' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      membership: {
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'ROOMMATE' } }),
      },
      settlement: {
        create: vi.fn().mockResolvedValue({ id: 'set-1' }),
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: null } }),
      },
      notification: { create: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const debtPrisma: any = { $transaction: vi.fn(async (cb: any) => cb(debtTx)) };
    const debtsService = new DebtsService(debtPrisma, pointsService);
    const previousPaymentAwards = pointsService.awardProportionalPayment.mock.calls.length;
    await debtsService.recordSettlement(householdId, 'debt-1', roommateId, { amount: 50, method: 'CASH' });
    expect(pointsService.awardProportionalPayment).toHaveBeenCalledTimes(previousPaymentAwards);

    // 6. Facility inspection, Onboarding completion, Rule acknowledgment, Maintenance confirmation
    const facPrisma: any = {
      membership: { findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'ROOMMATE' }, workspace: { household: { workspaceId: householdId } } }) },
      facility: { findFirst: vi.fn().mockResolvedValue({ id: 'fac-1' }) },
      equipmentInspection: { create: vi.fn().mockResolvedValue({ id: 'insp-1' }) },
      auditLog: { create: vi.fn() },
    };
    await new FacilitiesService(facPrisma, pointsService).recordInspection(householdId, 'fac-1', roommateId, { status: 'OK' });
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: ContributionActionType.FACILITY_INSPECTION_RECORDED, userId: roommateId }),
    );

    const onbPrisma: any = {
      onboardingItem: {
        findFirst: vi.fn().mockResolvedValue({ id: 'onb-1', checklistStatus: 'IN_PROGRESS', completedAt: null, completedById: null }),
        update: vi.fn().mockResolvedValue({ id: 'onb-1', checklistStatus: 'COMPLETED' }),
      },
      auditLog: { create: vi.fn() },
    };
    await new OnboardingService(onbPrisma, pointsService).update(householdId, 'onb-1', { checklistStatus: 'COMPLETED' }, roommateId);
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: ContributionActionType.ONBOARDING_ITEM_COMPLETED, userId: roommateId }),
    );

    const rulePrisma: any = {
      householdRule: { findFirst: vi.fn().mockResolvedValue({ id: 'rule-1', acknowledgments: [] }) },
      membership: { findMany: vi.fn().mockResolvedValue([]) },
      ruleAcknowledgment: { upsert: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    await new RulesService(rulePrisma, pointsService).acknowledge(householdId, 'rule-1', roommateId);
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: ContributionActionType.RULE_ACKNOWLEDGED, userId: roommateId, idempotencyKey: `RULE_ACKNOWLEDGED:rule-1:${roommateId}` }),
    );

    const maintTx = {
      householdMaintenance: { update: vi.fn().mockResolvedValue({ id: 'maint-1', status: 'COMPLETED' }) },
      auditLog: { create: vi.fn() },
    };
    const maintPrisma: any = {
      membership: { findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }) },
      householdMaintenance: { findFirst: vi.fn().mockResolvedValue({ id: 'maint-1', status: 'RESOLVED' }) },
      $transaction: vi.fn(async (cb: any) => cb(maintTx)),
    };
    await new HouseholdMaintenanceService(maintPrisma, pointsService).confirmCompletion(householdId, 'maint-1', ownerId);
    expect(pointsService.awardContribution).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: ContributionActionType.MAINTENANCE_CONFIRMED, userId: ownerId }),
      maintTx,
    );
  });

  it('attaches persisted contributionPoints totals to MembershipsService.findAll', async () => {
    const prisma = createInMemoryPointsPrisma({
      [ownerId]: { role: 'OWNER' },
      [roommateId]: { role: 'ROOMMATE' },
    });
    const pointsService = new ContributionPointsService(prisma as any);
    await pointsService.awardContribution({
      householdId,
      userId: roommateId,
      actionType: ContributionActionType.CHORE_COMPLETED,
      entityType: 'CHORE_OCCURRENCE',
      entityId: 'occ-99',
      idempotencyKey: 'CHORE_COMPLETED:occ-99',
    });

    (prisma as any).membership.findMany = vi.fn().mockResolvedValue([
      {
        id: 'm-1',
        userId: ownerId,
        status: 'ACTIVE',
        joinedAt: new Date(),
        user: { id: ownerId, fullName: 'Owner', email: 'o@test.dev', avatar: null, phone: null, emergencyContactName: null, emergencyContactRelation: null, emergencyContactPhone: null },
        role: { id: 'r-1', name: 'OWNER', isCustom: false, permissions: [] },
      },
      {
        id: 'm-2',
        userId: roommateId,
        status: 'ACTIVE',
        joinedAt: new Date(),
        user: { id: roommateId, fullName: 'Roommate', email: 'r@test.dev', avatar: null, phone: null, emergencyContactName: null, emergencyContactRelation: null, emergencyContactPhone: null },
        role: { id: 'r-2', name: 'ROOMMATE', isCustom: false, permissions: [] },
      },
    ]);

    const membershipsService = new MembershipsService(prisma as any, pointsService);
    const members = await membershipsService.findAll(householdId);
    expect(members.find((m) => m.userId === ownerId)?.contributionPoints).toBe(0);
    expect(members.find((m) => m.userId === roommateId)?.contributionPoints).toBe(15);
  });
});
