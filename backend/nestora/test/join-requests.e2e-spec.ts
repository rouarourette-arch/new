import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Join requests (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: { id: string; token: string };
  let applicant: { id: string; token: string };
  let buildingApplicant: { id: string; token: string };
  let reviewer: { id: string; token: string };
  let plainManager: { id: string; token: string };
  let outsider: { id: string; token: string };
  let platformAdmin: { id: string; token: string };
  let livingId: string;
  let buildingId: string;
  let rejectId: string;
  let archivedId: string;
  let suspendedId: string;
  let livingRequestId: string;
  let buildingRequestId: string;
  const suffix = randomUUID();
  const workspaceIds: string[] = [];
  const userIds: string[] = [];

  beforeAll(async () => {
    const fixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    await app.init();
    prisma = app.get(PrismaService);

    const register = async (name: string, onboardingJourney?: string) => {
      const result = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          fullName: `B6 ${name}`,
          email: `b6_${name.toLowerCase()}_${suffix}@example.com`,
          password: 'Password123!B6',
          ...(onboardingJourney ? { onboardingJourney } : {}),
        })
        .expect(201);
      userIds.push(result.body.user.id);
      return { id: result.body.user.id as string, token: result.body.accessToken as string };
    };
    owner = await register('Owner', 'OWNER');
    applicant = await register('Applicant', 'LIVING_MEMBER');
    buildingApplicant = await register('BuildingApplicant', 'BUILDINGS_MEMBER');
    reviewer = await register('Reviewer');
    plainManager = await register('PlainManager');
    outsider = await register('Outsider', 'LIVING_MEMBER');
    platformAdmin = await register('PlatformAdmin', 'LIVING_MEMBER');
    await prisma.platformAdmin.create({ data: { userId: platformAdmin.id, adminLevel: 'B6_TEST' } });

    const createWorkspace = async (name: string, type: 'LIVING' | 'BUILDING') => {
      const result = await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send(type === 'BUILDING'
          ? { name: `B6 ${name} ${suffix}`, type, address: '9 Test Road', city: 'Tunis', numberOfFloors: 2 }
          : { name: `B6 ${name} ${suffix}`, type })
        .expect(201);
      workspaceIds.push(result.body.workspace.id);
      return result.body.workspace.id as string;
    };
    livingId = await createWorkspace('Living', 'LIVING');
    buildingId = await createWorkspace('Building', 'BUILDING');
    rejectId = await createWorkspace('Reject', 'LIVING');
    archivedId = await createWorkspace('Archived', 'LIVING');
    suspendedId = await createWorkspace('Suspended', 'LIVING');

    for (const id of [livingId, buildingId, rejectId, archivedId, suspendedId]) {
      await request(app.getHttpServer())
        .patch(`/api/workspaces/${id}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ isDiscoverable: true, allowJoinRequests: true })
        .expect(200);
    }
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${archivedId}/status`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'ARCHIVED' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${suspendedId}/status`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    const permission = await prisma.permission.findUnique({ where: { code: 'members:review_join_requests' } });
    if (!permission) throw new Error('Join-request review permission migration was not applied');
    const reviewerRole = await prisma.role.create({
      data: {
        name: 'MANAGER',
        isCustom: true,
        workspaceId: buildingId,
        permissions: { connect: { id: permission.id } },
      },
    });
    await prisma.membership.create({ data: {
      userId: reviewer.id, workspaceId: buildingId, roleId: reviewerRole.id,
      status: 'ACTIVE', joinedAt: new Date(),
    } });
    const globalManager = await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } });
    if (!globalManager) throw new Error('Global MANAGER role is not seeded');
    await prisma.membership.create({ data: {
      userId: plainManager.id, workspaceId: rejectId, roleId: globalManager.id,
      status: 'ACTIVE', joinedAt: new Date(),
    } });
  });

  afterAll(async () => {
    if (prisma && workspaceIds.length) {
      await prisma.notification.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
      await prisma.auditLog.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
      await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    }
    if (prisma && userIds.length) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app?.close();
  });

  const submit = (token: string, workspaceId: string) => request(app.getHttpServer())
    .post(`/api/workspaces/${workspaceId}/join-requests`)
    .set('Authorization', `Bearer ${token}`);

  it('requires authentication to submit', async () => {
    await request(app.getHttpServer()).post(`/api/workspaces/${livingId}/join-requests`).expect(401);
  });

  it('submits LIVING and BUILDING requests without creating memberships', async () => {
    const living = await submit(applicant.token, livingId).expect(201);
    livingRequestId = living.body.request.id;
    expect(living.body.request.status).toBe('PENDING');
    expect(living.body.request.workspace.type).toBe('LIVING');
    expect(await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: applicant.id, workspaceId: livingId } } })).toBeNull();
    const building = await submit(buildingApplicant.token, buildingId).expect(201);
    buildingRequestId = building.body.request.id;
    expect(building.body.request.workspace.type).toBe('BUILDING');
    expect(await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: buildingApplicant.id, workspaceId: buildingId } } })).toBeNull();
  });

  it('rejects requests across the registered member journey boundary', async () => {
    await submit(applicant.token, buildingId).expect(403);
    await submit(buildingApplicant.token, livingId).expect(403);
  });

  it('rejects workspaces that are private, unavailable, or not accepting requests', async () => {
    const closedId = await (async () => {
      const response = await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: `B6 Closed ${suffix}`, type: 'LIVING' }).expect(201);
      workspaceIds.push(response.body.workspace.id);
      return response.body.workspace.id as string;
    })();
    await submit(outsider.token, closedId).expect(409);
    await prisma.workspace.update({ where: { id: livingId }, data: { allowJoinRequests: false } });
    await submit(outsider.token, livingId).expect(409);
    await prisma.workspace.update({ where: { id: livingId }, data: { allowJoinRequests: true } });
    await submit(outsider.token, archivedId).expect(409);
    await submit(outsider.token, suspendedId).expect(409);
  });

  it('rejects duplicate pending requests but allows another workspace and a resubmission after cancellation', async () => {
    await submit(applicant.token, livingId).expect(409);
    await submit(outsider.token, livingId).expect(201);
    const list = await request(app.getHttpServer()).get('/api/join-requests')
      .set('Authorization', `Bearer ${applicant.token}`).expect(200);
    expect(list.body.requests).toHaveLength(1);
    expect(list.body.requests.map((item: any) => item.status)).toContain('PENDING');
    await request(app.getHttpServer()).post(`/api/join-requests/${livingRequestId}/cancel`)
      .set('Authorization', `Bearer ${applicant.token}`).expect(200);
    await request(app.getHttpServer()).get(`/api/join-requests/${livingRequestId}`)
      .set('Authorization', `Bearer ${applicant.token}`).expect(200)
      .expect(({ body }) => expect(body.request.status).toBe('CANCELLED'));
    const resubmitted = await submit(applicant.token, livingId).expect(201);
    livingRequestId = resubmitted.body.request.id;
  });

  it('keeps request lists and details isolated to their requester', async () => {
    const foreignList = await request(app.getHttpServer()).get('/api/join-requests')
      .set('Authorization', `Bearer ${outsider.token}`).expect(200);
    expect(foreignList.body.requests.every((item: any) => item.workspace.name.includes('B6'))).toBe(true);
    await request(app.getHttpServer()).get(`/api/join-requests/${livingRequestId}`)
      .set('Authorization', `Bearer ${outsider.token}`).expect(404);
    await request(app.getHttpServer()).post(`/api/join-requests/${livingRequestId}/cancel`)
      .set('Authorization', `Bearer ${outsider.token}`).expect(404);
  });

  it('lets an OWNER list pending requests and approve with the correct LIVING role', async () => {
    const pending = await request(app.getHttpServer()).get(`/api/workspaces/${livingId}/join-requests`)
      .set('Authorization', `Bearer ${owner.token}`).expect(200);
    expect(pending.body.requests.some((item: any) => item.id === livingRequestId)).toBe(true);
    const response = await request(app.getHttpServer())
      .post(`/api/workspaces/${livingId}/join-requests/${livingRequestId}/approve`)
      .set('Authorization', `Bearer ${owner.token}`).expect(200);
    expect(response.body.request.status).toBe('APPROVED');
    expect(response.body.membership.role).toBe('ROOMMATE');
    expect(response.body.membership.status).toBe('ACTIVE');
    const membership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: applicant.id, workspaceId: livingId } },
      include: { role: true },
    });
    expect(membership?.role.name).toBe('ROOMMATE');
    expect(membership?.joinedAt).toBeInstanceOf(Date);
  });

  it('allows only a MANAGER with explicit permission to review and assigns RESIDENT for BUILDING', async () => {
    await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/join-requests`)
      .set('Authorization', `Bearer ${plainManager.token}`).expect(403);
    const list = await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/join-requests`)
      .set('Authorization', `Bearer ${reviewer.token}`).expect(200);
    expect(list.body.requests.some((item: any) => item.id === buildingRequestId)).toBe(true);
    const result = await request(app.getHttpServer())
      .post(`/api/workspaces/${buildingId}/join-requests/${buildingRequestId}/approve`)
      .set('Authorization', `Bearer ${reviewer.token}`).expect(200);
    expect(result.body.membership.role).toBe('RESIDENT');
    expect(['OWNER', 'MANAGER']).not.toContain(result.body.membership.role);
  });

  it('does not allow a requester to approve their own request, even under platform policy', async () => {
    const requestResult = await submit(platformAdmin.token, rejectId).expect(201);
    await request(app.getHttpServer())
      .post(`/api/workspaces/${rejectId}/join-requests/${requestResult.body.request.id}/approve`)
      .set('Authorization', `Bearer ${platformAdmin.token}`).expect(403);
  });

  it('rejects requests without creating membership and records optional reason', async () => {
    const result = await submit(applicant.token, rejectId).expect(201);
    const rejected = await request(app.getHttpServer())
      .post(`/api/workspaces/${rejectId}/join-requests/${result.body.request.id}/reject`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ reason: 'This workspace is full.' }).expect(200);
    expect(rejected.body.request.status).toBe('REJECTED');
    expect(rejected.body.request.rejectionReason).toBe('This workspace is full.');
    expect(await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: applicant.id, workspaceId: rejectId } } })).toBeNull();
    expect(await prisma.auditLog.count({ where: { entityId: result.body.request.id, action: 'JOIN_REQUEST_REJECTED' } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: applicant.id, workspaceId: rejectId, type: 'JOIN_REQUEST_REJECTED' } })).toBe(1);
  });

  it('rejects Join Requests from users with LEFT or SUSPENDED memberships', async () => {
    const roommate = await prisma.role.findFirst({ where: { workspaceId: null, name: 'ROOMMATE' } });
    if (!roommate) throw new Error('ROOMMATE role is not seeded');
    await prisma.membership.create({ data: {
      userId: outsider.id, workspaceId: rejectId, roleId: roommate.id, status: 'LEFT',
    } });
    await submit(outsider.token, rejectId).expect(409);
    const existing = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: outsider.id, workspaceId: rejectId } } });
    expect(existing?.status).toBe('LEFT');

    const suspendedApplicant = await (async () => {
      const response = await request(app.getHttpServer()).post('/api/auth/register').send({
        fullName: 'B6 Suspended Applicant',
        email: `b6_suspended_${suffix}@example.com`,
        password: 'Password123!B6',
      }).expect(201);
      userIds.push(response.body.user.id);
      return { id: response.body.user.id as string, token: response.body.accessToken as string };
    })();
    await prisma.membership.create({ data: {
      userId: suspendedApplicant.id, workspaceId: rejectId, roleId: roommate.id, status: 'SUSPENDED',
    } });
    await submit(suspendedApplicant.token, rejectId).expect(409);
    const suspendedMembership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: suspendedApplicant.id, workspaceId: rejectId } },
    });
    expect(suspendedMembership?.status).toBe('SUSPENDED');
  });

  it('does not let a reviewer from another workspace see private pending requests', async () => {
    const response = await request(app.getHttpServer()).post('/api/auth/register').send({
      fullName: 'B6 Isolated Requester',
      email: `b6_isolated_${suffix}@example.com`,
      password: 'Password123!B6',
    }).expect(201);
    userIds.push(response.body.user.id);
    const foreignRequest = await submit(response.body.accessToken, rejectId).expect(201);
    await request(app.getHttpServer()).get(`/api/workspaces/${rejectId}/join-requests`)
      .set('Authorization', `Bearer ${reviewer.token}`).expect(403);
    await request(app.getHttpServer())
      .post(`/api/workspaces/${rejectId}/join-requests/${foreignRequest.body.request.id}/approve`)
      .set('Authorization', `Bearer ${reviewer.token}`).expect(403);
  });

  it('prevents duplicate concurrent approvals and writes notifications and audit logs', async () => {
    const newApplicant = await (async () => {
      const response = await request(app.getHttpServer()).post('/api/auth/register').send({
        fullName: 'B6 Concurrent Applicant',
        email: `b6_concurrent_${suffix}@example.com`,
        password: 'Password123!B6',
      }).expect(201);
      userIds.push(response.body.user.id);
      return { id: response.body.user.id as string, token: response.body.accessToken as string };
    })();
    const created = await submit(newApplicant.token, rejectId).expect(201);
    const path = `/api/workspaces/${rejectId}/join-requests/${created.body.request.id}/approve`;
    const results = await Promise.all([
      request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${owner.token}`),
      request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${owner.token}`),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    const memberships = await prisma.membership.count({ where: { userId: newApplicant.id, workspaceId: rejectId } });
    expect(memberships).toBe(1);
    expect(await prisma.auditLog.count({ where: { entityId: created.body.request.id, action: 'JOIN_REQUEST_SUBMITTED' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { entityId: created.body.request.id, action: 'JOIN_REQUEST_APPROVED' } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: newApplicant.id, type: 'JOIN_REQUEST_APPROVED' } })).toBe(1);
    expect(await prisma.notification.count({ where: { workspaceId: rejectId, type: 'JOIN_REQUEST_SUBMITTED' } })).toBeGreaterThan(0);
  });

  it('prevents requesters from reaching workspace dashboards before approval', async () => {
    const newApplicant = await (async () => {
      const response = await request(app.getHttpServer()).post('/api/auth/register').send({
        fullName: 'B6 Waiting Applicant',
        email: `b6_waiting_${suffix}@example.com`,
        password: 'Password123!B6',
      }).expect(201);
      userIds.push(response.body.user.id);
      return { id: response.body.user.id as string, token: response.body.accessToken as string };
    })();
    await submit(newApplicant.token, buildingId).expect(201);
    await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/select`)
      .set('Authorization', `Bearer ${newApplicant.token}`).expect(403);
    const ownRequests = await request(app.getHttpServer()).get('/api/join-requests')
      .set('Authorization', `Bearer ${newApplicant.token}`).expect(200);
    expect(ownRequests.body.requests.some((item: any) => item.status === 'PENDING')).toBe(true);
  });
});
