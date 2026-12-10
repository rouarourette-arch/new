import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateHouseholdRuleDto, UpdateHouseholdRuleDto } from './dto/rules.dto.js';
import { ContributionActionType } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

@Injectable()
export class RulesService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  async create(householdId: string, authorId: string, dto: CreateHouseholdRuleDto) {
    const title = dto.title.trim();
    const description = dto.description.trim();
    const category = dto.category.trim();
    if (!title || !description || !category) {
      throw new BadRequestException('Rule title, description, and category are required');
    }
    const rule = await this.prisma.householdRule.create({
      data: {
        householdId,
        authorId,
        title,
        description,
        category,
      },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
        acknowledgments: { include: { user: { select: { id: true, fullName: true } } } },
      },
    });

    // Auto-acknowledge by the author
    await this.prisma.ruleAcknowledgment.create({
      data: {
        ruleId: rule.id,
        userId: authorId,
      },
    }).catch(() => null);

    await this.prisma.auditLog.create({ data: { action: 'HOUSE_RULE_CREATED', entityType: 'HOUSE_RULE', entityId: rule.id, userId: authorId, workspaceId: householdId } });

    return this.findOne(householdId, rule.id, authorId);
  }

  async findAll(householdId: string, currentUserId?: string) {
    const rules = await this.prisma.householdRule.findMany({
      where: { householdId },
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
        acknowledgments: {
          include: {
            user: { select: { id: true, fullName: true, avatar: true } },
          },
        },
      },
    });

    const activeMemberships = await this.prisma.membership.findMany({
      where: { workspaceId: householdId, status: 'ACTIVE' },
      select: { userId: true },
    });
    const activeUserIds = new Set(activeMemberships.map((membership) => membership.userId));

    return rules.map((r) => ({
      ...r,
      totalMembers: Math.max(activeMemberships.length, 1),
      agreedByCount: r.acknowledgments.filter((acknowledgment) => activeUserIds.has(acknowledgment.userId)).length,
      hasUserAgreed: currentUserId
        ? activeUserIds.has(currentUserId) && r.acknowledgments.some((a) => a.userId === currentUserId)
        : false,
    }));
  }

  async findOne(householdId: string, id: string, currentUserId?: string) {
    const rule = await this.prisma.householdRule.findFirst({
      where: { id, householdId },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
        acknowledgments: {
          include: {
            user: { select: { id: true, fullName: true, avatar: true } },
          },
        },
      },
    });

    if (!rule) {
      throw new NotFoundException(`House rule ${id} not found in this household`);
    }

    const activeMemberships = await this.prisma.membership.findMany({
      where: { workspaceId: householdId, status: 'ACTIVE' },
      select: { userId: true },
    });
    const activeUserIds = new Set(activeMemberships.map((membership) => membership.userId));

    return {
      ...rule,
      totalMembers: Math.max(activeMemberships.length, 1),
      agreedByCount: rule.acknowledgments.filter((acknowledgment) => activeUserIds.has(acknowledgment.userId)).length,
      hasUserAgreed: currentUserId
        ? activeUserIds.has(currentUserId) && rule.acknowledgments.some((a) => a.userId === currentUserId)
        : false,
    };
  }

  async update(householdId: string, id: string, dto: UpdateHouseholdRuleDto, currentUserId?: string) {
    await this.findOne(householdId, id);

    const title = dto.title?.trim();
    const description = dto.description?.trim();
    const category = dto.category?.trim();
    if (title === '' || description === '' || category === '') {
      throw new BadRequestException('Rule title, description, and category cannot be blank');
    }

    await this.prisma.householdRule.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(category !== undefined && { category }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    if (currentUserId) await this.prisma.auditLog.create({ data: { action: 'HOUSE_RULE_UPDATED', entityType: 'HOUSE_RULE', entityId: id, userId: currentUserId, workspaceId: householdId } });

    return this.findOne(householdId, id, currentUserId);
  }

  async delete(householdId: string, id: string, userId: string) {
    await this.findOne(householdId, id);
    await this.prisma.householdRule.delete({ where: { id } });
    await this.prisma.auditLog.create({ data: { action: 'HOUSE_RULE_DELETED', entityType: 'HOUSE_RULE', entityId: id, userId, workspaceId: householdId } });
    return { success: true, message: `House rule ${id} removed` };
  }

  async acknowledge(householdId: string, id: string, userId: string) {
    await this.findOne(householdId, id);

    await this.prisma.ruleAcknowledgment.upsert({
      where: {
        ruleId_userId: {
          ruleId: id,
          userId,
        },
      },
      create: {
        ruleId: id,
        userId,
      },
      update: {
        acknowledgedAt: new Date(),
      },
    });

    await this.prisma.auditLog.create({ data: { action: 'HOUSE_RULE_ACKNOWLEDGED', entityType: 'HOUSE_RULE', entityId: id, userId, workspaceId: householdId } });
    await this.pointsService.awardContribution({
      householdId,
      userId,
      actionType: ContributionActionType.RULE_ACKNOWLEDGED,
      entityType: 'HOUSE_RULE',
      entityId: id,
      idempotencyKey: `RULE_ACKNOWLEDGED:${id}:${userId}`,
    });

    return this.findOne(householdId, id, userId);
  }
}
