import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateHouseholdRuleDto, UpdateHouseholdRuleDto } from './dto/rules.dto.js';

@Injectable()
export class RulesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, authorId: string, dto: CreateHouseholdRuleDto) {
    const rule = await this.prisma.householdRule.create({
      data: {
        householdId,
        authorId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        category: dto.category.trim(),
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

    const totalMembers = await this.prisma.membership.count({
      where: { workspaceId: householdId },
    });

    return rules.map((r) => ({
      ...r,
      totalMembers: Math.max(totalMembers, 1),
      agreedByCount: r.acknowledgments.length,
      hasUserAgreed: currentUserId
        ? r.acknowledgments.some((a) => a.userId === currentUserId)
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

    const totalMembers = await this.prisma.membership.count({
      where: { workspaceId: householdId },
    });

    return {
      ...rule,
      totalMembers: Math.max(totalMembers, 1),
      agreedByCount: rule.acknowledgments.length,
      hasUserAgreed: currentUserId
        ? rule.acknowledgments.some((a) => a.userId === currentUserId)
        : false,
    };
  }

  async update(householdId: string, id: string, dto: UpdateHouseholdRuleDto, currentUserId?: string) {
    await this.findOne(householdId, id);

    await this.prisma.householdRule.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
        ...(dto.category !== undefined && { category: dto.category.trim() }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    return this.findOne(householdId, id, currentUserId);
  }

  async delete(householdId: string, id: string) {
    await this.findOne(householdId, id);
    await this.prisma.householdRule.delete({ where: { id } });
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

    return this.findOne(householdId, id, userId);
  }
}
