import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChoreFrequency,
  ChoreProposalStatus,
  ChoreTemplateState,
} from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateChoreProposalDto } from './dto/create-chore-proposal.dto.js';
import { ListChoreProposalsDto } from './dto/list-chore-proposals.dto.js';
import { validateChoreScheduleInput } from './chore-template-validation.js';

const proposalInclude = {
  proposer: { select: { id: true, fullName: true } },
  reviewer: { select: { id: true, fullName: true } },
  approvedTemplate: { select: { id: true, title: true, state: true } },
};

@Injectable()
export class ChoreProposalsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(workspaceId: string, userId: string, dto: CreateChoreProposalDto) {
    const rotationMemberUserIds = dto.rotationMemberUserIds;
    if (!Array.isArray(rotationMemberUserIds) || rotationMemberUserIds.length === 0) {
      throw new BadRequestException('At least one eligible rotation member is required');
    }
    if (new Set(rotationMemberUserIds).size !== rotationMemberUserIds.length) {
      throw new BadRequestException('Duplicate rotation members are not allowed');
    }
    const schedule = validateChoreScheduleInput(dto);

    const proposal = await this.prisma.$transaction(async (tx) => {
      const proposer = await this.assertLivingMember(tx, workspaceId, userId);
      if (!['OWNER', 'ROOMMATE'].includes(proposer.role.name)) {
        throw new ForbiddenException('Only active household Owners and Roommates can submit chore proposals');
      }
      await this.validateEligibleRotationMembers(tx, workspaceId, rotationMemberUserIds);
      const created = await tx.choreProposal.create({
        data: {
          householdId: workspaceId,
          proposerId: userId,
          proposerNameSnapshot: proposer.user.fullName,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          frequency: dto.frequency,
          customIntervalDays: dto.frequency === ChoreFrequency.CUSTOM ? dto.customIntervalDays! : null,
          rotationMemberUserIds,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          dueOffsetDays: dto.dueOffsetDays ?? 0,
          status: ChoreProposalStatus.PENDING,
        },
      });
      await tx.auditLog.create({
        data: {
          action: 'CHORE_PROPOSAL_CREATED',
          entityType: 'CHORE_PROPOSAL',
          entityId: created.id,
          userId,
          workspaceId,
        },
      });
      return created;
    });

    return this.findProposal(workspaceId, proposal.id);
  }

  async findAll(
    workspaceId: string,
    userId: string,
    filters: ListChoreProposalsDto = { page: 1, limit: 50 },
  ) {
    const member = await this.assertLivingMember(this.prisma, workspaceId, userId);
    if (!['OWNER', 'ROOMMATE'].includes(member.role.name)) {
      throw new ForbiddenException('Only household Owners and Roommates can access chore proposals');
    }
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;
    const where = {
      householdId: workspaceId,
      ...(filters.status ? { status: filters.status } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.choreProposal.findMany({
        where,
        include: proposalInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.choreProposal.count({ where }),
    ]);
    const proposals = await Promise.all(items.map((item) => this.attachProposedMembers(workspaceId, item)));
    return { proposals, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async approve(workspaceId: string, userId: string, proposalId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockProposal(tx, workspaceId, proposalId);
      const reviewer = await this.assertReviewer(tx, workspaceId, userId);
      const proposal = await tx.choreProposal.findFirst({
        where: { id: proposalId, householdId: workspaceId },
      });
      if (!proposal) throw new NotFoundException('Chore proposal not found');
      if (proposal.status !== ChoreProposalStatus.PENDING) {
        throw new ConflictException('Only pending chore proposals can be approved');
      }

      const activeRosterIds = await this.getEligibleRotationMemberIds(
        tx,
        workspaceId,
        proposal.rotationMemberUserIds,
      );
      if (activeRosterIds.length === 0) {
        throw new BadRequestException(
          'No proposed rotation members remain eligible. The proposer must submit a proposal with an active Owner or Roommate.',
        );
      }
      validateChoreScheduleInput({
        title: proposal.title,
        frequency: proposal.frequency,
        customIntervalDays: proposal.customIntervalDays ?? undefined,
        startDate: proposal.startDate.toISOString().slice(0, 10),
        endDate: proposal.endDate?.toISOString().slice(0, 10),
        dueOffsetDays: proposal.dueOffsetDays,
      });

      const template = await tx.choreTemplate.create({
        data: {
          householdId: workspaceId,
          title: proposal.title,
          description: proposal.description,
          frequency: proposal.frequency,
          customIntervalDays: proposal.customIntervalDays,
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          dueOffsetDays: proposal.dueOffsetDays,
          creatorId: userId,
          creatorNameSnapshot: reviewer.user.fullName,
          state: ChoreTemplateState.ACTIVE,
          nextSequence: 1,
          nextRotationUserId: activeRosterIds[0],
          rotationVersion: 1,
          rotationMembers: {
            create: activeRosterIds.map((memberId, index) => ({
              position: index + 1,
              user: { connect: { id: memberId } },
            })),
          },
        },
        include: {
          creator: { select: { id: true, fullName: true } },
          rotationMembers: {
            orderBy: { position: 'asc' },
            include: { user: { select: { id: true, fullName: true, avatar: true } } },
          },
          _count: { select: { occurrences: true } },
        },
      });

      const updatedProposal = await tx.choreProposal.update({
        where: { id: proposalId },
        data: {
          status: ChoreProposalStatus.APPROVED,
          reviewerId: userId,
          reviewerNameSnapshot: reviewer.user.fullName,
          reviewedAt: new Date(),
          approvedTemplateId: template.id,
        },
        include: proposalInclude,
      });
      await tx.auditLog.createMany({
        data: [
          {
            action: 'CHORE_PROPOSAL_APPROVED',
            entityType: 'CHORE_PROPOSAL',
            entityId: proposalId,
            userId,
            workspaceId,
          },
          {
            action: 'CHORE_TEMPLATE_CREATED',
            entityType: 'CHORE_TEMPLATE',
            entityId: template.id,
            userId,
            workspaceId,
          },
        ],
      });
      return { proposal: await this.attachProposedMembers(workspaceId, updatedProposal), template };
    });
  }

  async reject(
    workspaceId: string,
    userId: string,
    proposalId: string,
    reason?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockProposal(tx, workspaceId, proposalId);
      const reviewer = await this.assertReviewer(tx, workspaceId, userId);
      const proposal = await tx.choreProposal.findFirst({
        where: { id: proposalId, householdId: workspaceId },
      });
      if (!proposal) throw new NotFoundException('Chore proposal not found');
      if (proposal.status !== ChoreProposalStatus.PENDING) {
        throw new ConflictException('Only pending chore proposals can be rejected');
      }
      const updated = await tx.choreProposal.update({
        where: { id: proposalId },
        data: {
          status: ChoreProposalStatus.REJECTED,
          reviewerId: userId,
          reviewerNameSnapshot: reviewer.user.fullName,
          reviewedAt: new Date(),
          rejectionReason: reason?.trim() || null,
        },
        include: proposalInclude,
      });
      await tx.auditLog.create({
        data: {
          action: 'CHORE_PROPOSAL_REJECTED',
          entityType: 'CHORE_PROPOSAL',
          entityId: proposalId,
          userId,
          workspaceId,
        },
      });
      return this.attachProposedMembers(workspaceId, updated, tx);
    });
  }

  private async findProposal(workspaceId: string, proposalId: string) {
    const proposal = await this.prisma.choreProposal.findFirst({
      where: { id: proposalId, householdId: workspaceId },
      include: proposalInclude,
    });
    if (!proposal) throw new NotFoundException('Chore proposal not found');
    return this.attachProposedMembers(workspaceId, proposal);
  }

  private async attachProposedMembers(workspaceId: string, proposal: any, client: any = this.prisma) {
    const ids: string[] = proposal.rotationMemberUserIds ?? [];
    const memberships = ids.length === 0 ? [] : await client.membership.findMany({
      where: { workspaceId, userId: { in: ids } },
      select: {
        userId: true,
        status: true,
        role: { select: { name: true } },
        user: { select: { fullName: true, isActive: true } },
      },
    });
    const byId = new Map(memberships.map((membership: any) => [membership.userId, membership]));
    return {
      ...proposal,
      proposedRotationMembers: ids.map((memberId) => {
        const membership: any = byId.get(memberId);
        return {
          userId: memberId,
          displayName: membership?.user?.fullName ?? 'Unavailable member',
          role: membership?.role?.name ?? null,
          active: membership?.status === 'ACTIVE' && membership?.user?.isActive === true,
        };
      }),
    };
  }

  private async assertLivingMember(client: any, workspaceId: string, userId: string) {
    const membership = await client.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: {
        workspace: { include: { household: true, building: true } },
        user: { select: { fullName: true, isActive: true } },
        role: { include: { permissions: { select: { code: true } } } },
      },
    });
    if (
      !membership || membership.status !== 'ACTIVE' || !membership.user.isActive ||
      membership.workspace.status !== 'ACTIVE'
    ) {
      throw new ForbiddenException('Active membership in this workspace is required');
    }
    if (!membership.workspace.household || membership.workspace.building) {
      throw new ForbiddenException('Chore proposals are available only in Living workspaces');
    }
    return membership;
  }

  private async assertReviewer(client: any, workspaceId: string, userId: string) {
    const membership = await this.assertLivingMember(client, workspaceId, userId);
    if (membership.role.name !== 'OWNER') {
      throw new ForbiddenException('Only household Owners can review chore proposals');
    }
    const permissions = membership.role.permissions.map((permission: { code: string }) => permission.code);
    if (!permissions.includes('*') && !permissions.includes('tasks:create')) {
      throw new ForbiddenException('Missing required permission: tasks:create');
    }
    return membership;
  }

  private async validateEligibleRotationMembers(client: any, workspaceId: string, userIds: string[]) {
    const eligibleIds = await this.getEligibleRotationMemberIds(client, workspaceId, userIds);
    if (eligibleIds.length !== userIds.length) {
      throw new BadRequestException(
        'Every proposed rotation member must be an active OWNER or ROOMMATE in this Living household',
      );
    }
  }

  private async getEligibleRotationMemberIds(client: any, workspaceId: string, userIds: string[]) {
    if (userIds.length === 0) return [];
    const memberships = await client.membership.findMany({
      where: {
        workspaceId,
        userId: { in: userIds },
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      },
      select: { userId: true },
    });
    const eligible = new Set(memberships.map((membership: { userId: string }) => membership.userId));
    return userIds.filter((id) => eligible.has(id));
  }

  private async lockProposal(tx: any, workspaceId: string, proposalId: string) {
    await tx.$queryRaw`
      SELECT "id"
      FROM "chore_proposals"
      WHERE "id" = ${proposalId}::uuid AND "householdId" = ${workspaceId}::uuid
      FOR UPDATE
    `;
  }
}
