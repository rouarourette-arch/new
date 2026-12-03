import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Provider assignments (e2e)', () => {
  let app: INestApplication<App>;
  let ownerToken: string;
  let providerToken: string;
  let providerEmail: string;
  let workspaceId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    const owner = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'Assignment Owner', email: `provider_owner_${Date.now()}@example.com`, password: 'Password123!' }).expect(201);
    ownerToken = owner.body.accessToken;
    const provider = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'Provider Account', email: `provider_${Date.now()}@example.com`, password: 'Password123!' }).expect(201);
    providerToken = provider.body.accessToken;
    providerEmail = provider.body.user.email;

    const workspace = await request(app.getHttpServer()).post('/api/workspaces').set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Provider Assignment Building', type: 'BUILDING', address: '12 Main Street', city: 'Paris', numberOfFloors: 4 }).expect(201);
    workspaceId = workspace.body.workspace.id;
    await request(app.getHttpServer()).patch(`/api/workspaces/${workspaceId}`).set('Authorization', `Bearer ${ownerToken}`).send({ isDiscoverable: true, allowProviderAssignments: true }).expect(200);
  });

  afterAll(async () => { await app.close(); });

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
});
