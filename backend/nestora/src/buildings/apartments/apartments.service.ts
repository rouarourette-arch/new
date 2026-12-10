import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateApartmentDto, UpdateApartmentDto } from './dto/create-apartment.dto.js';
import { AssignOwnershipDto, UpdateOwnershipDto } from './dto/assign-ownership.dto.js';
import { AssignResidencyDto, UpdateResidencyDto } from './dto/assign-residency.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class ApartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertApartmentManagementAccess(buildingId: string, userId?: string) {
    if (!userId) throw new ForbiddenException('Only building owners and managers can access apartment management');
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: buildingId } },
      select: { status: true, role: { select: { name: true } } },
    });
    const role = membership?.role?.name?.toUpperCase();
    if (membership?.status !== 'ACTIVE' || !['OWNER', 'MANAGER'].includes(role ?? '')) {
      throw new ForbiddenException('Only building owners and managers can access apartment management');
    }
  }

  /**
   * Create a new apartment unit in the building
   */
  async create(buildingId: string, userId: string, dto: CreateApartmentDto) {
    await this.assertApartmentManagementAccess(buildingId, userId);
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
        ...(dto.monthlyRent != null ? { monthlyRent: new Prisma.Decimal(dto.monthlyRent.toFixed(2)) } : {}),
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
  async findAll(buildingId: string, userId?: string, role = '') {
    await this.assertApartmentManagementAccess(buildingId, userId);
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
        contributions: {
          where: { expense: { category: { in: ['MONTHLY DUES', 'Monthly Dues'] } } },
          select: { amount: true, expense: { select: { billingMonth: true, expenseDate: true } } },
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

    return apartments.map((apt) => {
      const canSeeFinancials = this.canSeeRent(role, apt.residencies.some((resident) => resident.user.id === userId));
      const dues = canSeeFinancials ? this.latestMonthlyDues(apt.contributions) : null;
      return {
        id: apt.id,
        number: apt.number,
        floor: apt.floor,
        area: apt.area,
        description: apt.description,
        currentOwners: apt.ownerships.map((o) => ({ id: o.id, user: o.user, startDate: o.startDate })),
        currentResidents: apt.residencies.map((r) => ({ id: r.id, user: r.user, isPrimary: r.isPrimary, startDate: r.startDate })),
        monthlyRent: canSeeFinancials ? apt.monthlyRent : null,
        currentMonthlyDues: dues?.amount ?? null,
        currentMonthlyDuesMonth: dues?.month ?? null,
        unpaidContributionsCount: apt._count.contributions,
        maintenanceRequestsCount: apt._count.maintenanceRequests,
      };
    });
  }

  /**
   * Get single apartment with full ownership and residency history
   */
  async findOne(buildingId: string, apartmentId: string, userId?: string, role = '') {
    await this.assertApartmentManagementAccess(buildingId, userId);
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

    const canSeeFinancials = this.canSeeRent(role, apartment.residencies.some((resident) => resident.userId === userId && resident.endDate === null));
    if (canSeeFinancials) return apartment;
    const { monthlyRent: _monthlyRent, contributions: _contributions, ...withoutPrivateFinancials } = apartment;
    return withoutPrivateFinancials;
  }

  private canSeeRent(role: string, isResident: boolean) {
    const normalizedRole = role.toUpperCase();
    return ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(normalizedRole) || (normalizedRole === 'RESIDENT' && isResident);
  }

  private latestMonthlyDues(contributions: Array<{ amount: Prisma.Decimal; expense: { billingMonth: string | null; expenseDate: Date } }>) {
    if (!contributions.length) return null;
    const dateOnlyMonth = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const contributionMonth = (item: (typeof contributions)[number]) => item.expense.billingMonth ?? dateOnlyMonth(item.expense.expenseDate);
    const billingMonth = contributions.map(contributionMonth).sort().at(-1);
    const amount = contributions
      .filter((item) => contributionMonth(item) === billingMonth)
      .reduce((sum, item) => sum.add(item.amount), new Prisma.Decimal(0));
    return { amount, month: billingMonth ?? null };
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
    await this.assertApartmentManagementAccess(buildingId, userId);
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
        ...(dto.monthlyRent !== undefined ? { monthlyRent: dto.monthlyRent === null ? null : new Prisma.Decimal(dto.monthlyRent.toFixed(2)) } : {}),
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
    await this.assertApartmentManagementAccess(buildingId, userId);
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

  /** Assign a title deed owner while preserving ownership history. */
  async assignOwnership(
    buildingId: string,
    apartmentId: string,
    operatorUserId: string,
    dto: AssignOwnershipDto,
  ) {
    await this.assertApartmentManagementAccess(buildingId, operatorUserId);
    // Verify target user is active and non-provider in building workspace
    const membership = await this.prisma.membership.findFirst({
      where: {
        workspaceId: buildingId,
        userId: dto.userId,
        status: 'ACTIVE',
        role: { name: { not: 'PROVIDER' } },
      },
    });

    if (!membership) {
      throw new BadRequestException(
        'Target user must be an active member of this building workspace',
      );
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const endDate = dto.endDate ? new Date(dto.endDate) : null;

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

      const ownership = await tx.apartmentOwnership.create({
        data: {
          apartmentId,
          userId: dto.userId,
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
   * Update or terminate an apartment title deed ownership record.
   */
  async updateOwnership(
    buildingId: string,
    apartmentId: string,
    ownershipId: string,
    operatorUserId: string,
    dto: UpdateOwnershipDto,
  ) {
    await this.assertApartmentManagementAccess(buildingId, operatorUserId);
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

      const updated = await tx.apartmentOwnership.update({
        where: { id: ownershipId },
        data: {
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
    await this.assertApartmentManagementAccess(buildingId, operatorUserId);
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
        role: { name: { not: 'PROVIDER' } },
      },
    });

    if (!membership) {
      throw new BadRequestException(
        'Target resident must be an active member of this building workspace',
      );
    }

    const residency = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
      const activeResidency = await tx.residency.findFirst({
        where: { apartmentId, endDate: null },
      });
      if (activeResidency) {
        throw new ConflictException('Apartment is already occupied');
      }
      return tx.residency.create({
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
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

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

  /**
   * Update or terminate an apartment residency record
   */
  async updateResidency(
    buildingId: string,
    apartmentId: string,
    residencyId: string,
    operatorUserId: string,
    dto: UpdateResidencyDto,
  ) {
    await this.assertApartmentManagementAccess(buildingId, operatorUserId);
    const apartment = await this.prisma.apartment.findFirst({
      where: { id: apartmentId, buildingId },
    });

    if (!apartment) {
      throw new NotFoundException(`Apartment ${apartmentId} not found in this building`);
    }

    const existing = await this.prisma.residency.findFirst({
      where: { id: residencyId, apartmentId },
    });

    if (!existing) {
      throw new NotFoundException(`Residency record ${residencyId} not found`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
      const result = await tx.residency.update({
        where: { id: residencyId },
        data: {
          ...(dto.isPrimary !== undefined ? { isPrimary: dto.isPrimary } : {}),
          ...(dto.endDate !== undefined
            ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
            : {}),
        },
        include: { user: { select: { id: true, fullName: true, email: true } } },
      });
      await tx.auditLog.create({ data: { action: 'APARTMENT_RESIDENCY_UPDATED', entityType: 'RESIDENCY', entityId: residencyId, userId: operatorUserId, workspaceId: buildingId } });
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return updated;
  }
}

