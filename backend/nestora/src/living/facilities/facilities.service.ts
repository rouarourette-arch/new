import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ContributionActionType } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';
import {
  CreateFacilityDto,
  CreateInspectionDto,
  CreateReservationDto,
  ReportIssueDto,
  UpdateFacilityDto,
  UpdateReservationDto,
} from './dto/facilities.dto.js';

@Injectable()
export class FacilitiesService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  private recordActivity(workspaceId: string, userId: string, action: string, entityType: string, entityId: string) {
    return this.prisma.auditLog.create({ data: { action, entityType, entityId, userId, workspaceId } });
  }

  private async assertHouseholdMember(householdId: string, userId: string, ownerOnly = false) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: householdId } },
      include: { role: true, workspace: { select: { household: { select: { workspaceId: true } } } } },
    });
    if (!membership || membership.status !== 'ACTIVE' || membership.workspace?.household?.workspaceId !== householdId) {
      throw new ForbiddenException('An active Living household membership is required.');
    }
    if (ownerOnly && membership.role.name !== 'OWNER') throw new ForbiddenException('Only the household OWNER may manage shared facilities.');
    if (!ownerOnly && !['OWNER', 'ROOMMATE'].includes(membership.role.name)) {
      throw new ForbiddenException('Only household OWNER and ROOMMATE members may use shared facilities.');
    }
    return membership.role.name;
  }

  // -------------------------------------------------------------
  // Facilities CRUD
  // -------------------------------------------------------------

  async create(householdId: string, userId: string, dto: CreateFacilityDto) {
    await this.assertHouseholdMember(householdId, userId, true);
    const facility = await this.prisma.facility.create({
      data: {
        householdId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        location: dto.location.trim(),
        hours: dto.hours?.trim() || null,
        equipment: dto.equipment?.trim() || null,
        guidelines: dto.guidelines?.trim() || null,
        status: dto.status?.trim() || 'AVAILABLE',
      },
      include: {
        inspections: { orderBy: { inspectionDate: 'desc' }, take: 3 },
        issues: { where: { status: { not: 'RESOLVED' } } },
        reservations: {
          where: { endTime: { gte: new Date() }, status: 'CONFIRMED' },
          orderBy: { startTime: 'asc' },
          include: { reserver: { select: { id: true, fullName: true, avatar: true } } },
        },
      },
    });
    await this.recordActivity(householdId, userId, 'FACILITY_CREATED', 'FACILITY', facility.id);
    return facility;
  }

  async findAll(householdId: string, userId: string) {
    await this.assertHouseholdMember(householdId, userId);
    return this.prisma.facility.findMany({
      where: { householdId, isActive: true },
      orderBy: { name: 'asc' },
      include: {
        inspections: {
          orderBy: { inspectionDate: 'desc' },
          take: 5,
          include: { inspector: { select: { id: true, fullName: true } } },
        },
        issues: {
          orderBy: { createdAt: 'desc' },
          include: { reporter: { select: { id: true, fullName: true } } },
        },
        reservations: {
          where: { endTime: { gte: new Date() }, status: 'CONFIRMED' },
          orderBy: { startTime: 'asc' },
          include: { reserver: { select: { id: true, fullName: true, avatar: true } } },
        },
      },
    });
  }

  async findOne(householdId: string, id: string, userId: string) {
    await this.assertHouseholdMember(householdId, userId);
    const facility = await this.prisma.facility.findFirst({
      where: { id, householdId },
      include: {
        inspections: {
          orderBy: { inspectionDate: 'desc' },
          include: { inspector: { select: { id: true, fullName: true } } },
        },
        issues: {
          orderBy: { createdAt: 'desc' },
          include: { reporter: { select: { id: true, fullName: true } } },
        },
        reservations: {
          orderBy: { startTime: 'desc' },
          include: { reserver: { select: { id: true, fullName: true, avatar: true } } },
        },
      },
    });

    if (!facility) {
      throw new NotFoundException(`Facility ${id} not found in this household`);
    }

    return facility;
  }

  async update(householdId: string, id: string, userId: string, dto: UpdateFacilityDto) {
    await this.assertHouseholdMember(householdId, userId, true);
    await this.findOne(householdId, id, userId);

    const facility = await this.prisma.facility.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
        ...(dto.location !== undefined && { location: dto.location.trim() }),
        ...(dto.hours !== undefined && { hours: dto.hours.trim() }),
        ...(dto.equipment !== undefined && { equipment: dto.equipment.trim() }),
        ...(dto.guidelines !== undefined && { guidelines: dto.guidelines.trim() }),
        ...(dto.status !== undefined && { status: dto.status.trim() }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      include: {
        inspections: { orderBy: { inspectionDate: 'desc' }, take: 5 },
        issues: true,
        reservations: { where: { endTime: { gte: new Date() } } },
      },
    });
    await this.recordActivity(householdId, userId, 'FACILITY_UPDATED', 'FACILITY', id);
    return facility;
  }

  async delete(householdId: string, id: string, userId: string) {
    await this.assertHouseholdMember(householdId, userId, true);
    await this.findOne(householdId, id, userId);
    await this.prisma.facility.update({ where: { id }, data: { isActive: false, status: 'UNAVAILABLE' } });
    await this.recordActivity(householdId, userId, 'FACILITY_ARCHIVED', 'FACILITY', id);
    return { success: true, message: `Facility ${id} archived` };
  }

  // -------------------------------------------------------------
  // Equipment Inspections
  // -------------------------------------------------------------

  async recordInspection(householdId: string, facilityId: string, inspectorId: string, dto: CreateInspectionDto) {
    await this.findOne(householdId, facilityId, inspectorId);

    const inspection = await this.prisma.equipmentInspection.create({
      data: {
        facilityId,
        inspectorId,
        status: dto.status.trim().toUpperCase(),
        notes: dto.notes?.trim() || null,
      },
      include: {
        inspector: { select: { id: true, fullName: true } },
      },
    });

    await this.recordActivity(householdId, inspectorId, 'FACILITY_INSPECTION_RECORDED', 'EQUIPMENT_INSPECTION', inspection.id);
    await this.pointsService.awardContribution({
      householdId,
      userId: inspectorId,
      actionType: ContributionActionType.FACILITY_INSPECTION_RECORDED,
      entityType: 'EQUIPMENT_INSPECTION',
      entityId: inspection.id,
      idempotencyKey: `FACILITY_INSPECTION:${inspection.id}`,
    });

    return inspection;
  }

  // -------------------------------------------------------------
  // Facility Issues
  // -------------------------------------------------------------

  async reportIssue(householdId: string, facilityId: string, reporterId: string, dto: ReportIssueDto) {
    await this.findOne(householdId, facilityId, reporterId);

    const issue = await this.prisma.facilityIssue.create({
      data: {
        facilityId,
        reporterId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        status: 'REPORTED',
      },
      include: {
        reporter: { select: { id: true, fullName: true } },
      },
    });

    await this.recordActivity(householdId, reporterId, 'FACILITY_ISSUE_REPORTED', 'FACILITY_ISSUE', issue.id);

    return issue;
  }

  // -------------------------------------------------------------
  // Facility Reservations (Conflict Prevention)
  // -------------------------------------------------------------

  async createReservation(householdId: string, facilityId: string, reserverId: string, dto: CreateReservationDto) {
    const facility = await this.findOne(householdId, facilityId, reserverId);
    if (!facility.isActive || facility.status.toUpperCase() !== 'AVAILABLE') {
      throw new BadRequestException('This facility is not currently available for reservations.');
    }

    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
      throw new BadRequestException('Reservation end time must be after start time');
    }

    // Check for conflicting reservations
    const conflict = await this.prisma.facilityReservation.findFirst({
      where: {
        facilityId,
        status: 'CONFIRMED',
        AND: [
          { startTime: { lt: end } },
          { endTime: { gt: start } },
        ],
      },
    });

    if (conflict) {
      throw new BadRequestException('This facility is already reserved during the requested time window');
    }

    const reservation = await this.prisma.facilityReservation.create({
      data: {
        facilityId,
        reserverId,
        title: dto.title.trim(),
        startTime: start,
        endTime: end,
        notes: dto.notes?.trim() || null,
        status: 'CONFIRMED',
      },
      include: {
        reserver: { select: { id: true, fullName: true, avatar: true } },
        facility: { select: { id: true, name: true, location: true } },
      },
    });
    await this.recordActivity(householdId, reserverId, 'FACILITY_RESERVATION_CREATED', 'FACILITY_RESERVATION', reservation.id);
    return reservation;
  }

  async findAllReservations(householdId: string, userId: string, facilityId?: string) {
    await this.assertHouseholdMember(householdId, userId);
    return this.prisma.facilityReservation.findMany({
      where: {
        facility: { householdId },
        ...(facilityId && { facilityId }),
      },
      orderBy: { startTime: 'desc' },
      include: {
        reserver: { select: { id: true, fullName: true, avatar: true } },
        facility: { select: { id: true, name: true, location: true } },
      },
    });
  }

  async updateReservation(householdId: string, facilityId: string, reservationId: string, userId: string, dto: UpdateReservationDto) {
    const role = await this.assertHouseholdMember(householdId, userId);
    const reservation = await this.prisma.facilityReservation.findFirst({
      where: { id: reservationId, facilityId, facility: { householdId } },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation ${reservationId} not found`);
    }
    if (role !== 'OWNER' && reservation.reserverId !== userId) throw new ForbiddenException('You may only update your own facility reservations.');
    if (dto.status !== undefined && dto.status !== 'CANCELLED') throw new BadRequestException('Reservations may only be cancelled, not reopened through this endpoint.');
    if (reservation.status !== 'CONFIRMED') throw new BadRequestException('Only confirmed reservations may be updated.');

    const start = dto.startTime ? new Date(dto.startTime) : reservation.startTime;
    const end = dto.endTime ? new Date(dto.endTime) : reservation.endTime;

    if (start >= end) {
      throw new BadRequestException('Reservation end time must be after start time');
    }

    if (dto.startTime || dto.endTime) {
      const conflict = await this.prisma.facilityReservation.findFirst({
        where: {
          facilityId,
          id: { not: reservationId },
          status: 'CONFIRMED',
          AND: [
            { startTime: { lt: end } },
            { endTime: { gt: start } },
          ],
        },
      });

      if (conflict) {
        throw new BadRequestException('Another reservation conflicts with the updated time slot');
      }
    }

    const updated = await this.prisma.facilityReservation.update({
      where: { id: reservationId },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.startTime !== undefined && { startTime: start }),
        ...(dto.endTime !== undefined && { endTime: end }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.notes !== undefined && { notes: dto.notes.trim() }),
      },
      include: {
        reserver: { select: { id: true, fullName: true, avatar: true } },
        facility: { select: { id: true, name: true, location: true } },
      },
    });
    await this.recordActivity(householdId, userId, dto.status === 'CANCELLED' ? 'FACILITY_RESERVATION_CANCELLED' : 'FACILITY_RESERVATION_UPDATED', 'FACILITY_RESERVATION', reservationId);
    return updated;
  }

  async deleteReservation(householdId: string, facilityId: string, reservationId: string, userId: string) {
    const role = await this.assertHouseholdMember(householdId, userId);
    const reservation = await this.prisma.facilityReservation.findFirst({
      where: { id: reservationId, facilityId, facility: { householdId } },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation ${reservationId} not found`);
    }
    if (role !== 'OWNER' && reservation.reserverId !== userId) throw new ForbiddenException('You may only cancel your own facility reservations.');
    if (reservation.status !== 'CONFIRMED') throw new BadRequestException('Only confirmed reservations may be cancelled.');
    await this.prisma.facilityReservation.update({ where: { id: reservationId }, data: { status: 'CANCELLED' } });
    await this.recordActivity(householdId, userId, 'FACILITY_RESERVATION_CANCELLED', 'FACILITY_RESERVATION', reservationId);
    return { success: true, message: `Reservation ${reservationId} cancelled` };
  }
}
