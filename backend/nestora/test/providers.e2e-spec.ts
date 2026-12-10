import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Provider assignments (e2e)', () => {
  let app: INestApplication<App>;
  let ownerToken: string;
  let providerToken: string;
  let providerEmail: string;
  let workspaceId: string;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const owner = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'Assignment Owner', email: `provider_owner_${Date.now()}@example.com`, password: 'Password123!', onboardingJourney: 'OWNER' }).expect(201);
    ownerToken = owner.body.accessToken;
    userIds.push(owner.body.user.id);
    const provider = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'Provider Account', email: `provider_${Date.now()}@example.com`, password: 'Password123!' }).expect(201);
    providerToken = provider.body.accessToken;
    userIds.push(provider.body.user.id);
    providerEmail = provider.body.user.email;

    const workspace = await request(app.getHttpServer()).post('/api/workspaces').set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Provider Assignment Building', type: 'BUILDING', address: '12 Main Street', city: 'Paris', numberOfFloors: 4 }).expect(201);
    workspaceId = workspace.body.workspace.id;
    workspaceIds.push(workspaceId);
    await request(app.getHttpServer()).patch(`/api/workspaces/${workspaceId}`).set('Authorization', `Bearer ${ownerToken}`).send({ isDiscoverable: true, allowProviderAssignments: true }).expect(200);
  });

  afterAll(async () => {
    if (workspaceIds.length) {
      await prisma.notification.deleteMany({ where: { OR: [{ workspaceId: { in: workspaceIds } }, { userId: { in: userIds } }] } });
      await prisma.auditLog.deleteMany({ where: { OR: [{ workspaceId: { in: workspaceIds } }, { userId: { in: userIds } }] } });
      await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
      await prisma.serviceProvider.deleteMany({ where: { userId: { in: userIds } } });
    }
    if (userIds.length) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app.close();
  });

  it('creates a separate profile and provides scoped assignment access without membership', async () => {
    await request(app.getHttpServer()).post('/api/providers/profile').set('Authorization', `Bearer ${providerToken}`).send({ displayName: 'Northside Repairs', companyName: 'Northside Repairs Ltd', contactName: 'Casey Provider', phone: '+33123456789', serviceCategories: ['PLUMBING'], description: 'Residential plumbing' }).expect(201);

    const discovery = await request(app.getHttpServer()).get('/api/providers/workspaces?type=BUILDING').set('Authorization', `Bearer ${providerToken}`).expect(200);
    expect(discovery.body.workspaces.map((w: any) => w.id)).toContain(workspaceId);
    expect(discovery.body.workspaces[0]).not.toHaveProperty('building');

    const requestAssignment = await request(app.getHttpServer()).post(`/api/providers/workspaces/${workspaceId}/assignments`).set('Authorization', `Bearer ${providerToken}`).send({ requestMessage: 'Available for plumbing maintenance' }).expect(201);
    const assignmentId = requestAssignment.body.assignment.id;
    expect(requestAssignment.body.assignment.status).toBe('PENDING');
    expect((await request(app.getHttpServer()).get('/api/workspaces').set('Authorization', `Bearer ${providerToken}`).expect(200)).body.workspaces).toHaveLength(0);
    await request(app.getHttpServer()).get(`/api/providers/assignments/${assignmentId}/operations`).set('Authorization', `Bearer ${providerToken}`).expect(403);

    await request(app.getHttpServer()).post(`/api/providers/workspaces/${workspaceId}/assignments/${assignmentId}/approve`).set('Authorization', `Bearer ${ownerToken}`).expect(201);
    const selected = await request(app.getHttpServer()).get(`/api/providers/assignments/${assignmentId}/select`).set('Authorization', `Bearer ${providerToken}`).expect(200);
    expect(selected.body.context).toMatchObject({ assignmentId, role: 'PROVIDER', capabilities: ['INTERVENTION_VIEW_ASSIGNED', 'INTERVENTION_UPDATE_ASSIGNED'] });
    const profile = (await request(app.getHttpServer()).get('/api/providers/profile').set('Authorization', `Bearer ${providerToken}`).expect(200)).body.profile;
    const serviceProvider = await request(app.getHttpServer()).post(`/api/buildings/${workspaceId}/service-providers`).set('Authorization', `Bearer ${ownerToken}`).send({ companyName: 'Northside Repairs Ltd', contactName: 'Casey Provider', phone: '+33123456789', email: providerEmail, userId: profile.userId }).expect(201);

    const maintenance = await request(app.getHttpServer()).post(`/api/buildings/${workspaceId}/maintenance-requests`).set('Authorization', `Bearer ${ownerToken}`).send({ title: 'Shared pipe leak', description: 'Leak in the lobby pipe', category: 'PLUMBING', priority: 'MEDIUM' }).expect(201);
    await request(app.getHttpServer()).post(`/api/buildings/${workspaceId}/interventions`).set('Authorization', `Bearer ${ownerToken}`).send({ maintenanceRequestId: maintenance.body.request.id, serviceProviderId: serviceProvider.body.serviceProvider.id, instructions: 'Inspect and repair leak' }).expect(201);

    const operations = await request(app.getHttpServer()).get(`/api/providers/assignments/${assignmentId}/operations`).set('Authorization', `Bearer ${providerToken}`).expect(200);
    expect(operations.body.interventions).toHaveLength(1);
    expect(operations.body.interventions[0].maintenanceRequest).not.toHaveProperty('user');
    await request(app.getHttpServer()).patch(`/api/providers/assignments/${assignmentId}/operations/${operations.body.interventions[0].id}`).set('Authorization', `Bearer ${providerToken}`).send({ status: 'IN_PROGRESS', progress: 20 }).expect(200);
    await request(app.getHttpServer()).get(`/api/buildings/${workspaceId}/expenses`).set('Authorization', `Bearer ${providerToken}`).expect(403);

    await request(app.getHttpServer()).post(`/api/providers/workspaces/${workspaceId}/assignments/${assignmentId}/revoke`).set('Authorization', `Bearer ${ownerToken}`).expect(201);
    await request(app.getHttpServer()).get(`/api/providers/assignments/${assignmentId}/operations`).set('Authorization', `Bearer ${providerToken}`).expect(403);
  });

  it('approves a Living provider, grants only the provider membership, and scopes maintenance access', async () => {
    const living = await request(app.getHttpServer()).post('/api/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Provider Assignment Household', type: 'LIVING' }).expect(201);
    const livingId = living.body.workspace.id as string;
    workspaceIds.push(livingId);
    const otherLiving = await request(app.getHttpServer()).post('/api/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Unassigned Provider Household', type: 'LIVING' }).expect(201);
    const otherLivingId = otherLiving.body.workspace.id as string;
    workspaceIds.push(otherLivingId);
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isDiscoverable: true, allowProviderAssignments: true }).expect(200);

    const submitted = await request(app.getHttpServer()).post(`/api/providers/workspaces/${livingId}/assignments`)
      .set('Authorization', `Bearer ${providerToken}`).send({ requestMessage: 'Available for assigned household repairs' }).expect(201);
    const assignmentId = submitted.body.assignment.id as string;
    await request(app.getHttpServer()).get(`/api/providers/assignments/${assignmentId}/household-requests`)
      .set('Authorization', `Bearer ${providerToken}`).expect(403);
    await request(app.getHttpServer()).post(`/api/providers/workspaces/${livingId}/assignments/${assignmentId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`).expect(201);
    const approvedAssignments = await request(app.getHttpServer()).get(`/api/providers/workspaces/${livingId}/assignments?status=APPROVED`)
      .set('Authorization', `Bearer ${ownerToken}`).expect(200);
    expect(approvedAssignments.body.assignments.map((item: { id: string }) => item.id)).toContain(assignmentId);

    const membership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: (await prisma.user.findUniqueOrThrow({ where: { email: providerEmail } })).id, workspaceId: livingId } },
      include: { role: { include: { permissions: true } } },
    });
    expect(membership?.role.name).toBe('PROVIDER');
    const permissions = membership?.role.permissions.map(permission => permission.code) ?? [];
    expect(permissions).toEqual(expect.arrayContaining(['living:maintenance:view_assigned', 'living:maintenance:update_assigned']));
    expect(permissions).not.toContain('workspace:edit');
    expect(permissions).not.toContain('expenses:view');

    const maintenance = await request(app.getHttpServer()).post(`/api/households/${livingId}/maintenance`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Assigned sink leak', category: 'PLUMBING', urgency: 'HIGH', room: 'Kitchen', description: 'Leak under the sink.' }).expect(201);
    const requestId = maintenance.body.request.id as string;
    await request(app.getHttpServer()).post(`/api/households/${livingId}/maintenance`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Unassigned household request', category: 'GENERAL', urgency: 'LOW', room: 'Entry', description: 'This request has no provider assignment.' }).expect(201);
    await request(app.getHttpServer()).patch(`/api/households/${livingId}/maintenance/${requestId}/assignment/${assignmentId}`)
      .set('Authorization', `Bearer ${ownerToken}`).expect(200);

    const assigned = await request(app.getHttpServer()).get(`/api/providers/assignments/${assignmentId}/household-requests`)
      .set('Authorization', `Bearer ${providerToken}`).expect(200);
    expect(assigned.body.requests).toHaveLength(1);
    expect(assigned.body.requests[0]).toMatchObject({ id: requestId, title: 'Assigned sink leak' });
    const scopedHouseholdList = await request(app.getHttpServer()).get(`/api/households/${livingId}/maintenance`)
      .set('Authorization', `Bearer ${providerToken}`).expect(200);
    expect(scopedHouseholdList.body.requests.map((item: { id: string }) => item.id)).toEqual([requestId]);
    await request(app.getHttpServer()).get(`/api/households/${otherLivingId}/maintenance`)
      .set('Authorization', `Bearer ${providerToken}`).expect(403);
    await request(app.getHttpServer()).patch(`/api/providers/assignments/${assignmentId}/household-requests/${requestId}`)
      .set('Authorization', `Bearer ${providerToken}`).send({ status: 'IN_PROGRESS' }).expect(200);
    expect(await prisma.householdMaintenance.findUniqueOrThrow({ where: { id: requestId } }).then(item => item.status)).toBe('IN_PROGRESS');

    await request(app.getHttpServer()).get(`/api/households/${livingId}`).set('Authorization', `Bearer ${providerToken}`).expect(403);
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}`)
      .set('Authorization', `Bearer ${providerToken}`).send({ description: 'Unauthorized provider update' }).expect(403);
    await request(app.getHttpServer()).patch(`/api/households/${livingId}`)
      .set('Authorization', `Bearer ${providerToken}`).send({ address: 'Unauthorized provider update' }).expect(403);
    await request(app.getHttpServer()).get(`/api/workspaces/${livingId}/members`).set('Authorization', `Bearer ${providerToken}`).expect(403);
    await request(app.getHttpServer()).get(`/api/households/${livingId}/expenses`).set('Authorization', `Bearer ${providerToken}`).expect(403);
    await request(app.getHttpServer()).get(`/api/households/${livingId}/facilities`).set('Authorization', `Bearer ${providerToken}`).expect(403);
    await request(app.getHttpServer()).patch(`/api/households/${livingId}/maintenance/${requestId}`)
      .set('Authorization', `Bearer ${providerToken}`).send({ title: 'Unauthorized edit' }).expect(403);
    await request(app.getHttpServer()).get(`/api/households/${workspaceId}/maintenance`)
      .set('Authorization', `Bearer ${providerToken}`).expect(403);
  });
});
