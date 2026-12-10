import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateHouseholdMaintenanceDto, UpdateHouseholdMaintenanceDto } from './dto/household-maintenance.dto.js';
import { ContributionActionType } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

const REQUEST_INCLUDE = { requestedBy: { select: { id: true, fullName: true, avatar: true } } };
const HOUSEHOLD_MEMBER_ROLES = ['OWNER', 'ROOMMATE'];

@Injectable()
export class HouseholdMaintenanceService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  async create(householdId: string, requestedById: string, dto: CreateHouseholdMaintenanceDto) {
    const role = await this.role(householdId, requestedById);
    if (!HOUSEHOLD_MEMBER_ROLES.includes(role)) throw new ForbiddenException('Only household OWNER or ROOMMATE members may submit service requests.');
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.householdMaintenance.create({
        data: {
          householdId, requestedById, title: dto.title.trim(), category: dto.category.trim(),
          urgency: dto.urgency.trim(), room: dto.room.trim(), description: dto.description.trim(), status: 'SUBMITTED',
        },
        include: REQUEST_INCLUDE,
      });
      await tx.auditLog.create({ data: { action: 'LIVING_SERVICE_REQUEST_SUBMITTED', entityType: 'HOUSEHOLD_MAINTENANCE', entityId: request.id, userId: requestedById, workspaceId: householdId } });
      return request;
    });
  }

  private async role(householdId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId: householdId } }, include: { role: true } });
    if (!membership || membership.status !== 'ACTIVE') throw new ForbiddenException('Active household membership is required');
    return membership.role.name;
  }

  async findAll(householdId: string, userId: string) {
    const role = await this.role(householdId, userId);
    if (!HOUSEHOLD_MEMBER_ROLES.includes(role) && role !== 'PROVIDER') throw new ForbiddenException('Only household members and assigned providers may view service requests.');
    return this.prisma.householdMaintenance.findMany({
      where: { householdId, ...(role === 'PROVIDER' ? { providerAssignment: { status: 'APPROVED', providerProfile: { userId, isActive: true, user: { isActive: true } } } } : {}) },
      orderBy: { createdAt: 'desc' }, include: REQUEST_INCLUDE,
    });
  }

  async findOne(householdId: string, id: string, userId: string) {
    const role = await this.role(householdId, userId);
    if (!HOUSEHOLD_MEMBER_ROLES.includes(role) && role !== 'PROVIDER') throw new ForbiddenException('Only household members and assigned providers may view service requests.');
    const item = await this.prisma.householdMaintenance.findFirst({
      where: { id, householdId, ...(role === 'PROVIDER' ? { providerAssignment: { status: 'APPROVED', providerProfile: { userId, isActive: true, user: { isActive: true } } } } : {}) },
      include: REQUEST_INCLUDE,
    });
    if (!item) throw new NotFoundException(`Maintenance request ${id} not found in this household`);
    return item;
  }

  async update(householdId: string, id: string, dto: UpdateHouseholdMaintenanceDto, userId: string) {
    if (await this.role(householdId, userId) !== 'OWNER') throw new ForbiddenException('Only the household OWNER may edit a service request.');
    if (dto.status !== undefined) throw new BadRequestException('Use the provider work and owner confirmation actions to change request status.');
    const existing = await this.findOne(householdId, id, userId);
    const updated = await this.prisma.householdMaintenance.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.category !== undefined && { category: dto.category.trim() }),
        ...(dto.urgency !== undefined && { urgency: dto.urgency.trim() }),
        ...(dto.room !== undefined && { room: dto.room.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
      },
      include: REQUEST_INCLUDE,
    });
    await this.prisma.auditLog.create({ data: { action: 'LIVING_SERVICE_REQUEST_UPDATED', entityType: 'HOUSEHOLD_MAINTENANCE', entityId: existing.id, userId, workspaceId: householdId } });
    return updated;
  }

  async assign(householdId: string, id: string, assignmentId: string, userId: string) {
    if (await this.role(householdId, userId) !== 'OWNER') throw new ForbiddenException('Only the household OWNER may assign a provider');
    const [assignment, request] = await Promise.all([
      this.prisma.providerAssignment.findFirst({ where: { id: assignmentId, workspaceId: householdId, status: 'APPROVED', providerProfile: { isActive: true, user: { isActive: true } } } }),
      this.prisma.householdMaintenance.findFirst({ where: { id, householdId } }),
    ]);
    if (!request) throw new NotFoundException(`Maintenance request ${id} not found in this household`);
    if (!assignment) throw new NotFoundException('Approved provider assignment not found in this household');
    if (['AWAITING_OWNER_CONFIRMATION', 'RESOLVED', 'COMPLETED'].includes(request.status)) throw new BadRequestException('A completed-work request cannot be assigned or reassigned.');
    const updated = await this.prisma.householdMaintenance.update({ where: { id }, data: { providerAssignmentId: assignmentId }, include: REQUEST_INCLUDE });
    await this.prisma.auditLog.create({ data: { action: 'LIVING_SERVICE_PROVIDER_ASSIGNED', entityType: 'HOUSEHOLD_MAINTENANCE', entityId: id, userId, workspaceId: householdId } });
    return updated;
  }

  async confirmCompletion(householdId: string, id: string, userId: string) {
    if (await this.role(householdId, userId) !== 'OWNER') throw new ForbiddenException('Only the household OWNER may confirm completed work.');
    const request = await this.prisma.householdMaintenance.findFirst({ where: { id, householdId } });
    if (!request) throw new NotFoundException(`Maintenance request ${id} not found in this household`);
    if (!['AWAITING_OWNER_CONFIRMATION', 'RESOLVED'].includes(request.status)) throw new BadRequestException('The provider must mark the work done before owner confirmation.');
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.householdMaintenance.update({ where: { id }, data: { status: 'COMPLETED' }, include: REQUEST_INCLUDE });
      await tx.auditLog.create({ data: { action: 'LIVING_SERVICE_REQUEST_CONFIRMED', entityType: 'HOUSEHOLD_MAINTENANCE', entityId: id, userId, workspaceId: householdId } });
      await this.pointsService.awardContribution(
        {
          householdId,
          userId,
          actionType: ContributionActionType.MAINTENANCE_CONFIRMED,
          entityType: 'HOUSEHOLD_MAINTENANCE',
          entityId: id,
          idempotencyKey: `MAINTENANCE_CONFIRMED:${id}`,
        },
        tx,
      );
      return result;
    });
    return updated;
  }

  async delete(householdId: string, id: string, userId: string) {
    if (await this.role(householdId, userId) !== 'OWNER') throw new ForbiddenException('Only the household OWNER may delete a service request.');
    await this.findOne(householdId, id, userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.householdMaintenance.delete({ where: { id } });
      await tx.auditLog.create({ data: { action: 'LIVING_SERVICE_REQUEST_DELETED', entityType: 'HOUSEHOLD_MAINTENANCE', entityId: id, userId, workspaceId: householdId } });
    });
    return { success: true, message: `Maintenance request ${id} deleted` };
  }
}
