import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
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
  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------
  // Facilities CRUD
  // -------------------------------------------------------------

  async create(householdId: string, dto: CreateFacilityDto) {
    return this.prisma.facility.create({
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
  }

  async findAll(householdId: string) {
    return this.prisma.facility.findMany({
      where: { householdId },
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

  async findOne(householdId: string, id: string) {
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

  async update(householdId: string, id: string, dto: UpdateFacilityDto) {
    await this.findOne(householdId, id);

    return this.prisma.facility.update({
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
  }

  async delete(householdId: string, id: string) {
    await this.findOne(householdId, id);
    await this.prisma.facility.delete({ where: { id } });
    return { success: true, message: `Facility ${id} deleted` };
  }

  // -------------------------------------------------------------
  // Equipment Inspections
  // -------------------------------------------------------------

  async recordInspection(householdId: string, facilityId: string, inspectorId: string, dto: CreateInspectionDto) {
    await this.findOne(householdId, facilityId);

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

    return inspection;
  }

  // -------------------------------------------------------------
  // Facility Issues
  // -------------------------------------------------------------

  async reportIssue(householdId: string, facilityId: string, reporterId: string, dto: ReportIssueDto) {
    await this.findOne(householdId, facilityId);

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

    return issue;
  }

  // -------------------------------------------------------------
  // Facility Reservations (Conflict Prevention)
  // -------------------------------------------------------------

  async createReservation(householdId: string, facilityId: string, reserverId: string, dto: CreateReservationDto) {
    await this.findOne(householdId, facilityId);

    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (start >= end) {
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

    return this.prisma.facilityReservation.create({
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
  }

  async findAllReservations(householdId: string, facilityId?: string) {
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

  async updateReservation(householdId: string, facilityId: string, reservationId: string, dto: UpdateReservationDto) {
    const reservation = await this.prisma.facilityReservation.findFirst({
      where: { id: reservationId, facilityId, facility: { householdId } },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation ${reservationId} not found`);
    }

    const start = dto.startTime ? new Date(dto.startTime) : reservation.startTime;
    const end = dto.endTime ? new Date(dto.endTime) : reservation.endTime;

    if (start >= end) {
      throw new BadRequestException('Reservation end time must be after start time');
    }

    if ((dto.startTime || dto.endTime) && (dto.status !== 'CANCELLED' && reservation.status === 'CONFIRMED')) {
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

    return this.prisma.facilityReservation.update({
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
  }

  async deleteReservation(householdId: string, facilityId: string, reservationId: string) {
    const reservation = await this.prisma.facilityReservation.findFirst({
      where: { id: reservationId, facilityId, facility: { householdId } },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation ${reservationId} not found`);
    }

    await this.prisma.facilityReservation.delete({ where: { id: reservationId } });
    return { success: true, message: `Reservation ${reservationId} deleted` };
  }
}
