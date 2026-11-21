import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateShoppingListDto } from './dto/create-shopping-list.dto.js';
import { CreateShoppingItemDto, UpdateShoppingItemDto } from './dto/create-shopping-item.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class ShoppingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a shopping list
   */
  async createList(
    householdId: string,
    userId: string,
    dto: CreateShoppingListDto,
  ) {
    const list = await this.prisma.shoppingList.create({
      data: {
        name: dto.name.trim(),
        householdId,
      },
      include: {
        items: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'SHOPPING_LIST_CREATED',
        entityType: 'SHOPPING_LIST',
        entityId: list.id,
        userId,
        workspaceId: householdId,
      },
    });

    return list;
  }

  /**
   * List all shopping lists for the household
   */
  async findAllLists(householdId: string) {
    return this.prisma.shoppingList.findMany({
      where: { householdId },
      include: {
        items: {
          include: {
            addedBy: { select: { id: true, fullName: true } },
          },
          orderBy: [{ isPurchased: 'asc' }, { name: 'asc' }],
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get single shopping list with items
   */
  async findOneList(householdId: string, listId: string) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, householdId },
      include: {
        items: {
          include: {
            addedBy: { select: { id: true, fullName: true, avatar: true } },
          },
          orderBy: [{ isPurchased: 'asc' }, { name: 'asc' }],
        },
      },
    });

    if (!list) {
      throw new NotFoundException(`Shopping list ${listId} not found`);
    }

    return list;
  }

  /**
   * Delete shopping list
   */
  async deleteList(householdId: string, listId: string, userId: string) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, householdId },
    });

    if (!list) {
      throw new NotFoundException(`Shopping list ${listId} not found`);
    }

    await this.prisma.shoppingList.delete({
      where: { id: listId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'SHOPPING_LIST_DELETED',
        entityType: 'SHOPPING_LIST',
        entityId: listId,
        userId,
        workspaceId: householdId,
      },
    });

    return { message: 'Shopping list deleted successfully' };
  }

  /**
   * Update / Rename shopping list
   */
  async updateList(
    householdId: string,
    listId: string,
    userId: string,
    dto: CreateShoppingListDto,
  ) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, householdId },
    });

    if (!list) {
      throw new NotFoundException(`Shopping list ${listId} not found`);
    }

    const updated = await this.prisma.shoppingList.update({
      where: { id: listId },
      data: {
        name: dto.name.trim(),
      },
      include: {
        items: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'SHOPPING_LIST_UPDATED',
        entityType: 'SHOPPING_LIST',
        entityId: listId,
        userId,
        workspaceId: householdId,
      },
    });

    return updated;
  }

  /**
   * Add item to shopping list
   */
  async addItem(
    householdId: string,
    listId: string,
    userId: string,
    dto: CreateShoppingItemDto,
  ) {
    const list = await this.prisma.shoppingList.findFirst({
      where: { id: listId, householdId },
    });

    if (!list) {
      throw new NotFoundException(`Shopping list ${listId} not found`);
    }

    const item = await this.prisma.shoppingItem.create({
      data: {
        name: dto.name.trim(),
        quantity: new Prisma.Decimal(dto.quantity.toFixed(2)),
        isPurchased: false,
        shoppingListId: listId,
        addedById: userId,
      },
      include: {
        addedBy: { select: { id: true, fullName: true } },
      },
    });

    return item;
  }

  /**
   * Update item details or mark purchased/unpurchased
   */
  async updateItem(
    householdId: string,
    listId: string,
    itemId: string,
    userId: string,
    dto: UpdateShoppingItemDto,
  ) {
    const item = await this.prisma.shoppingItem.findFirst({
      where: {
        id: itemId,
        shoppingList: {
          id: listId,
          householdId,
        },
      },
    });

    if (!item) {
      throw new NotFoundException(`Shopping item ${itemId} not found`);
    }

    const updated = await this.prisma.shoppingItem.update({
      where: { id: itemId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.quantity !== undefined
          ? { quantity: new Prisma.Decimal(dto.quantity.toFixed(2)) }
          : {}),
        ...(dto.isPurchased !== undefined
          ? { isPurchased: dto.isPurchased }
          : {}),
      },
      include: {
        addedBy: { select: { id: true, fullName: true } },
      },
    });

    return updated;
  }

  /**
   * Delete item from shopping list
   */
  async deleteItem(
    householdId: string,
    listId: string,
    itemId: string,
    userId: string,
  ) {
    const item = await this.prisma.shoppingItem.findFirst({
      where: {
        id: itemId,
        shoppingList: {
          id: listId,
          householdId,
        },
      },
    });

    if (!item) {
      throw new NotFoundException(`Shopping item ${itemId} not found`);
    }

    await this.prisma.shoppingItem.delete({
      where: { id: itemId },
    });

    return { message: 'Item removed from shopping list' };
  }
}

