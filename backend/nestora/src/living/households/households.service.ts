import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UpdateHouseholdDto } from './dto/update-household.dto.js';

@Injectable()
export class HouseholdsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get household details and operational overview
   */
  async getHousehold(householdId: string, userId: string) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            description: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            expenses: true,
            tasks: true,
            shoppingLists: true,
            bills: true,
            reminders: true,
            calendarEvents: true,
            budgets: true,
          },
        },
      },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    // Get active members count
    const memberCount = await this.prisma.membership.count({
      where: {
        workspaceId: householdId,
        status: 'ACTIVE',
      },
    });

    return {
      id: household.workspaceId,
      name: household.name,
      description: household.description,
      address: household.address,
      createdAt: household.createdAt,
      status: household.workspace.status,
      memberCount,
      counts: household._count,
    };
  }

  /**
   * Update household details
   */
  async updateHousehold(
    householdId: string,
    userId: string,
    dto: UpdateHouseholdDto,
  ) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Update Household
      const updatedHousehold = await tx.household.update({
        where: { workspaceId: householdId },
        data: {
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.address !== undefined
            ? { address: dto.address?.trim() || null }
            : {}),
        },
      });

      // 2. Sync parent Workspace name/description
      if (dto.name || dto.description !== undefined) {
        await tx.workspace.update({
          where: { id: householdId },
          data: {
            ...(dto.name ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description?.trim() || null }
              : {}),
          },
        });
      }

      // 3. Create AuditLog
      await tx.auditLog.create({
        data: {
          action: 'HOUSEHOLD_UPDATED',
          entityType: 'HOUSEHOLD',
          entityId: householdId,
          userId,
          workspaceId: householdId,
        },
      });

      return updatedHousehold;
    });
  }

  /**
   * Get household members
   */
  async getMembers(householdId: string) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    const memberships = await this.prisma.membership.findMany({
      where: {
        workspaceId: householdId,
        status: 'ACTIVE',
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatar: true,
            phone: true,
          },
        },
        role: {
          select: {
            id: true,
            name: true,
            permissions: {
              select: { code: true },
            },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    return memberships.map((m) => ({
      membershipId: m.id,
      userId: m.userId,
      user: m.user,
      role: m.role.name,
      permissions: m.role.permissions.map((p) => p.code),
      joinedAt: m.joinedAt,
    }));
  }
}

