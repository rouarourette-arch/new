import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Nestora Buildings (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let ownerToken: string;
  let ownerUser: any;

  let residentToken: string;
  let residentUser: any;

  let coOwnerToken: string;
  let coOwnerUser: any;

  let buildingId: string;
  let apt101Id: string;
  let apt102Id: string;
  let expenseId: string;
  let contribution101Id: string;
  let requestId: string;
  let providerId: string;
  let interventionId: string;
  let announcementId: string;
  let documentId: string;
  let meetingId: string;
  let voteId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    // 1. Register Building Owner / Syndic Manager
    const res1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Syndic Manager',
        email: `syndic_${Date.now()}@example.com`,
        password: 'Password123!',
        onboardingJourney: 'OWNER',
      })
      .expect(201);
    ownerToken = res1.body.accessToken;
    ownerUser = res1.body.user;

    // 2. Register Building Resident
    const res2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Apartment Resident',
        email: `resident_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    residentToken = res2.body.accessToken;
    residentUser = res2.body.user;

    // 2b. Register Co-Owner
    const res2b = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Apartment Co-Owner',
        email: `coowner_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    coOwnerToken = res2b.body.accessToken;
    coOwnerUser = res2b.body.user;

    // 3. Create Building Workspace
    const wsRes = await request(app.getHttpServer())
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Residence Les Palmiers',
        type: 'BUILDING',
        address: '15 Avenue Habib Bourguiba',
        city: 'Tunis',
        numberOfFloors: 5,
      })
      .expect(201);
    buildingId = wsRes.body.workspace.id;

    // 4. Invite Resident to Building Workspace as RESIDENT
    const residentRole = await prisma.role.findFirst({
      where: { name: 'RESIDENT', workspaceId: null },
    });

    const invRes = await request(app.getHttpServer())
      .post(`/api/workspaces/${buildingId}/invitations`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        email: residentUser.email,
        roleId: residentRole?.id,
      })
      .expect(201);

    const token = invRes.body.invitation.token;
    await request(app.getHttpServer())
      .post(`/api/invitations/${token}/accept`)
      .set('Authorization', `Bearer ${residentToken}`)
      .expect(200);

    const invRes2 = await request(app.getHttpServer())
      .post(`/api/workspaces/${buildingId}/invitations`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        email: coOwnerUser.email,
        roleId: residentRole?.id,
      })
      .expect(201);

    const token2 = invRes2.body.invitation.token;
    await request(app.getHttpServer())
      .post(`/api/invitations/${token2}/accept`)
      .set('Authorization', `Bearer ${coOwnerToken}`)
      .expect(200);
  });

  afterAll(async () => {
    try {
      if (buildingId) {
        await prisma.auditLog.deleteMany({ where: { workspaceId: buildingId } });
        await prisma.workspace.deleteMany({ where: { id: buildingId } });
      }
      const userIds = [ownerUser?.id, residentUser?.id, coOwnerUser?.id].filter(Boolean);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } catch (e) {
      // Ignore cleanup cascade warnings
    }
    if (app) {
      await app.close();
    }
  });

  // -------------------------------------------------------------
  // 1. Building Info Management (B-US01)
  // -------------------------------------------------------------
  describe('Building Details (B-US01)', () => {
    it('GET /api/buildings/:workspaceId - gets building operational overview', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.building.name).toBe('Residence Les Palmiers');
      expect(res.body.building.city).toBe('Tunis');
      expect(res.body.building.numberOfFloors).toBe(5);
    });

    it('PATCH /api/buildings/:workspaceId - updates building details', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/buildings/${buildingId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          numberOfFloors: 6,
          city: 'Tunis Centre',
        })
        .expect(200);

      expect(res.body.building.numberOfFloors).toBe(6);
      expect(res.body.building.city).toBe('Tunis Centre');
    });
  });

  // -------------------------------------------------------------
  // 2. Apartments Management (B-US02, B-US03)
  // -------------------------------------------------------------
  describe('Apartments Management (B-US02, B-US03)', () => {
    it('POST /api/buildings/:workspaceId/apartments - creates apartments', async () => {
      const apt1 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          number: 'A101',
          floor: 1,
          area: 120.0,
          description: '3 bedrooms, sea view',
        })
        .expect(201);

      apt101Id = apt1.body.apartment.id;
      expect(apt1.body.apartment.number).toBe('A101');

      const apt2 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          number: 'A102',
          floor: 1,
          area: 80.0,
          description: '2 bedrooms, garden view',
        })
        .expect(201);

      apt102Id = apt2.body.apartment.id;
      expect(apt2.body.apartment.number).toBe('A102');
    });

    it('POST /api/buildings/:workspaceId/apartments - prevents duplicate numbers', async () => {
      await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          number: 'A101',
          floor: 1,
          area: 100.0,
        })
        .expect(409);
    });

    it('GET /api/buildings/:workspaceId/apartments - lists apartments', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.apartments.length).toBe(2);
      expect(res.body.apartments[0].number).toBe('A101');
    });

    let coOwnerOwnershipId: string;
    let apt103Id: string;

    it('POST /api/buildings/:workspaceId/apartments/:id/ownerships - assigns a valid single owner (100%)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt101Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          userId: residentUser.id,
          ownershipPercentage: 100,
        })
        .expect(201);

      expect(res.body.ownership.apartmentId).toBe(apt101Id);
      expect(res.body.ownership.userId).toBe(residentUser.id);
      expect(Number(res.body.ownership.ownershipPercentage)).toBe(100.0);
    });

    it('POST /api/buildings/:workspaceId/apartments/:id/ownerships - supports multiple owners totaling exactly 100%', async () => {
      // 1. Assign 60% of Apt 102 to ownerUser
      const res1 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          userId: ownerUser.id,
          ownershipPercentage: 60,
        })
        .expect(201);
      expect(Number(res1.body.ownership.ownershipPercentage)).toBe(60.0);

      // 2. Assign 40% of Apt 102 to coOwnerUser (Total = 100%)
      const res2 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          userId: coOwnerUser.id,
          ownershipPercentage: 40,
        })
        .expect(201);
      coOwnerOwnershipId = res2.body.ownership.id;
      expect(Number(res2.body.ownership.ownershipPercentage)).toBe(40.0);
    });

    it('POST /api/buildings/:workspaceId/apartments/:id/ownerships - rejects assignment exceeding 100% active ownership', async () => {
      // Apt 102 already has 60% + 40% = 100%. Attempting to assign 10% more must fail.
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          userId: residentUser.id,
          ownershipPercentage: 10,
        })
        .expect(400);

      expect(res.body.message).toContain('Total active ownership percentage cannot exceed 100%');
    });

    it('PATCH /api/buildings/:workspaceId/apartments/:id/ownerships/:ownershipId - historical records do not count toward active total', async () => {
      // Close coOwnerUser's 40% share on Apt 102 by setting an endDate (historical)
      await request(app.getHttpServer())
        .patch(
          `/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships/${coOwnerOwnershipId}`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          endDate: '2026-03-01',
        })
        .expect(200);

      // Active sum on Apt 102 is now 60%. Assigning 40% to ownerUser must now succeed!
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          userId: ownerUser.id,
          ownershipPercentage: 40,
        })
        .expect(201);

      expect(Number(res.body.ownership.ownershipPercentage)).toBe(40.0);
    });

    it('POST /api/buildings/:workspaceId/apartments/:id/ownerships - serializes concurrent assignments preventing >100% total', async () => {
      // Create Apt 103 for concurrency testing
      const apt3 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          number: 'A103',
          floor: 2,
          area: 95.0,
        })
        .expect(201);
      apt103Id = apt3.body.apartment.id;

      // Two concurrent requests attempting 60% each on Apt 103
      const [resA, resB] = await Promise.all([
        request(app.getHttpServer())
          .post(`/api/buildings/${buildingId}/apartments/${apt103Id}/ownerships`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ userId: residentUser.id, ownershipPercentage: 60 }),
        request(app.getHttpServer())
          .post(`/api/buildings/${buildingId}/apartments/${apt103Id}/ownerships`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ userId: coOwnerUser.id, ownershipPercentage: 60 }),
      ]);

      const statuses = [resA.status, resB.status];
      // Exactly one must succeed (201) and the other must be rejected (400)
      expect(statuses).toContain(201);
      expect(statuses).toContain(400);

      // Verify active ownership in DB is exactly 60%, never 120%
      const aptDetails = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/apartments/${apt103Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      const activeOwnerships = aptDetails.body.apartment.ownerships.filter(
        (o: any) => o.endDate === null,
      );
      expect(activeOwnerships.length).toBe(1);
      expect(Number(activeOwnerships[0].ownershipPercentage)).toBe(60.0);

      // Clean up temporary test apartment A103 so building has exactly A101 (120m²) and A102 (80m²)
      await prisma.auditLog.deleteMany({ where: { entityId: apt103Id } });
      await prisma.apartmentOwnership.deleteMany({ where: { apartmentId: apt103Id } });
      await prisma.apartment.delete({ where: { id: apt103Id } });
    });

    it('POST /api/buildings/:workspaceId/apartments/:id/residencies - assigns primary residency', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt101Id}/residencies`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          userId: residentUser.id,
          isPrimary: true,
        })
        .expect(201);

      expect(res.body.residency.isPrimary).toBe(true);
    });
  });

  // -------------------------------------------------------------
  // 3. Building Expenses & Contribution Allocation (B-US04, B-US05, B-US06)
  // -------------------------------------------------------------
  describe('Building Expenses & Contribution Allocation (B-US04, B-US05, B-US06)', () => {
    it('POST /api/buildings/:workspaceId/expenses - creates expense and allocates by area prorata', async () => {
      // Total area = 120 (A101, 60%) + 80 (A102, 40%) = 200m²
      // Total amount = 500.00 DT
      // Expected shares: A101 = 300.00 DT, A102 = 200.00 DT
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/expenses`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Elevator Monthly Maintenance',
          amount: 500.0,
          category: 'MAINTENANCE',
          expenseDate: '2026-03-01',
          allocationMethod: 'AREA_PRORATA',
        })
        .expect(201);

      expenseId = res.body.expense.id;
      expect(res.body.expense.title).toBe('Elevator Monthly Maintenance');
      expect(res.body.expense.contributions.length).toBe(2);

      const c101 = res.body.expense.contributions.find(
        (c: any) => c.apartmentId === apt101Id,
      );
      const c102 = res.body.expense.contributions.find(
        (c: any) => c.apartmentId === apt102Id,
      );

      contribution101Id = c101.id;
      expect(Number(c101.amount)).toBe(300.0);
      expect(Number(c102.amount)).toBe(200.0);
      expect(c101.status).toBe('UNPAID');
    });

    it('GET /api/buildings/:workspaceId/contributions/my-units - resident queries their own unit dues (B-US06)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/contributions/my-units`)
        .set('Authorization', `Bearer ${residentToken}`)
        .expect(200);

      expect(res.body.contributions.length).toBe(1);
      expect(res.body.contributions[0].apartmentId).toBe(apt101Id);
      expect(Number(res.body.contributions[0].amount)).toBe(300.0);
    });
  });

  // -------------------------------------------------------------
  // 4. Building Payments (B-US07)
  // -------------------------------------------------------------
  describe('Building Payments (B-US07)', () => {
    it('POST /api/buildings/:workspaceId/contributions/:id/payments - records partial payment', async () => {
      const res = await request(app.getHttpServer())
        .post(
          `/api/buildings/${buildingId}/contributions/${contribution101Id}/payments`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          amount: 100.0,
          paymentDate: '2026-03-05',
          method: 'BANK_TRANSFER',
          proofUrl: 'https://storage.nestora.app/proofs/pay-101.pdf',
        })
        .expect(201);

      expect(Number(res.body.payment.amount)).toBe(100.0);
      expect(Number(res.body.contribution.paidAmount)).toBe(100.0);
      expect(Number(res.body.contribution.remainingAmount)).toBe(200.0);
      expect(res.body.contribution.status).toBe('PARTIALLY_PAID');
    });

    it('POST .../payments - rejects overpayment above remaining balance', async () => {
      await request(app.getHttpServer())
        .post(
          `/api/buildings/${buildingId}/contributions/${contribution101Id}/payments`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          amount: 250.0, // Remaining is 200.0
          paymentDate: '2026-03-06',
          method: 'CASH',
        })
        .expect(400);
    });

    it('POST .../payments - records remaining payment and transitions status to PAID', async () => {
      const res = await request(app.getHttpServer())
        .post(
          `/api/buildings/${buildingId}/contributions/${contribution101Id}/payments`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          amount: 200.0,
          paymentDate: '2026-03-06',
          method: 'CASH',
        })
        .expect(201);

      expect(Number(res.body.contribution.paidAmount)).toBe(300.0);
      expect(Number(res.body.contribution.remainingAmount)).toBe(0.0);
      expect(res.body.contribution.status).toBe('PAID');
    });

    it('GET /api/buildings/:workspaceId/payments - lists all payments recorded', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/payments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.payments.length).toBe(2);
    });
  });

  // -------------------------------------------------------------
  // 5. Maintenance & Interventions (B-US08, B-US09, B-US10)
  // -------------------------------------------------------------
  describe('Maintenance & Interventions (B-US08, B-US09, B-US10)', () => {
    it('POST /api/buildings/:workspaceId/maintenance-requests - resident submits request', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/maintenance-requests`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({
          title: 'Entrance door lock damaged',
          description: 'Key gets stuck in cylinder',
          category: 'LOCKSMITH',
          priority: 'MEDIUM',
          apartmentId: apt101Id,
        })
        .expect(201);

      requestId = res.body.request.id;
      expect(res.body.request.status).toBe('PENDING');
    });

    it('PATCH /api/buildings/:workspaceId/maintenance-requests/:id/review - manager reviews request', async () => {
      const res = await request(app.getHttpServer())
        .patch(
          `/api/buildings/${buildingId}/maintenance-requests/${requestId}/review`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          status: 'ACCEPTED',
          notes: 'Approved for intervention',
        })
        .expect(200);

      expect(res.body.request.status).toBe('ACCEPTED');
    });

    it('POST /api/buildings/:workspaceId/service-providers - registers service provider', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/service-providers`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          companyName: 'Serrurerie Express SARL',
          contactName: 'Nabil Trabelsi',
          phone: '+216 71 888 999',
          email: 'contact@serrurerie-express.tn',
        })
        .expect(201);

      providerId = res.body.provider.id;
      expect(res.body.provider.companyName).toBe('Serrurerie Express SARL');
    });

    it('POST /api/buildings/:workspaceId/interventions - creates intervention assigned to provider', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/interventions`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          maintenanceRequestId: requestId,
          serviceProviderId: providerId,
          instructions: 'Replace standard cylinder with high-security lock',
          plannedDate: '2026-03-12',
        })
        .expect(201);

      interventionId = res.body.intervention.id;
      expect(res.body.intervention.status).toBe('SCHEDULED');
    });

    it('GET /api/buildings/:workspaceId/interventions - allows OWNER and RESIDENT readers', async () => {
      for (const token of [ownerToken, residentToken]) {
        const res = await request(app.getHttpServer())
          .get(`/api/buildings/${buildingId}/interventions`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        expect(res.body.interventions.some((item: { id: string }) => item.id === interventionId)).toBe(true);
      }
    });

    it('PATCH /api/buildings/:workspaceId/interventions/:id - completes intervention', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/buildings/${buildingId}/interventions/${interventionId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          status: 'COMPLETED',
          progress: 100,
        })
        .expect(200);

      expect(res.body.intervention.status).toBe('COMPLETED');
      expect(res.body.intervention.progress).toBe(100);
    });
  });

  // -------------------------------------------------------------
  // 6. Announcements (B-US11)
  // -------------------------------------------------------------
  describe('Announcements (B-US11)', () => {
    it('POST /api/buildings/:workspaceId/announcements - publishes announcement', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/announcements`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'General Assembly Meeting Notice',
          content: 'The annual assembly will be held on April 20th.',
        })
        .expect(201);

      announcementId = res.body.announcement.id;
      expect(res.body.announcement.title).toBe('General Assembly Meeting Notice');
    });

    it('GET /api/buildings/:workspaceId/announcements - resident reads announcements', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/announcements`)
        .set('Authorization', `Bearer ${residentToken}`)
        .expect(200);

      expect(res.body.announcements.length).toBeGreaterThanOrEqual(1);
    });
  });

  // -------------------------------------------------------------
  // 7. Documents (B-US12)
  // -------------------------------------------------------------
  describe('Building Documents (B-US12)', () => {
    it('POST /api/buildings/:workspaceId/documents - uploads document metadata', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/documents`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Copropriete Internal Regulations',
          fileUrl: 'https://storage.nestora.app/docs/reglement.pdf',
          category: 'REGULATION',
        })
        .expect(201);

      documentId = res.body.document.id;
      expect(res.body.document.category).toBe('REGULATION');
    });

    it('GET /api/buildings/:workspaceId/documents - lists building documents', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/documents`)
        .set('Authorization', `Bearer ${residentToken}`)
        .expect(200);

      expect(res.body.documents.length).toBeGreaterThanOrEqual(1);
    });
  });

  // -------------------------------------------------------------
  // 8. Financial Reporting (B-US13)
  // -------------------------------------------------------------
  describe('Financial Reporting (B-US13)', () => {
    it('GET /api/buildings/:workspaceId/reports/financial - aggregates financial status', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/reports/financial`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      const report = res.body.report;
      expect(report.summary.totalExpenses).toBe(500.0);
      expect(report.summary.totalBilled).toBe(500.0);
      expect(report.summary.totalCollected).toBe(300.0); // Apt 101 paid 300
      expect(report.summary.totalOutstanding).toBe(200.0); // Apt 102 unpaid 200
      expect(report.summary.collectionRate).toBe(60.0); // 300 / 500 = 60%
      expect(report.unitBalances.length).toBe(2);
    });
  });

  // -------------------------------------------------------------
  // 9. Meetings & GA Voting (B-US14)
  // -------------------------------------------------------------
  describe('Meetings & GA Voting (B-US14)', () => {
    it('POST /api/buildings/:workspaceId/meetings - creates GA meeting', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/meetings`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Assemblée Générale Ordinaire 2026',
          meetingDate: '2026-04-20T18:00:00Z',
        })
        .expect(201);

      meetingId = res.body.meeting.id;
      expect(res.body.meeting.title).toBe('Assemblée Générale Ordinaire 2026');
    });

    it('POST /api/buildings/:workspaceId/meetings/:id/votes - creates vote resolution', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/meetings/${meetingId}/votes`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Résolution 1: Renouvellement du contrat ascenseur',
          startDate: '2026-01-01T00:00:00Z',
          endDate: '2026-12-31T23:59:59Z',
        })
        .expect(201);

      voteId = res.body.vote.id;
      expect(res.body.vote.title).toBe(
        'Résolution 1: Renouvellement du contrat ascenseur',
      );
    });

    it('POST /api/buildings/:workspaceId/votes/:id/respond - resident casts ballot', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/votes/${voteId}/respond`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({
          choice: 'FOR',
        })
        .expect(201);

      expect(res.body.choice).toBe('FOR');
    });

    it('POST /api/buildings/:workspaceId/votes/:id/respond - prevents duplicate votes', async () => {
      await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/votes/${voteId}/respond`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({
          choice: 'AGAINST',
        })
        .expect(409);
    });

    it('GET /api/buildings/:workspaceId/votes/:id/results - returns tabulated vote results', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/votes/${voteId}/results`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.results.totalVotes).toBe(1);
      expect(res.body.results.for.count).toBe(1);
      expect(res.body.results.for.percentage).toBe(100);
      expect(res.body.results.isApproved).toBe(true);
    });
  });
});
