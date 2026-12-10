import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProviderAssignmentStatus, WorkspaceStatus } from '../../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ProviderAssignmentDecisionDto, ProviderAssignmentRequestDto, ProviderProfileDto } from './dto/provider.dto.js';

const REVIEW_PERMISSION = 'provider_assignments:review';

@Injectable()
export class ProvidersService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  async getProfile(userId: string) {
    return this.prisma.providerProfile.findUnique({ where: { userId } });
  }

  async myReviews(userId: string) {
    const provider = await this.prisma.serviceProvider.findUnique({ where: { userId }, select: { id: true } });
    if (!provider) return [];
    return this.prisma.providerReview.findMany({
      where: { serviceProviderId: provider.id },
      include: {
        author: { select: { id: true, fullName: true } },
        building: { select: { id: true, name: true } },
        intervention: { select: { id: true, maintenanceRequest: { select: { id: true, title: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async saveProfile(userId: string, dto: ProviderProfileDto) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, isActive: true }, select: { id: true } });
    if (!user) throw new ForbiddenException('Active account required');
    return this.prisma.providerProfile.upsert({
      where: { userId },
      create: { userId, displayName: dto.displayName.trim(), companyName: dto.companyName?.trim() || null, contactName: dto.contactName.trim(), phone: dto.phone.trim(), serviceCategories: dto.serviceCategories, description: dto.description?.trim() || null },
      update: { displayName: dto.displayName.trim(), companyName: dto.companyName?.trim() || null, contactName: dto.contactName.trim(), phone: dto.phone.trim(), serviceCategories: dto.serviceCategories, description: dto.description?.trim() || null },
    });
  }

  async discoverWorkspaces(query: { type?: 'BUILDING' | 'LIVING'; search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    if (!Number.isInteger(page) || page > 100000 || !Number.isInteger(limit) || (query.type && !['BUILDING', 'LIVING'].includes(query.type))) throw new BadRequestException('Invalid discovery filters');
    if (query.search && query.search.trim().length < 2) throw new BadRequestException('Search must contain at least 2 characters');
    if (query.search && query.search.length > 100) throw new BadRequestException('Search must not exceed 100 characters');
    const where: Prisma.WorkspaceWhereInput = {
      status: WorkspaceStatus.ACTIVE,
      isDiscoverable: true,
      allowProviderAssignments: true,
      ...(query.type === 'BUILDING' ? { building: { isNot: null }, household: { is: null } } : query.type === 'LIVING' ? { building: { is: null }, household: { isNot: null } } : { OR: [{ building: { isNot: null }, household: { is: null } }, { building: { is: null }, household: { isNot: null } }] }),
      ...(query.search ? { name: { contains: query.search.trim(), mode: 'insensitive' } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.workspace.count({ where }),
      this.prisma.workspace.findMany({ where, select: { id: true, name: true, description: true, building: { select: { workspaceId: true } }, household: { select: { workspaceId: true } } }, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
    ]);
    return { workspaces: items.map(({ building, household, ...w }) => ({ ...w, type: building ? 'BUILDING' : 'LIVING' })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async submit(userId: string, workspaceId: string, dto: ProviderAssignmentRequestDto) {
    const profile = await this.prisma.providerProfile.findFirst({ where: { userId, isActive: true, user: { isActive: true } } });
    if (!profile) throw new BadRequestException('Create an active provider profile before requesting assignment');
    const workspace = await this.prisma.workspace.findFirst({ where: { id: workspaceId, status: WorkspaceStatus.ACTIVE, isDiscoverable: true, allowProviderAssignments: true, OR: [{ building: { isNot: null }, household: { is: null } }, { building: { is: null }, household: { isNot: null } }] }, select: { id: true, name: true } });
    if (!workspace) throw new NotFoundException('Eligible workspace not found');
    const prior = await this.prisma.providerAssignment.findFirst({ where: { providerProfileId: profile.id, workspaceId, status: { in: [ProviderAssignmentStatus.PENDING, ProviderAssignmentStatus.APPROVED] } } });
    if (prior) throw new ConflictException('An active assignment request or assignment already exists');
    let assignment;
    try {
      assignment = await this.prisma.$transaction(async tx => {
        const created = await tx.providerAssignment.create({ data: { providerProfileId: profile.id, workspaceId, requestMessage: dto.requestMessage?.trim() || null } });
        await tx.providerAssignmentEvent.create({ data: { assignmentId: created.id, actorId: userId, status: ProviderAssignmentStatus.PENDING } });
        await tx.auditLog.create({ data: { action: 'PROVIDER_ASSIGNMENT_SUBMITTED', entityType: 'PROVIDER_ASSIGNMENT', entityId: created.id, userId, workspaceId } });
        const reviewers = await tx.membership.findMany({ where: { workspaceId, status: 'ACTIVE', workspace: { status: 'ACTIVE' }, role: { OR: [{ name: 'OWNER' }, { permissions: { some: { code: REVIEW_PERMISSION } } }] } }, select: { userId: true } });
        for (const reviewer of reviewers) await this.notifications.createNotificationInTransaction(tx, reviewer.userId, 'Provider assignment request', `${profile.displayName} requested assignment to ${workspace.name}.`, 'PROVIDER_ASSIGNMENT_REQUEST', workspaceId);
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('An active assignment request already exists');
      throw error;
    }
    return assignment;
  }

  async myAssignments(userId: string) {
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId } });
    if (!profile) return [];
    return this.prisma.providerAssignment.findMany({ where: { providerProfileId: profile.id }, include: { workspace: { select: { id: true, name: true, status: true, building: { select: { workspaceId: true } }, household: { select: { workspaceId: true } } } } }, orderBy: { createdAt: 'desc' } });
  }

  async getMyAssignment(userId: string, assignmentId: string) {
    const assignment = await this.prisma.providerAssignment.findFirst({ where: { id: assignmentId, providerProfile: { userId } }, include: { events: { select: { status: true, reason: true, createdAt: true } }, workspace: { select: { id: true, name: true, status: true, building: { select: { workspaceId: true } }, household: { select: { workspaceId: true } } } } } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    return assignment;
  }

  async selectAssignment(userId: string, assignmentId: string) {
    return this.prisma.$transaction(async tx => {
      const assignment = await this.assertActiveAssignment(tx, userId, assignmentId);
      const workspace = await tx.workspace.findUnique({ where: { id: assignment.workspaceId }, select: { id: true, name: true, building: { select: { workspaceId: true } }, household: { select: { workspaceId: true } } } });
      if (!workspace) throw new NotFoundException('Workspace not found');
      return {
        assignmentId: assignment.id,
        workspace: { id: workspace.id, name: workspace.name, type: workspace.building ? 'BUILDING' : 'LIVING' },
        role: 'PROVIDER',
        capabilities: workspace.building ? ['INTERVENTION_VIEW_ASSIGNED', 'INTERVENTION_UPDATE_ASSIGNED'] : ['LIVING_MAINTENANCE_VIEW_ASSIGNED', 'LIVING_MAINTENANCE_UPDATE_ASSIGNED'],
      };
    });
  }

  async cancel(userId: string, assignmentId: string) {
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId } });
    if (!profile) throw new NotFoundException('Assignment not found');
    return this.prisma.$transaction(async tx => {
      const changed = await tx.providerAssignment.updateMany({ where: { id: assignmentId, providerProfileId: profile.id, status: ProviderAssignmentStatus.PENDING }, data: { status: ProviderAssignmentStatus.CANCELLED, cancelledAt: new Date() } });
      if (!changed.count) throw new NotFoundException('Pending assignment not found');
      const updated = await tx.providerAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
      await tx.providerAssignmentEvent.create({ data: { assignmentId, actorId: userId, status: ProviderAssignmentStatus.CANCELLED } });
      await tx.auditLog.create({ data: { action: 'PROVIDER_ASSIGNMENT_CANCELLED', entityType: 'PROVIDER_ASSIGNMENT', entityId: assignmentId, userId, workspaceId: updated.workspaceId } });
      return updated;
    });
  }

  private async authorizeReviewer(workspaceId: string, userId: string, isPlatformAdmin: boolean) {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId }, select: { id: true, status: true } });
    if (!workspace || workspace.status !== WorkspaceStatus.ACTIVE) throw new NotFoundException('Active workspace not found');
    if (isPlatformAdmin) return workspace;
    const membership = await this.prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } }, include: { role: { include: { permissions: true } } } });
    if (!membership || membership.status !== 'ACTIVE' || (membership.role.name !== 'OWNER' && !membership.role.permissions.some(p => p.code === REVIEW_PERMISSION))) throw new ForbiddenException('Only the workspace OWNER or a member with provider_assignments:review may review provider requests');
    return workspace;
  }

  async listWorkspaceRequests(workspaceId: string, userId: string, isPlatformAdmin: boolean, status: 'PENDING' | 'APPROVED' = 'PENDING') {
    if (!['PENDING', 'APPROVED'].includes(status)) throw new BadRequestException('Only pending or approved provider assignments may be listed');
    await this.authorizeReviewer(workspaceId, userId, isPlatformAdmin);
    return this.prisma.providerAssignment.findMany({ where: { workspaceId, status }, include: { providerProfile: { select: { id: true, displayName: true, companyName: true, contactName: true, phone: true, serviceCategories: true, description: true } } }, orderBy: { createdAt: 'asc' } });
  }

  async decide(workspaceId: string, assignmentId: string, userId: string, decision: 'APPROVED' | 'REJECTED' | 'REVOKED', dto: ProviderAssignmentDecisionDto, isPlatformAdmin: boolean) {
    await this.authorizeReviewer(workspaceId, userId, isPlatformAdmin);
    if (decision === 'REJECTED' && !dto.rejectionReason?.trim()) throw new BadRequestException('A rejection reason is required');
    const result = await this.prisma.$transaction(async tx => {
      const assignment = await tx.providerAssignment.findFirst({ where: { id: assignmentId, workspaceId }, include: { providerProfile: { include: { user: { select: { id: true, isActive: true, email: true } } } }, workspace: { select: { status: true, allowProviderAssignments: true, building: { select: { workspaceId: true } } } } } });
      if (!assignment) throw new NotFoundException('Assignment not found');
      if (assignment.providerProfile.user.id === userId) throw new ForbiddenException('Providers cannot review their own assignment requests');
      if (decision === 'APPROVED' && (assignment.workspace.status !== WorkspaceStatus.ACTIVE || !assignment.workspace.allowProviderAssignments || !assignment.providerProfile.isActive || !assignment.providerProfile.user.isActive)) throw new BadRequestException('Workspace and provider profile must be active and accepting assignments');
      if (decision === 'REVOKED' && !isPlatformAdmin) {
        const membership = await tx.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } }, include: { role: true } });
        if (!membership || membership.status !== 'ACTIVE' || membership.role.name !== 'OWNER') throw new ForbiddenException('Only the workspace OWNER may revoke an approved assignment');
      }
      const expected = decision === 'REVOKED' ? ProviderAssignmentStatus.APPROVED : ProviderAssignmentStatus.PENDING;
      const changed = await tx.providerAssignment.updateMany({ where: { id: assignmentId, workspaceId, status: expected }, data: { status: decision, reviewerId: userId, reviewedAt: new Date(), ...(decision === 'REJECTED' ? { rejectionReason: dto.rejectionReason!.trim() } : {}), ...(decision === 'REVOKED' ? { revokedAt: new Date() } : {}) } });
      if (!changed.count) throw new ConflictException('Assignment status changed; refresh and try again');
      const updated = await tx.providerAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
      if (decision === 'APPROVED') {
        const household = await tx.household.findUnique({ where: { workspaceId }, select: { workspaceId: true } });
        if (assignment.workspace.building) {
          const providerUserId = assignment.providerProfile.user.id;
          const providerEmail = assignment.providerProfile.user.email;
          const existingProvider = await tx.serviceProvider.findFirst({
            where: { email: { equals: providerEmail, mode: 'insensitive' } },
            select: { id: true, userId: true },
          });
          if (existingProvider?.userId && existingProvider.userId !== providerUserId) {
            throw new ConflictException('A service-provider record with this email is linked to another account');
          }
          const providerData = {
            userId: providerUserId,
            companyName: assignment.providerProfile.companyName || assignment.providerProfile.displayName,
            contactName: assignment.providerProfile.contactName,
            phone: assignment.providerProfile.phone,
            email: providerEmail,
          };
          if (existingProvider) {
            await tx.serviceProvider.update({ where: { id: existingProvider.id }, data: providerData });
          } else {
            await tx.serviceProvider.create({ data: providerData });
          }
        }
        if (household) {
          const role = await tx.role.upsert({
            where: { workspaceId_name: { workspaceId, name: 'PROVIDER' } },
            create: {
              name: 'PROVIDER', description: 'Living household service provider', isCustom: false, workspaceId,
              permissions: { connect: [{ code: 'living:maintenance:view_assigned' }, { code: 'living:maintenance:update_assigned' }] },
            },
            update: {
              permissions: { set: [{ code: 'living:maintenance:view_assigned' }, { code: 'living:maintenance:update_assigned' }] },
            },
            select: { id: true },
          });
          await tx.membership.upsert({
            where: { userId_workspaceId: { userId: assignment.providerProfile.user.id, workspaceId } },
            create: { userId: assignment.providerProfile.user.id, workspaceId, roleId: role.id, status: 'ACTIVE' },
            update: { roleId: role.id, status: 'ACTIVE' },
          });
        }
      }
      await tx.providerAssignmentEvent.create({ data: { assignmentId, actorId: userId, status: decision, reason: decision === 'REJECTED' ? dto.rejectionReason!.trim() : null } });
      await tx.auditLog.create({ data: { action: `PROVIDER_ASSIGNMENT_${decision}`, entityType: 'PROVIDER_ASSIGNMENT', entityId: assignmentId, userId, workspaceId } });
      const messages = { APPROVED: 'Your provider assignment request was approved.', REJECTED: 'Your provider assignment request was rejected.', REVOKED: 'Your provider assignment was revoked.' };
      await this.notifications.createNotificationInTransaction(tx, assignment.providerProfile.user.id, `Provider assignment ${decision.toLowerCase()}`, messages[decision], `PROVIDER_ASSIGNMENT_${decision}`, workspaceId);
      return updated;
    });
    return result;
  }

  private async assertActiveAssignment(tx: Prisma.TransactionClient, userId: string, assignmentId: string) {
    const assignment = await tx.providerAssignment.findFirst({ where: { id: assignmentId, status: ProviderAssignmentStatus.APPROVED, workspace: { status: WorkspaceStatus.ACTIVE }, providerProfile: { userId, isActive: true, user: { isActive: true } } }, include: { workspace: { select: { household: { select: { workspaceId: true } } } } } });
    if (!assignment) throw new ForbiddenException('An active approved provider assignment is required');
    if (assignment.workspace.household) {
      const membership = await tx.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId: assignment.workspaceId } }, include: { role: { include: { permissions: true } } } });
      const requiredPermission = 'living:maintenance:view_assigned';
      if (!membership || membership.status !== 'ACTIVE' || membership.role.name !== 'PROVIDER' || !membership.role.permissions.some(permission => permission.code === requiredPermission)) throw new ForbiddenException('Living Provider membership and assigned-request permission are required');
    }
    return assignment;
  }

  async operations(userId: string, assignmentId: string) {
    return this.prisma.$transaction(async tx => {
      const assignment = await this.assertActiveAssignment(tx, userId, assignmentId);
      const workspace = await tx.workspace.findUnique({ where: { id: assignment.workspaceId }, select: { household: { select: { workspaceId: true } } } });
      if (workspace?.household) {
        return tx.householdMaintenance.findMany({ where: { householdId: assignment.workspaceId, providerAssignmentId: assignment.id }, select: { id: true, title: true, description: true, category: true, urgency: true, room: true, status: true, resolvedAt: true, createdAt: true }, orderBy: { createdAt: 'desc' } });
      }
      const interventions = await tx.intervention.findMany({ where: { maintenanceRequest: { buildingId: assignment.workspaceId }, serviceProvider: { userId } }, select: { id: true, instructions: true, plannedDate: true, status: true, progress: true, completedAt: true, maintenanceRequest: { select: { id: true, title: true, description: true, category: true, priority: true, status: true, locationLabel: true, apartment: { select: { number: true } } } } }, orderBy: { plannedDate: 'desc' } });
      const interventionIds = interventions.map(intervention => intervention.id);
      const history = interventionIds.length ? await tx.auditLog.findMany({
        where: { entityType: 'INTERVENTION', entityId: { in: interventionIds }, workspaceId: assignment.workspaceId },
        select: { id: true, entityId: true, action: true, createdAt: true, user: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'asc' },
      }) : [];
      return interventions.map(intervention => ({ ...intervention, history: history.filter(event => event.entityId === intervention.id) }));
    });
  }

  async householdRequests(userId: string, assignmentId: string) {
    return this.prisma.$transaction(async tx => {
      const assignment = await this.assertActiveAssignment(tx, userId, assignmentId);
      const household = await tx.household.findUnique({ where: { workspaceId: assignment.workspaceId }, select: { workspaceId: true } });
      if (!household) throw new NotFoundException('Living assignment not found');
      return tx.householdMaintenance.findMany({ where: { householdId: household.workspaceId, providerAssignmentId: assignment.id }, select: { id: true, title: true, description: true, category: true, urgency: true, room: true, status: true, resolvedAt: true, createdAt: true }, orderBy: { createdAt: 'desc' } });
    });
  }

  async updateOperation(userId: string, assignmentId: string, interventionId: string, dto: { status?: string; progress?: number; instructions?: string }) {
    return this.prisma.$transaction(async tx => {
      const assignment = await this.assertActiveAssignment(tx, userId, assignmentId);
      const intervention = await tx.intervention.findFirst({ where: { id: interventionId, maintenanceRequest: { buildingId: assignment.workspaceId }, serviceProvider: { userId } } });
      if (!intervention) throw new NotFoundException('Assigned intervention not found');
      if (['COMPLETED', 'CANCELLED'].includes(intervention.status)) throw new BadRequestException('This intervention is already closed');
      if (dto.status === 'CANCELLED' || dto.status === 'SCHEDULED') throw new BadRequestException('Providers can only start or complete assigned work');
      if ((dto.status === 'COMPLETED' || dto.progress === 100) && intervention.status !== 'IN_PROGRESS') throw new BadRequestException('Start the intervention before marking the work completed');
      const complete = dto.status === 'COMPLETED' || dto.progress === 100;
      const updated = await tx.intervention.update({ where: { id: interventionId }, data: { ...(dto.status ? { status: complete ? 'COMPLETED' : dto.status } : {}), ...(dto.progress !== undefined ? { progress: complete ? 100 : dto.progress } : {}), ...(dto.instructions ? { instructions: dto.instructions.trim() } : {}), ...(complete ? { completedAt: new Date() } : {}) }, select: { id: true, instructions: true, plannedDate: true, status: true, progress: true, completedAt: true, maintenanceRequestId: true } });
      // Provider completion is a handoff to management; only management can confirm the request.
      if (complete) await tx.maintenanceRequest.update({ where: { id: intervention.maintenanceRequestId }, data: { status: 'IN_PROGRESS' } });
      else if (dto.status === 'IN_PROGRESS' || (dto.progress !== undefined && dto.progress > 0)) await tx.maintenanceRequest.update({ where: { id: intervention.maintenanceRequestId }, data: { status: 'IN_PROGRESS' } });
      await tx.auditLog.create({ data: { action: `INTERVENTION_STATUS_${intervention.status}_TO_${updated.status}`, entityType: 'INTERVENTION', entityId: interventionId, userId, workspaceId: assignment.workspaceId } });
      return updated;
    });
  }

  async updateLivingRequest(userId: string, assignmentId: string, requestId: string, status: string) {
    if (!['IN_PROGRESS', 'RESOLVED'].includes(status)) throw new BadRequestException('Living providers may set assigned requests to IN_PROGRESS or RESOLVED');
    return this.prisma.$transaction(async tx => {
      const assignment = await this.assertActiveAssignment(tx, userId, assignmentId);
      if (assignment.workspaceId && assignment.workspace?.household) {
        const membership = await tx.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId: assignment.workspaceId } }, include: { role: { include: { permissions: true } } } });
        if (!membership?.role.permissions.some(permission => permission.code === 'living:maintenance:update_assigned')) throw new ForbiddenException('Living assigned-request update permission is required');
      }
      const request = await tx.householdMaintenance.findFirst({ where: { id: requestId, householdId: assignment.workspaceId, providerAssignmentId: assignment.id } });
      if (!request) throw new NotFoundException('Assigned household request not found');
      if (status === 'IN_PROGRESS' && !['SUBMITTED', 'LANDLORD_NOTIFIED', 'DISPATCHED', 'PROVIDER_ASSIGNED', 'IN_PROGRESS'].includes(request.status)) throw new BadRequestException('Work can only be started on a submitted request.');
      if (status === 'RESOLVED' && request.status !== 'IN_PROGRESS') throw new BadRequestException('Start the work before marking it done.');
      const updated = await tx.householdMaintenance.update({
        where: { id: requestId },
        data: { status: status === 'RESOLVED' ? 'AWAITING_OWNER_CONFIRMATION' : 'IN_PROGRESS', resolvedAt: status === 'RESOLVED' ? new Date() : null },
        select: { id: true, title: true, description: true, category: true, urgency: true, room: true, status: true, resolvedAt: true, createdAt: true, updatedAt: true },
      });
      await tx.auditLog.create({ data: { action: status === 'RESOLVED' ? 'LIVING_SERVICE_WORK_DONE' : 'LIVING_SERVICE_WORK_STARTED', entityType: 'HOUSEHOLD_MAINTENANCE', entityId: requestId, userId, workspaceId: assignment.workspaceId } });
      return updated;
    });
  }
}
