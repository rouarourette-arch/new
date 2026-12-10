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
    it('allows owner API access and denies resident apartment data and mutations', async () => {
      await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${residentToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${residentToken}`)
        .send({ number: 'DENIED', floor: 1, area: 80 })
        .expect(403);
    });

    it('POST /api/buildings/:workspaceId/apartments - creates apartments', async () => {
      const apt1 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          number: 'A101',
          floor: 1,
          area: 120.0,
          monthlyRent: 850.5,
          description: '3 bedrooms, sea view',
        })
        .expect(201);

      apt101Id = apt1.body.apartment.id;
      expect(apt1.body.apartment.number).toBe('A101');
      expect(Number(apt1.body.apartment.monthlyRent)).toBe(850.5);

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

    it('assigns a title deed owner and preserves ownership history without share percentages', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt101Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: residentUser.id })
        .expect(201);
      expect(res.body.ownership.apartmentId).toBe(apt101Id);
      expect(res.body.ownership.userId).toBe(residentUser.id);
      expect(res.body.ownership).not.toHaveProperty('ownershipPercentage');
    });

    it('supports multiple title deed owners and retains transfer history', async () => {
      const first = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`).send({ userId: ownerUser.id }).expect(201);
      const second = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`).send({ userId: coOwnerUser.id }).expect(201);
      coOwnerOwnershipId = second.body.ownership.id;
      expect(first.body.ownership.id).not.toBe(coOwnerOwnershipId);

      await request(app.getHttpServer())
        .patch(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships/${coOwnerOwnershipId}`)
        .set('Authorization', `Bearer ${ownerToken}`).send({ endDate: '2026-03-01' }).expect(200);
      const replacementOwner = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/ownerships`)
        .set('Authorization', `Bearer ${ownerToken}`).send({ userId: residentUser.id }).expect(201);
      expect(replacementOwner.body.ownership.id).toBeDefined();

      const details = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/apartments/${apt102Id}`)
        .set('Authorization', `Bearer ${ownerToken}`).expect(200);
      expect(details.body.apartment.ownerships).toHaveLength(3);
      expect(details.body.apartment).not.toHaveProperty('ownershipPercentage');
      expect(details.body.apartment.ownerships.find((record: any) => record.id === coOwnerOwnershipId).endDate).not.toBeNull();
    });

    it('serializes concurrent title deed assignments without losing ownership records', async () => {
      const apt3 = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ number: 'A103', floor: 2, area: 95.0 })
        .expect(201);
      apt103Id = apt3.body.apartment.id;
      const [resA, resB] = await Promise.all([
        request(app.getHttpServer()).post(`/api/buildings/${buildingId}/apartments/${apt103Id}/ownerships`).set('Authorization', `Bearer ${ownerToken}`).send({ userId: residentUser.id }),
        request(app.getHttpServer()).post(`/api/buildings/${buildingId}/apartments/${apt103Id}/ownerships`).set('Authorization', `Bearer ${ownerToken}`).send({ userId: coOwnerUser.id }),
      ]);
      expect([resA.status, resB.status]).toEqual([201, 201]);
      const details = await request(app.getHttpServer()).get(`/api/buildings/${buildingId}/apartments/${apt103Id}`).set('Authorization', `Bearer ${ownerToken}`).expect(200);
      expect(details.body.apartment.ownerships).toHaveLength(2);
      expect(details.body.apartment.ownerships.every((record: any) => !('ownershipPercentage' in record))).toBe(true);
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
          startDate: '2026-01-01',
        })
        .expect(201);

      expect(res.body.residency.isPrimary).toBe(true);

      const ownerResident = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments/${apt102Id}/residencies`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: ownerUser.id, isPrimary: true, startDate: '2026-01-01' })
        .expect(201);
      expect(ownerResident.body.residency.userId).toBe(ownerUser.id);
    });
  });

  // -------------------------------------------------------------
  // 3. Building Expenses & Contribution Allocation (B-US04, B-US05, B-US06)
  // -------------------------------------------------------------
  describe('Building Expenses & Contribution Allocation (B-US04, B-US05, B-US06)', () => {
    it('records shared costs and creates equal monthly dues for occupied apartments only', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/expenses`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Elevator Monthly Maintenance',
          amount: 500.0,
          category: 'MAINTENANCE',
          expenseDate: '2026-03-01',
        })
        .expect(201);

      expenseId = res.body.expense.id;
      expect(res.body.expense.title).toBe('Elevator Monthly Maintenance');
      expect(res.body.expense.contributions).toHaveLength(0);

      const generated = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/contributions/monthly-dues/generate?month=2026-03`)
        .set('Authorization', `Bearer ${ownerToken}`).expect(201);
      expect(generated.body.generated).toBe(true);
      expect(generated.body.expense.contributions).toHaveLength(2);
      const c101 = generated.body.expense.contributions.find((c: any) => c.apartmentId === apt101Id);
      const c102 = generated.body.expense.contributions.find((c: any) => c.apartmentId === apt102Id);
      contribution101Id = c101.id;
      expect(Number(c101.amount)).toBe(250.0);
      expect(Number(c102.amount)).toBe(250.0);
      expect(c101.status).toBe('UNPAID');

      // Simulate an already-finalized legacy batch: title-case category and no
      // billingMonth, as found in the migrated production data.
      await prisma.buildingExpense.update({
        where: { id: generated.body.expense.id },
        data: { category: 'Monthly Dues', billingMonth: null },
      });

      // These apartments become occupied after the first month finalization.
      // Re-running must add their missing dues without touching the two old rows.
      const lateApartments = [
        { number: 'L201', userId: coOwnerUser.id, startDate: '2026-03-01' },
        { number: 'L202', userId: ownerUser.id, startDate: '2026-03-31', endDate: '2026-03-31' },
        { number: 'L203', userId: coOwnerUser.id, startDate: '2026-03-01' },
        { number: 'L204', userId: ownerUser.id, startDate: '2026-03-01' },
        { number: 'L205', userId: coOwnerUser.id, startDate: '2026-03-01' },
      ];
      const lateApartmentIds: string[] = [];
      for (const assignment of lateApartments) {
        const created = await request(app.getHttpServer())
          .post(`/api/buildings/${buildingId}/apartments`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ number: assignment.number, floor: 2, area: 80 })
          .expect(201);
        lateApartmentIds.push(created.body.apartment.id);
        await request(app.getHttpServer())
          .post(`/api/buildings/${buildingId}/apartments/${created.body.apartment.id}/residencies`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ userId: assignment.userId, isPrimary: true, startDate: assignment.startDate, endDate: assignment.endDate })
          .expect(201);
      }
      const vacantApartment = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ number: 'L206', floor: 2, area: 80 })
        .expect(201);

      const extended = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/contributions/monthly-dues/generate?month=2026-03`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201);
      expect(extended.body).toMatchObject({
        generated: true, extended: true, apartmentCount: 5,
        totalEligibleApartmentCount: 7, previouslyProcessedApartmentCount: 2, newlyProcessedApartmentCount: 5,
      });
      expect(extended.body.expense.id).not.toBe(generated.body.expense.id);
      expect(extended.body.expense.billingMonth).toBe('2026-03');
      expect(extended.body.expense.contributions).toHaveLength(5);
      const newDues = extended.body.expense.contributions;
      expect(newDues.map((row: any) => Number(row.amount))).toEqual([71.43, 71.43, 71.43, 71.43, 71.42]);
      expect(newDues.map((row: any) => row.apartmentId)).toEqual(lateApartmentIds);
      const preserved = await prisma.contribution.findMany({
        where: { id: { in: [c101.id, c102.id] } },
        select: { id: true, amount: true, paidAmount: true, remainingAmount: true, expenseId: true },
      });
      const preservedRows = preserved.map((row: any) => ({
        id: row.id, amount: row.amount.toString(), paidAmount: row.paidAmount.toString(),
        remainingAmount: row.remainingAmount.toString(), expenseId: row.expenseId,
      }));
      expect(preservedRows.find((row: any) => row.id === c101.id)).toMatchObject({ amount: String(c101.amount), paidAmount: String(c101.paidAmount), remainingAmount: String(c101.remainingAmount), expenseId: generated.body.expense.id });
      expect(preservedRows.find((row: any) => row.id === c102.id)).toMatchObject({ amount: String(c102.amount), paidAmount: String(c102.paidAmount), remainingAmount: String(c102.remainingAmount), expenseId: generated.body.expense.id });

      const monthStart = new Date('2026-03-01T00:00:00.000Z');
      const nextMonth = new Date('2026-04-01T00:00:00.000Z');
      const overlappingResidencies = await prisma.residency.findMany({
        where: {
          startDate: { lt: nextMonth },
          OR: [{ endDate: null }, { endDate: { gte: monthStart } }],
          apartment: { buildingId },
        },
        select: { apartmentId: true },
      });
      const eligibleApartmentIds = [...new Set(overlappingResidencies.map((row: any) => row.apartmentId))].sort();
      const persistedDues = await prisma.contribution.findMany({
        where: { expenseId: { in: [generated.body.expense.id, extended.body.expense.id] } },
        select: { apartmentId: true },
      });
      expect(persistedDues.map((row: any) => row.apartmentId).sort()).toEqual(eligibleApartmentIds);
      expect(eligibleApartmentIds).toHaveLength(7);
      expect(await prisma.apartment.count({ where: { buildingId } })).toBe(8);

      const unitsAfterGeneration = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/apartments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const apt101 = unitsAfterGeneration.body.apartments.find((apartment: any) => apartment.id === apt101Id);
      expect(Number(apt101.currentMonthlyDues)).toBe(250.0);
      expect(apt101.currentMonthlyDuesMonth).toBe('2026-03');
      const vacant = unitsAfterGeneration.body.apartments.find((row: any) => row.id === vacantApartment.body.apartment.id);
      expect(vacant.currentMonthlyDues).toBeNull();
      expect(persistedDues.some((row: any) => row.apartmentId === vacantApartment.body.apartment.id)).toBe(false);
      for (const [index, apartmentId] of lateApartmentIds.entries()) {
        const apartment = unitsAfterGeneration.body.apartments.find((row: any) => row.id === apartmentId);
        expect(Number(apartment.currentMonthlyDues)).toBe(index === lateApartmentIds.length - 1 ? 71.42 : 71.43);
        expect(apartment.currentMonthlyDuesMonth).toBe('2026-03');
      }

      const retry = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/contributions/monthly-dues/generate?month=2026-03`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201);
      expect(retry.body).toMatchObject({ generated: false, reason: 'already-generated' });
      expect(retry.body.expense.id).toBe(extended.body.expense.id);
    });

    it('GET /api/buildings/:workspaceId/contributions/my-units - resident queries their own unit dues (B-US06)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/contributions/my-units`)
        .set('Authorization', `Bearer ${residentToken}`)
        .expect(200);

      expect(res.body.contributions.length).toBeGreaterThanOrEqual(1);
      expect(res.body.contributions.every((contribution: any) => contribution.apartmentId === apt101Id)).toBe(true);
      expect(Number(res.body.contributions.find((contribution: any) => contribution.expense.category.toUpperCase() === 'MONTHLY DUES').amount)).toBe(250.0);
    });

    it('generates persisted rent bills separately for configured rented apartments and exposes only the resident apartment', async () => {
      const generated = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/contributions/monthly-rent/generate?month=2026-03`)
        .set('Authorization', `Bearer ${ownerToken}`).expect(201);
      expect(generated.body.generated).toBe(true);
      expect(generated.body.expense.category).toBe('RENT');
      expect(generated.body.expense.contributions).toHaveLength(1);
      expect(Number(generated.body.expense.contributions[0].amount)).toBe(850.5);

      const residentRows = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/contributions/my-units`)
        .set('Authorization', `Bearer ${residentToken}`).expect(200);
      const rentRow = residentRows.body.contributions.find((contribution: any) => contribution.expense.category === 'RENT');
      expect(rentRow.apartmentId).toBe(apt101Id);
      expect(Number(rentRow.amount)).toBe(850.5);

      const managerRows = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/contributions`)
        .set('Authorization', `Bearer ${ownerToken}`).expect(200);
      expect(managerRows.body.contributions.some((contribution: any) => contribution.expense.category === 'RENT' && contribution.apartmentId === apt101Id)).toBe(true);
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
      expect(Number(res.body.contribution.remainingAmount)).toBe(150.0);
      expect(res.body.contribution.status).toBe('PARTIALLY_PAID');
    });

    it('POST .../payments - rejects overpayment above remaining balance', async () => {
      await request(app.getHttpServer())
        .post(
          `/api/buildings/${buildingId}/contributions/${contribution101Id}/payments`,
        )
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          amount: 200.0, // Remaining is 150.0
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
          amount: 150.0,
          paymentDate: '2026-03-06',
          method: 'CASH',
        })
        .expect(201);

      expect(Number(res.body.contribution.paidAmount)).toBe(250.0);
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
      const notice = res.body.announcements.find((item: any) => item.id === announcementId);
      expect(notice).toMatchObject({ isAcknowledged: false, eligibleResidentCount: 2, acknowledgedCount: 0, unacknowledgedCount: 2 });
      expect(notice).not.toHaveProperty('acknowledgedResidents');
      const noticeNotifications = await prisma.notification.findMany({ where: { workspaceId: buildingId, dedupeKey: { startsWith: `bldg:announcement:${announcementId}:published:` } }, select: { userId: true } });
      expect(noticeNotifications.map((item) => item.userId).sort()).toEqual([residentUser.id, coOwnerUser.id].sort());
      expect(noticeNotifications).not.toContainEqual(expect.objectContaining({ userId: ownerUser.id }));
    });

    it('persists resident acknowledgements idempotently and exposes management tracking by name', async () => {
      const original = await prisma.announcement.findUnique({ where: { id: announcementId }, select: { creatorId: true, publishedAt: true } });
      for (let attempt = 0; attempt < 2; attempt++) {
        await request(app.getHttpServer()).post(`/api/buildings/${buildingId}/announcements/${announcementId}/acknowledge`).set('Authorization', `Bearer ${residentToken}`).send({}).expect(201);
      }
      const residentList = await request(app.getHttpServer()).get(`/api/buildings/${buildingId}/announcements`).set('Authorization', `Bearer ${residentToken}`).expect(200);
      expect(residentList.body.announcements.find((item: any) => item.id === announcementId).isAcknowledged).toBe(true);
      expect(await prisma.announcementAcknowledgement.count({ where: { announcementId, userId: residentUser.id } })).toBe(1);
      const managerList = await request(app.getHttpServer()).get(`/api/buildings/${buildingId}/announcements`).set('Authorization', `Bearer ${ownerToken}`).expect(200);
      expect(managerList.body.announcements.find((item: any) => item.id === announcementId)).toMatchObject({ eligibleResidentCount: 2, acknowledgedCount: 1, unacknowledgedCount: 1, acknowledgedResidents: ['Apartment Resident'] });

      const edited = await request(app.getHttpServer()).patch(`/api/buildings/${buildingId}/announcements/${announcementId}`).set('Authorization', `Bearer ${ownerToken}`).send({ title: 'Updated Assembly Notice', content: 'Updated details' }).expect(200);
      expect(edited.body.announcement).toMatchObject({ creatorId: original?.creatorId, publishedAt: original?.publishedAt.toISOString(), title: 'Updated Assembly Notice' });
      expect(await prisma.notification.count({ where: { workspaceId: buildingId, dedupeKey: { startsWith: `bldg:announcement:${announcementId}:published:` } } })).toBe(2);
      expect(await prisma.announcementAcknowledgement.count({ where: { announcementId } })).toBe(1);

      await request(app.getHttpServer()).delete(`/api/buildings/${buildingId}/announcements/${announcementId}`).set('Authorization', `Bearer ${ownerToken}`).expect(200);
      await request(app.getHttpServer()).get(`/api/buildings/${buildingId}/announcements/${announcementId}`).set('Authorization', `Bearer ${residentToken}`).expect(404);
      expect(await prisma.announcementAcknowledgement.count({ where: { announcementId } })).toBe(1);
    });

    it('denies provider and resident announcement mutations and inaccessible audience acknowledgements', async () => {
      await request(app.getHttpServer()).post(`/api/buildings/${buildingId}/announcements`).set('Authorization', `Bearer ${residentToken}`).send({ title: 'Unauthorized', content: 'No' }).expect(403);
      const privateNotice = await request(app.getHttpServer()).post(`/api/buildings/${buildingId}/announcements`).set('Authorization', `Bearer ${ownerToken}`).send({ title: 'Board only', content: 'Private board notice', targetAudience: 'BOARD_ONLY' }).expect(201);
      await request(app.getHttpServer()).post(`/api/buildings/${buildingId}/announcements/${privateNotice.body.announcement.id}/acknowledge`).set('Authorization', `Bearer ${residentToken}`).send({}).expect(404);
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
      expect(report.summary.totalBilled).toBe(1707.64); // 857.14 dues + 850.50 separate apartment rent
      expect(report.summary.totalCollected).toBe(250.0); // Apt 101 paid its monthly dues
      expect(report.summary.totalOutstanding).toBe(1457.64); // Apt 102, five late apartments, and Apt 101 rent remain unpaid
      expect(report.summary.collectionRate).toBe(14.64);
      expect(report.financialCategories.monthlyDues.billed).toBe(857.14);
      expect(report.financialCategories.rent.billed).toBe(850.5);
      expect(report.unitBalances.length).toBe(8);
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

    it('PATCH /api/buildings/:workspaceId/meetings/:id - persists meeting edits', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/buildings/${buildingId}/meetings/${meetingId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Updated Assembly', description: 'Updated agenda' })
        .expect(200);
      expect(res.body.meeting.title).toBe('Updated Assembly');
      expect(res.body.meeting.description).toBe('Updated agenda');
    });

    it('POST /api/buildings/:workspaceId/meetings/:id/votes - creates vote resolution', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/buildings/${buildingId}/meetings/${meetingId}/votes`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Résolution 1: Renouvellement du contrat ascenseur',
          startDate: new Date(Date.now() - 60_000).toISOString(),
          endDate: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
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

    it('GET /api/buildings/:workspaceId/meetings - returns only the resident’s persisted ballot while open', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/meetings`)
        .set('Authorization', `Bearer ${residentToken}`)
        .expect(200);
      const vote = res.body.meetings.find((meeting: any) => meeting.id === meetingId).votes.find((item: any) => item.id === voteId);
      expect(vote.userVote).toBe('FOR');
      expect(vote.responses).toEqual([]);
      expect(vote._count.responses).toBe(0);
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
      await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/votes/${voteId}/results`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/api/buildings/${buildingId}/votes/${voteId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'CLOSED' })
        .expect(200);
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/votes/${voteId}/results`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.results.totalVotes).toBe(1);
      expect(res.body.results.for.count).toBe(1);
      expect(res.body.results.for.percentage).toBe(100);
      expect(res.body.results.isApproved).toBe(true);
    });

    it('DELETE /api/buildings/:workspaceId/meetings/:id - removes a meeting from the workspace list', async () => {
      await request(app.getHttpServer())
        .delete(`/api/buildings/${buildingId}/meetings/${meetingId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const res = await request(app.getHttpServer())
        .get(`/api/buildings/${buildingId}/meetings`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      expect(res.body.meetings.some((meeting: any) => meeting.id === meetingId)).toBe(false);
    });
  });
});
