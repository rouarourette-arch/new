import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ContributionStatus } from '../../../../generated/prisma/client.js';

@Injectable()
export class ContributionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * List all building contributions with optional status and apartment filters
   */
  async findAll(
    buildingId: string,
    filters?: { status?: ContributionStatus; apartmentId?: string },
  ) {
    const whereClause: any = {
      apartment: { buildingId },
    };

    if (filters?.status) {
      whereClause.status = filters.status;
    }

    if (filters?.apartmentId) {
      whereClause.apartmentId = filters.apartmentId;
    }

    return this.prisma.contribution.findMany({
      where: whereClause,
      include: {
        apartment: {
          select: {
            id: true,
            number: true,
            floor: true,
            area: true,
          },
        },
        expense: {
          select: {
            id: true,
            title: true,
            category: true,
            expenseDate: true,
          },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            paymentDate: true,
            method: true,
            proofUrl: true,
          },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { apartment: { number: 'asc' } }],
    });
  }

  /**
   * Property owner / resident unit contribution inquiry (B-US06)
   * Retrieves contributions for apartments the current user owns or inhabits
   */
  async findMyContributions(buildingId: string, userId: string) {
    // 1. Find all apartment IDs owned or occupied by user
    const [ownerships, residencies] = await Promise.all([
      this.prisma.apartmentOwnership.findMany({
        where: {
          userId,
          endDate: null,
          apartment: { buildingId },
        },
        select: { apartmentId: true },
      }),
      this.prisma.residency.findMany({
        where: {
          userId,
          endDate: null,
          apartment: { buildingId },
        },
        select: { apartmentId: true },
      }),
    ]);

    const apartmentIds = Array.from(
      new Set([
        ...ownerships.map((o) => o.apartmentId),
        ...residencies.map((r) => r.apartmentId),
      ]),
    );

    if (apartmentIds.length === 0) {
      return [];
    }

    return this.prisma.contribution.findMany({
      where: {
        apartmentId: { in: apartmentIds },
      },
      include: {
        apartment: {
          select: {
            id: true,
            number: true,
            floor: true,
            area: true,
          },
        },
        expense: {
          select: {
            id: true,
            title: true,
            category: true,
            expenseDate: true,
          },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            paymentDate: true,
            method: true,
            proofUrl: true,
          },
          orderBy: { paymentDate: 'desc' },
        },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  /**
   * Get single contribution detail
   */
  async findOne(buildingId: string, contributionId: string) {
    const contribution = await this.prisma.contribution.findFirst({
      where: {
        id: contributionId,
        apartment: { buildingId },
      },
      include: {
        apartment: {
          include: {
            ownerships: {
              where: { endDate: null },
              include: {
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
            residencies: {
              where: { endDate: null },
              include: {
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
          },
        },
        expense: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!contribution) {
      throw new NotFoundException(`Contribution ${contributionId} not found`);
    }

    return contribution;
  }
}

