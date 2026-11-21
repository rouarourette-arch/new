import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateApartmentDto, UpdateApartmentDto } from './dto/create-apartment.dto.js';
import { AssignOwnershipDto, UpdateOwnershipDto } from './dto/assign-ownership.dto.js';
import { AssignResidencyDto } from './dto/assign-residency.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class ApartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new apartment unit in the building
   */
  async create(buildingId: string, userId: string, dto: CreateApartmentDto) {
    const existing = await this.prisma.apartment.findFirst({
      where: {
        buildingId,
        number: dto.number.trim().toUpperCase(),
      },
    });

    if (existing) {
      throw new ConflictException(
        `Apartment with number "${dto.number.trim().toUpperCase()}" already exists in this building`,
      );
    }

    const apartment = await this.prisma.apartment.create({
      data: {
        number: dto.number.trim().toUpperCase(),
        floor: dto.floor,
        area: new Prisma.Decimal(dto.area.toFixed(2)),
        description: dto.description?.trim() || null,
        buildingId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'APARTMENT_CREATED',
        entityType: 'APARTMENT',
        entityId: apartment.id,
        userId,
        workspaceId: buildingId,
      },
    });

    return apartment;
  }

  /**
   * List all apartments with current owners and primary residents
   */
  async findAll(buildingId: string) {
    const apartments = await this.prisma.apartment.findMany({
      where: { buildingId },
      include: {
        ownerships: {
          where: { endDate: null },
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true } },
          },
        },
        residencies: {
          where: { endDate: null },
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true } },
          },
        },
        _count: {
          select: {
            contributions: {
              where: { status: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
            },
            maintenanceRequests: true,
          },
        },
      },
      orderBy: [{ floor: 'asc' }, { number: 'asc' }],
    });

    return apartments.map((apt) => ({
      id: apt.id,
      number: apt.number,
      floor: apt.floor,
      area: apt.area,
      description: apt.description,
      currentOwners: apt.ownerships.map((o) => ({
        id: o.id,
        user: o.user,
        ownershipPercentage: o.ownershipPercentage,
        startDate: o.startDate,
      })),
      currentResidents: apt.residencies.map((r) => ({
        id: r.id,
        user: r.user,
        isPrimary: r.isPrimary,
        startDate: r.startDate,
      })),
      unpaidContributionsCount: apt._count.contributions,
      maintenanceRequestsCount: apt._count.maintenanceRequests,
    }));
  }

  /**
   * Get single apartment with full ownership and residency history
   */
  async findOne(buildingId: string, apartmentId: string) {
    const apartment = await this.prisma.apartment.findFirst({
      where: { id: apartmentId, buildingId },
      include: {
        ownerships: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true } },
          },
          orderBy: { startDate: 'desc' },
        },
        residencies: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true } },
          },
          orderBy: { startDate: 'desc' },
        },
        contributions: {
          include: {
            expense: { select: { title: true, category: true, expenseDate: true } },
          },
          orderBy: { dueDate: 'desc' },
        },
      },
    });

    if (!apartment) {
      throw new NotFoundException(`Apartment ${apartmentId} not found`);
    }

    return apartment;
  }

  /**
   * Update apartment details
   */
  async update(
    buildingId: string,
    apartmentId: string,
    userId: string,
    dto: UpdateApartmentDto,
  ) {
    const apartment = await this.prisma.apartment.findFirst({
      where: { id: apartmentId, buildingId },
    });

    if (!apartment) {
      throw new NotFoundException(`Apartment ${apartmentId} not found`);
    }

    if (dto.number) {
      const targetNumber = dto.number.trim().toUpperCase();
      if (targetNumber !== apartment.number) {
        const existing = await this.prisma.apartment.findFirst({
          where: {
            buildingId,
            number: targetNumber,
            id: { not: apartmentId },
          },
        });
        if (existing) {
          throw new ConflictException(
            `Apartment number "${targetNumber}" is already in use`,
          );
        }
      }
    }

    const updated = await this.prisma.apartment.update({
      where: { id: apartmentId },
      data: {
        ...(dto.number ? { number: dto.number.trim().toUpperCase() } : {}),
        ...(dto.floor !== undefined ? { floor: dto.floor } : {}),
        ...(dto.area !== undefined ? { area: new Prisma.Decimal(dto.area.toFixed(2)) } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'APARTMENT_UPDATED',
        entityType: 'APARTMENT',
        entityId: apartmentId,
        userId,
        workspaceId: buildingId,
      },
    });

    return updated;
  }

  /**
   * Delete apartment
   */
  async delete(buildingId: string, apartmentId: string, userId: string) {
    const apartment = await this.prisma.apartment.findFirst({
      where: { id: apartmentId, buildingId },
      include: {
        _count: {
          select: { contributions: true, maintenanceRequests: true },
        },
      },
    });

    if (!apartment) {
      throw new NotFoundException(`Apartment ${apartmentId} not found`);
    }

    if (apartment._count.contributions > 0) {
      throw new BadRequestException(
        'Cannot delete apartment with associated financial contributions records',
      );
    }

    await this.prisma.apartment.delete({
      where: { id: apartmentId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'APARTMENT_DELETED',
        entityType: 'APARTMENT',
        entityId: apartmentId,
        userId,
        workspaceId: buildingId,
      },
    });

    return { message: 'Apartment deleted successfully' };
  }

  /**
   * Assign apartment property ownership with strict concurrency-safe 100% capacity enforcement
   */
  async assignOwnership(
    buildingId: string,
    apartmentId: string,
    operatorUserId: string,
    dto: AssignOwnershipDto,
  ) {
    const percentage =
      dto.ownershipPercentage !== undefined
        ? Number(dto.ownershipPercentage)
        : 100.0;

    if (percentage <= 0 || percentage > 100) {
      throw new BadRequestException(
        'Ownership percentage must be between 0.01 and 100',
      );
    }

    // Verify target user is active in building workspace
    const membership = await this.prisma.membership.findFirst({
      where: {
        workspaceId: buildingId,
        userId: dto.userId,
        status: 'ACTIVE',
      },
    });

    if (!membership) {
      throw new BadRequestException(
        'Target user must be an active member of this building workspace',
      );
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const endDate = dto.endDate ? new Date(dto.endDate) : null;
    const isNewRecordActive = endDate === null;

    return this.prisma.$transaction(async (tx) => {
      // Row-level lock on the apartment row to serialize concurrent ownership assignments
      const lockedApartments: any[] = await tx.$queryRaw`
        SELECT id FROM apartments 
        WHERE id = ${apartmentId}::uuid AND "buildingId" = ${buildingId}::uuid 
        FOR UPDATE
      `;

      if (!lockedApartments || lockedApartments.length === 0) {
        throw new NotFoundException(
          `Apartment ${apartmentId} not found in this building`,
        );
      }

      // If assigning an active ownership, validate against existing active records
      if (isNewRecordActive) {
        const activeOwnerships = await tx.apartmentOwnership.findMany({
          where: {
            apartmentId,
            endDate: null,
          },
        });

        const currentActiveSum = activeOwnerships.reduce(
          (sum, o) => sum + Number(o.ownershipPercentage),
          0,
        );

        if (currentActiveSum + percentage > 100.0001) {
          throw new BadRequestException(
            `Total active ownership percentage cannot exceed 100%. Current active total: ${currentActiveSum.toFixed(2)}%, attempted to add: ${percentage.toFixed(2)}%`,
          );
        }
      }

      const ownership = await tx.apartmentOwnership.create({
        data: {
          apartmentId,
          userId: dto.userId,
          ownershipPercentage: new Prisma.Decimal(percentage.toFixed(2)),
          startDate,
          endDate,
        },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'APARTMENT_OWNERSHIP_ASSIGNED',
          entityType: 'APARTMENT_OWNERSHIP',
          entityId: ownership.id,
          userId: operatorUserId,
          workspaceId: buildingId,
        },
      });

      return ownership;
    });
  }

  /**
   * Update or terminate an apartment property ownership record with concurrency-safe percentage checks
   */
  async updateOwnership(
    buildingId: string,
    apartmentId: string,
    ownershipId: string,
    operatorUserId: string,
    dto: UpdateOwnershipDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const lockedApartments: any[] = await tx.$queryRaw`
        SELECT id FROM apartments 
        WHERE id = ${apartmentId}::uuid AND "buildingId" = ${buildingId}::uuid 
        FOR UPDATE
      `;

      if (!lockedApartments || lockedApartments.length === 0) {
        throw new NotFoundException(
          `Apartment ${apartmentId} not found in this building`,
        );
      }

      const existing = await tx.apartmentOwnership.findFirst({
        where: { id: ownershipId, apartmentId },
      });

      if (!existing) {
        throw new NotFoundException(
          `Ownership record ${ownershipId} not found`,
        );
      }

      const targetEndDate =
        dto.endDate !== undefined
          ? dto.endDate
            ? new Date(dto.endDate)
            : null
          : existing.endDate;

      const targetPercentage =
        dto.ownershipPercentage !== undefined
          ? Number(dto.ownershipPercentage)
          : Number(existing.ownershipPercentage);

      if (targetPercentage <= 0 || targetPercentage > 100) {
        throw new BadRequestException(
          'Ownership percentage must be between 0.01 and 100',
        );
      }

      // If the updated record will be active, ensure sum of other active ownerships does not exceed 100%
      if (targetEndDate === null) {
        const otherActive = await tx.apartmentOwnership.findMany({
          where: {
            apartmentId,
            endDate: null,
            id: { not: ownershipId },
          },
        });

        const othersSum = otherActive.reduce(
          (sum, o) => sum + Number(o.ownershipPercentage),
          0,
        );

        if (othersSum + targetPercentage > 100.0001) {
          throw new BadRequestException(
            `Total active ownership percentage cannot exceed 100%. Other active total: ${othersSum.toFixed(2)}%, attempted: ${targetPercentage.toFixed(2)}%`,
          );
        }
      }

      const updated = await tx.apartmentOwnership.update({
        where: { id: ownershipId },
        data: {
          ownershipPercentage: new Prisma.Decimal(targetPercentage.toFixed(2)),
          endDate: targetEndDate,
        },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'APARTMENT_OWNERSHIP_UPDATED',
          entityType: 'APARTMENT_OWNERSHIP',
          entityId: ownershipId,
          userId: operatorUserId,
          workspaceId: buildingId,
        },
      });

      return updated;
    });
  }

  /**
   * Assign or update apartment resident occupancy
   */
  async assignResidency(
    buildingId: string,
    apartmentId: string,
    operatorUserId: string,
    dto: AssignResidencyDto,
  ) {
    const apartment = await this.prisma.apartment.findFirst({
      where: { id: apartmentId, buildingId },
    });

    if (!apartment) {
      throw new NotFoundException(`Apartment ${apartmentId} not found`);
    }

    const membership = await this.prisma.membership.findFirst({
      where: {
        workspaceId: buildingId,
        userId: dto.userId,
        status: 'ACTIVE',
      },
    });

    if (!membership) {
      throw new BadRequestException(
        'Target resident must be an active member of this building workspace',
      );
    }

    const residency = await this.prisma.residency.create({
      data: {
        apartmentId,
        userId: dto.userId,
        isPrimary: dto.isPrimary ?? true,
        startDate: dto.startDate ? new Date(dto.startDate) : new Date(),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'APARTMENT_RESIDENCY_ASSIGNED',
        entityType: 'RESIDENCY',
        entityId: residency.id,
        userId: operatorUserId,
        workspaceId: buildingId,
      },
    });

    return residency;
  }
}

