import { ForbiddenException, Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateShoppingListDto } from './dto/create-shopping-list.dto.js';
import { CreateShoppingItemDto, UpdateShoppingItemDto } from './dto/create-shopping-item.dto.js';
import { ContributionActionType, Prisma } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

@Injectable()
export class ShoppingService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  private async role(workspaceId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: { role: { select: { name: true, permissions: { select: { code: true } } } } },
    });
    if (!membership || membership.status !== 'ACTIVE') throw new ForbiddenException('Active household membership required');
    return { name: membership.role.name.toUpperCase(), permissions: membership.role.permissions.map((p) => p.code) };
  }

  private isOwner(role: string) { return ['OWNER', 'WORKSPACE_OWNER'].includes(role); }

  private assertShoppingMember(role: string) {
    if (!this.isOwner(role) && role !== 'ROOMMATE') {
      throw new ForbiddenException('Only household owners and roommates can access shopping lists');
    }
  }

  static monthKeyForDate(date: Date, timeZone: string) {
    let parts: Intl.DateTimeFormatPart[];
    try {
      parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(date);
    } catch {
      parts = new Intl.DateTimeFormat('en', { timeZone: 'UTC', year: 'numeric', month: '2-digit' }).formatToParts(date);
    }
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    return `${year}-${month}`;
  }

  private shiftMonthKey(monthKey: string, offset: number) {
    const [year, month] = monthKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1 + offset, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  private eligibleMonthlyItems(items: Array<{ status: string; isPurchased: boolean }>) {
    return items.filter((item) => item.status === 'APPROVED' && !item.isPurchased);
  }

  private monthDistance(left: string, right: string) {
    const [leftYear, leftMonth] = left.split('-').map(Number);
    const [rightYear, rightMonth] = right.split('-').map(Number);
    return Math.abs((leftYear - rightYear) * 12 + leftMonth - rightMonth);
  }

  private async getInitialMonthlySource(tx: any, householdId: string, referenceMonth: string) {
    const monthlyLists = await tx.shoppingList.findMany({
      where: { householdId, listType: 'MONTHLY', monthKey: { not: null } },
      include: { items: { orderBy: { name: 'asc' } } },
    });
    const monthlySource = monthlyLists
      .map((list: any) => ({ list, items: this.eligibleMonthlyItems(list.items ?? []) }))
      .filter(({ items }: any) => items.length > 0)
      .sort((left: any, right: any) => this.monthDistance(left.list.monthKey, referenceMonth) - this.monthDistance(right.list.monthKey, referenceMonth))[0];
    if (monthlySource) return monthlySource.items;

    const restockLists = await tx.shoppingList.findMany({
      where: { householdId, listType: 'RESTOCK' },
      include: { items: { where: { status: 'APPROVED', isPurchased: false }, orderBy: { name: 'asc' } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return restockLists.find((list: any) => list.items.length > 0)?.items ?? [];
  }

  private async copyEligibleItems(tx: any, listId: string, items: Array<any>) {
    const copied = [];
    for (const item of items) {
      copied.push(await tx.shoppingItem.create({
        data: {
          name: item.name,
          quantity: item.quantity,
          isPurchased: false,
          status: 'APPROVED',
          shoppingListId: listId,
          addedById: item.addedById,
        },
      }));
    }
    // A copy is a new month's starting state, not a purchase or approval event.
    return copied;
  }

  private async acquireMonthlyGenerationLock(tx: any, householdId: string) {
    const lockKey = `nestora:shopping-month-window:${householdId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text`;
  }

  /** Generates one coherent month window using one source snapshot and one workspace lock. */
  private async ensureMonthlyWindow(householdId: string, currentMonth: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireMonthlyGenerationLock(tx, householdId);
      const monthlyLists = await tx.shoppingList.findMany({
        where: { householdId, listType: 'MONTHLY', monthKey: { not: null } },
        include: { items: { orderBy: { name: 'asc' } } },
      });
      const listsByMonth = new Map(monthlyLists.map((list: any) => [list.monthKey, list]));
      let sourceItems = await this.getInitialMonthlySource(tx, householdId, currentMonth);
      if (sourceItems.length === 0) {
        return [];
      }

      const monthKeys = [-1, 0, 1, 2].map((offset) => this.shiftMonthKey(currentMonth, offset));
      const generated = [];
      for (const monthKey of monthKeys) {
        let list = listsByMonth.get(monthKey) as any;
        if (!list) {
          list = await tx.shoppingList.create({
            data: { name: `Monthly Shopping ${monthKey}`, householdId, listType: 'MONTHLY', monthKey },
            include: { items: true },
          });
          list.items = [];
        }
        if (!list.items?.length) list.items = await this.copyEligibleItems(tx, list.id, sourceItems);

        const eligibleInMonth = this.eligibleMonthlyItems(list.items ?? []);
        if (eligibleInMonth.length > 0) sourceItems = eligibleInMonth;
        generated.push({ monthKey, listId: list.id, itemCount: list.items?.length ?? 0 });
      }
      return generated;
    });
  }

  /** Ensures one requested list while sharing the same lock and source rules as scheduled generation. */
  private async ensureMonthlyList(householdId: string, monthKey: string, name = `Monthly Shopping ${monthKey}`) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireMonthlyGenerationLock(tx, householdId);
      let list = await tx.shoppingList.findFirst({
        where: { householdId, listType: 'MONTHLY', monthKey },
        include: { items: true },
      });
      if (list?.items?.length) return list;

      const sourceItems = await this.getInitialMonthlySource(tx, householdId, monthKey);
      if (sourceItems.length === 0) {
        throw new BadRequestException('Cannot create a monthly list until approved, unpurchased shopping items are available');
      }
      if (!list) {
        list = await tx.shoppingList.create({
          data: { name, householdId, listType: 'MONTHLY', monthKey },
          include: { items: true },
        });
      }
      const copied = await this.copyEligibleItems(tx, list.id, sourceItems);
      return { ...list, items: copied };
    });
  }

  private async assertWritableMonth(householdId: string, list: { listType: string; monthKey: string | null }) {
    if (list.listType !== 'MONTHLY') return;
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
      select: { workspace: { select: { timezone: true } } },
    });
    const currentMonth = ShoppingService.monthKeyForDate(new Date(), household?.workspace.timezone || 'Africa/Tunis');
    if (list.monthKey !== currentMonth) {
      throw new BadRequestException('Only the current monthly shopping list can be changed');
    }
  }

  async ensureCurrentMonthlyLists(now = new Date()) {
    const households = await this.prisma.household.findMany({
      where: { workspace: { status: 'ACTIVE' } },
      select: { workspaceId: true, workspace: { select: { timezone: true } } },
    });
    const results = await Promise.allSettled(households.map((household) =>
      this.ensureMonthlyWindow(
        household.workspaceId,
        ShoppingService.monthKeyForDate(now, household.workspace.timezone || 'Africa/Tunis'),
      ),
    ));
    const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (failures.length) {
      const reasons = failures.map((failure) => failure.reason instanceof Error ? failure.reason.message : 'Unknown error');
      throw new Error(`Monthly shopping renewal failed for ${failures.length} household(s): ${reasons.join('; ')}`);
    }
    return { householdsEnsured: results.length };
  }

  private async record(workspaceId: string, listId: string, itemId: string | null, userId: string, itemName: string, action: string, details?: Prisma.InputJsonValue) {
    const actor = await this.prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } });
    await this.prisma.shoppingItemHistory.create({ data: { workspaceId, listId, itemId, actorId: userId, actorName: actor?.fullName ?? 'Unknown member', itemName, action, ...(details ? { details } : {}) } });
    await this.prisma.auditLog.create({ data: { action: `SHOPPING_ITEM_${action}`, entityType: itemId ? 'SHOPPING_ITEM' : 'SHOPPING_LIST', entityId: itemId ?? listId, userId, workspaceId } });
  }

  async createList(householdId: string, userId: string, dto: CreateShoppingListDto) {
    const role = await this.role(householdId, userId);
    this.assertShoppingMember(role.name);
    const listType = dto.listType ?? 'RESTOCK';
    if (listType === 'MONTHLY' && !this.isOwner(role.name)) throw new ForbiddenException('Only the OWNER can create monthly lists');
    if (listType === 'MONTHLY' && !dto.monthKey) throw new BadRequestException('monthKey is required for monthly lists');
    if (listType === 'MONTHLY') return this.ensureMonthlyList(householdId, dto.monthKey!, dto.name.trim());
    const list = await this.prisma.shoppingList.create({ data: { name: dto.name.trim(), householdId, listType, monthKey: null }, include: { items: true } });
    await this.prisma.auditLog.create({ data: { action: 'SHOPPING_LIST_CREATED', entityType: 'SHOPPING_LIST', entityId: list.id, userId, workspaceId: householdId } });
    return list;
  }

  async findAllLists(householdId: string) {
    return this.prisma.shoppingList.findMany({ where: { householdId }, include: { history: { orderBy: { createdAt: 'desc' } }, items: { include: { addedBy: { select: { id: true, fullName: true } }, history: { orderBy: { createdAt: 'asc' } } }, orderBy: [{ status: 'asc' }, { isPurchased: 'asc' }, { name: 'asc' }] } }, orderBy: [{ monthKey: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }] });
  }

  async findOneList(householdId: string, listId: string) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, householdId },
      include: {
        history: { orderBy: { createdAt: 'desc' } },
        items: {
          include: {
            addedBy: { select: { id: true, fullName: true, avatar: true } },
            history: { orderBy: { createdAt: 'asc' } },
          },
          orderBy: [{ status: 'asc' }, { isPurchased: 'asc' }, { name: 'asc' }],
        },
      },
    });
    if (!list) throw new NotFoundException(`Shopping list ${listId} not found`);
    return list;
  }

  async deleteList(householdId: string, listId: string, userId: string) {
    const role = await this.role(householdId, userId);
    const list = await this.prisma.shoppingList.findFirst({ where: { id: listId, householdId } });
    if (!list) throw new NotFoundException(`Shopping list ${listId} not found`);
    if (list.listType === 'MONTHLY') throw new BadRequestException('Monthly lists are retained as history and cannot be deleted');
    if (!this.isOwner(role.name)) throw new ForbiddenException('Only the OWNER can manage shopping lists');
    await this.prisma.shoppingList.delete({ where: { id: listId } });
    await this.prisma.auditLog.create({ data: { action: 'SHOPPING_LIST_DELETED', entityType: 'SHOPPING_LIST', entityId: listId, userId, workspaceId: householdId } });
    return { message: 'Shopping list deleted successfully' };
  }

  async updateList(householdId: string, listId: string, userId: string, dto: CreateShoppingListDto) {
    const role = await this.role(householdId, userId);
    if (!this.isOwner(role.name)) throw new ForbiddenException('Only the OWNER can manage shopping lists');
    const list = await this.prisma.shoppingList.findFirst({ where: { id: listId, householdId } });
    if (!list) throw new NotFoundException(`Shopping list ${listId} not found`);
    await this.assertWritableMonth(householdId, list);
    const updated = await this.prisma.shoppingList.update({ where: { id: listId }, data: { name: dto.name.trim() }, include: { items: true } });
    await this.prisma.auditLog.create({ data: { action: 'SHOPPING_LIST_UPDATED', entityType: 'SHOPPING_LIST', entityId: listId, userId, workspaceId: householdId } });
    return updated;
  }

  async addItem(householdId: string, listId: string, userId: string, dto: CreateShoppingItemDto) {
    const { name: role } = await this.role(householdId, userId);
    this.assertShoppingMember(role);
    const list = await this.prisma.shoppingList.findFirst({ where: { id: listId, householdId } });
    if (!list) throw new NotFoundException(`Shopping list ${listId} not found`);
    await this.assertWritableMonth(householdId, list);
    if (list.listType === 'MONTHLY' && !list.monthKey) throw new BadRequestException('Monthly list is missing its month key');
    const isOwner = this.isOwner(role);
    const item = await this.prisma.shoppingItem.create({ data: { name: dto.name.trim(), quantity: new Prisma.Decimal(dto.quantity.toFixed(2)), isPurchased: false, status: list.listType === 'MONTHLY' && !isOwner ? 'PENDING' : 'APPROVED', shoppingListId: listId, addedById: userId }, include: { addedBy: { select: { id: true, fullName: true } } } });
    await this.record(householdId, listId, item.id, userId, item.name, item.status === 'PENDING' ? 'PROPOSED' : 'ADDED');
    return item;
  }

  async updateItem(householdId: string, listId: string, itemId: string, userId: string, dto: UpdateShoppingItemDto) {
    const role = await this.role(householdId, userId);
    this.assertShoppingMember(role.name);
    const item = await this.prisma.shoppingItem.findFirst({ where: { id: itemId, shoppingListId: listId, shoppingList: { householdId } }, include: { shoppingList: true } });
    if (!item) throw new NotFoundException(`Shopping item ${itemId} not found`);
    await this.assertWritableMonth(householdId, item.shoppingList);
    const owner = this.isOwner(role.name);
    const isCreator = item.addedById === userId;
    if (item.shoppingList.listType === 'MONTHLY') {
      if (!owner && !(isCreator && item.status === 'PENDING' && dto.isPurchased === undefined)) throw new ForbiddenException('Roommates may only edit their own pending proposals');
      if (!owner && dto.isPurchased !== undefined) throw new ForbiddenException('Only the OWNER can purchase monthly list items');
    } else if (!owner && !isCreator) {
      throw new ForbiddenException('You can only manage Restock items you added');
    }
    const updated = await this.prisma.shoppingItem.update({ where: { id: itemId }, data: { ...(dto.name ? { name: dto.name.trim() } : {}), ...(dto.quantity !== undefined ? { quantity: new Prisma.Decimal(dto.quantity.toFixed(2)) } : {}), ...(dto.isPurchased !== undefined ? { isPurchased: dto.isPurchased } : {}) }, include: { addedBy: { select: { id: true, fullName: true } } } });
    if (dto.isPurchased !== undefined && dto.isPurchased !== item.isPurchased) {
      await this.record(householdId, listId, itemId, userId, item.name, dto.isPurchased ? 'PURCHASED' : 'RESTORED');
      if (dto.isPurchased) {
        await this.pointsService.awardContribution({
          householdId,
          userId,
          actionType: ContributionActionType.SHOPPING_ITEM_PURCHASED,
          entityType: 'SHOPPING_ITEM',
          entityId: itemId,
          idempotencyKey: `SHOPPING_ITEM_PURCHASED:${itemId}`,
        });
      }
    }
    else await this.record(householdId, listId, itemId, userId, item.name, 'UPDATED');
    return updated;
  }

  async reviewItem(householdId: string, listId: string, itemId: string, userId: string, approve: boolean) {
    const role = await this.role(householdId, userId);
    if (!this.isOwner(role.name)) throw new ForbiddenException('Only the OWNER can review proposals');
    const item = await this.prisma.shoppingItem.findFirst({ where: { id: itemId, shoppingListId: listId, shoppingList: { householdId, listType: 'MONTHLY' } } });
    if (!item) throw new NotFoundException(`Monthly shopping item ${itemId} not found`);
    const list = await this.prisma.shoppingList.findFirst({ where: { id: listId, householdId } });
    if (!list) throw new NotFoundException(`Shopping list ${listId} not found`);
    await this.assertWritableMonth(householdId, list);
    if (item.status !== 'PENDING') throw new BadRequestException('Only pending proposals can be reviewed');
    const updated = await this.prisma.shoppingItem.update({ where: { id: itemId }, data: { status: approve ? 'APPROVED' : 'REJECTED' } });
    await this.record(householdId, listId, itemId, userId, item.name, approve ? 'APPROVED' : 'REJECTED');
    return updated;
  }

  async deleteItem(householdId: string, listId: string, itemId: string, userId: string) {
    const role = await this.role(householdId, userId);
    this.assertShoppingMember(role.name);
    const item = await this.prisma.shoppingItem.findFirst({ where: { id: itemId, shoppingListId: listId, shoppingList: { householdId } }, include: { shoppingList: true } });
    if (!item) throw new NotFoundException(`Shopping item ${itemId} not found`);
    await this.assertWritableMonth(householdId, item.shoppingList);
    const owner = this.isOwner(role.name);
    if (item.shoppingList.listType === 'MONTHLY') {
      if (!owner && !(item.addedById === userId && item.status === 'PENDING')) throw new ForbiddenException('Roommates may only remove their own pending proposals');
    } else if (!owner && item.addedById !== userId) throw new ForbiddenException('You can only manage Restock items you added');
    await this.record(householdId, listId, itemId, userId, item.name, 'REMOVED');
    await this.prisma.shoppingItem.delete({ where: { id: itemId } });
    return { message: 'Item removed from shopping list' };
  }
}
