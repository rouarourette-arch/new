import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Workspace discovery (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerToken: string;
  let managerToken: string;
  let outsiderToken: string;
  let buildingsMemberToken: string;
  let ownerId: string;
  let managerId: string;
  let outsiderId: string;
  let livingId: string;
  let buildingId: string;
  let privateId: string;
  const suffix = randomUUID();
  const namePrefix = `Nestora B5 ${suffix}`;
  const workspaceIds: string[] = [];
  const userIds: string[] = [];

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

    const register = async (label: string, onboardingJourney: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          fullName: `B5 ${label}`,
          email: `b5_${label.toLowerCase()}_${suffix}@example.com`,
          password: 'Password123!B5',
          onboardingJourney,
        })
        .expect(201);
      userIds.push(response.body.user.id);
      return {
        id: response.body.user.id as string,
        token: response.body.accessToken as string,
      };
    };

    const owner = await register('Owner', 'OWNER');
    ownerId = owner.id;
    ownerToken = owner.token;
    const manager = await register('Manager', 'BUILDINGS_MEMBER');
    managerId = manager.id;
    managerToken = manager.token;
    const outsider = await register('Outsider', 'LIVING_MEMBER');
    outsiderId = outsider.id;
    outsiderToken = outsider.token;
    buildingsMemberToken = (await register('BuildingsMember', 'BUILDINGS_MEMBER')).token;

    const createWorkspace = async (
      name: string,
      type: 'LIVING' | 'BUILDING',
    ) => {
      const response = await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(
          type === 'BUILDING'
            ? {
                name,
                type,
                address: '18 Example Avenue',
                city: 'Tunis',
                numberOfFloors: 4,
              }
            : { name, type },
        )
        .expect(201);
      workspaceIds.push(response.body.workspace.id);
      return response.body.workspace.id as string;
    };

    livingId = await createWorkspace(`${namePrefix} Living`, 'LIVING');
    buildingId = await createWorkspace(`${namePrefix} Building`, 'BUILDING');
    privateId = await createWorkspace(`${namePrefix} Private`, 'LIVING');

    const managerRole = await prisma.role.findFirst({
      where: { workspaceId: null, name: 'MANAGER' },
    });
    if (!managerRole) throw new Error('Global MANAGER role is not seeded');
    await prisma.membership.create({
      data: {
        userId: managerId,
        workspaceId: buildingId,
        roleId: managerRole.id,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    if (prisma && workspaceIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { workspaceId: { in: workspaceIds } },
      });
      await prisma.workspace.deleteMany({
        where: { id: { in: workspaceIds } },
      });
    }
    if (prisma && userIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app?.close();
  });

  it('defaults discovery and join requests to private', async () => {
    const result = await request(app.getHttpServer())
      .get(`/api/workspaces/${livingId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(result.body.workspace.isDiscoverable).toBe(false);
    expect(result.body.workspace.allowJoinRequests).toBe(false);
  });

  it('persists the registration journey in the authenticated profile', async () => {
    const response = await request(app.getHttpServer()).get('/api/auth/me')
      .set('Authorization', `Bearer ${outsiderToken}`).expect(200);
    expect(response.body.user.onboardingJourney).toBe('LIVING_MEMBER');
  });

  it('allows an authorized MANAGER to opt a workspace in and configure requests', async () => {
    const result = await request(app.getHttpServer())
      .patch(`/api/workspaces/${buildingId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ isDiscoverable: true, allowJoinRequests: true })
      .expect(200);

    expect(result.body.workspace.isDiscoverable).toBe(true);
    expect(result.body.workspace.allowJoinRequests).toBe(true);
  });

  it('disabling discovery also disables join requests', async () => {
    const result = await request(app.getHttpServer())
      .patch(`/api/workspaces/${buildingId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ isDiscoverable: false })
      .expect(200);
    expect(result.body.workspace.isDiscoverable).toBe(false);
    expect(result.body.workspace.allowJoinRequests).toBe(false);

    await request(app.getHttpServer())
      .patch(`/api/workspaces/${buildingId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ isDiscoverable: true, allowJoinRequests: true })
      .expect(200);
  });

  it('rejects settings changes from a user without workspace management permission', async () => {
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${buildingId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ isDiscoverable: true })
      .expect(403);
  });

  it('allows an OWNER to make a Living workspace discoverable without enabling requests', async () => {
    const result = await request(app.getHttpServer())
      .patch(`/api/workspaces/${livingId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isDiscoverable: true })
      .expect(200);

    expect(result.body.workspace.type).toBe('LIVING');
    expect(result.body.workspace.isDiscoverable).toBe(true);
    expect(result.body.workspace.allowJoinRequests).toBe(false);
  });

  it('rejects enabling join requests while discovery is disabled', async () => {
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${privateId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ allowJoinRequests: true })
      .expect(400);
  });

  it('discovers Living workspaces by type and case-insensitive name search', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: `${namePrefix} living` })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);

    expect(response.body.workspaces).toEqual([
      {
        id: livingId,
        name: `${namePrefix} Living`,
        description: null,
        type: 'LIVING',
        allowJoinRequests: false,
      },
    ]);
  });

  it('discovers Building workspaces and returns configured join-request availability', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'BUILDING', search: `${namePrefix} Building` })
      .set('Authorization', `Bearer ${buildingsMemberToken}`)
      .expect(200);

    expect(response.body.workspaces).toEqual([
      {
        id: buildingId,
        name: `${namePrefix} Building`,
        description: null,
        type: 'BUILDING',
        allowJoinRequests: true,
      },
    ]);
  });

  it('paginates and sorts discovery results with a bounded page size', async () => {
    const firstPage = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: namePrefix, page: 1, limit: 1, sort: 'NAME_ASC' })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    const secondPage = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: namePrefix, page: 2, limit: 1, sort: 'NAME_ASC' })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);

    expect(firstPage.body.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 1,
      totalPages: 1,
    });
    expect(secondPage.body.pagination.page).toBe(2);
    expect(secondPage.body.workspaces).toEqual([]);

    await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', limit: 51 })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', page: 0 })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'HOUSEHOLD' })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: '   ' })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', page: 10001 })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(400);
  });

  it('hides non-discoverable workspaces from search', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: `${namePrefix} Private` })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);

    expect(response.body.workspaces).toEqual([]);
    expect(response.body.pagination.total).toBe(0);
  });

  it('hides archived and suspended workspaces from discovery', async () => {
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${livingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'ARCHIVED' })
      .expect(200);
    const archived = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: `${namePrefix} Living` })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    expect(archived.body.workspaces).toEqual([]);
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${livingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/workspaces/${buildingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);
    const suspended = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'BUILDING', search: `${namePrefix} Building` })
      .set('Authorization', `Bearer ${buildingsMemberToken}`)
      .expect(200);
    expect(suspended.body.workspaces).toEqual([]);
    await request(app.getHttpServer())
      .patch(`/api/workspaces/${buildingId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
  });

  it('returns only public fields and does not grant dashboard access', async () => {
    const details = await request(app.getHttpServer())
      .get(`/api/workspaces/${buildingId}/public`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);

    expect(details.body.workspace).toEqual({
      id: buildingId,
      name: `${namePrefix} Building`,
      description: null,
      type: 'BUILDING',
      allowJoinRequests: true,
    });
    expect(Object.keys(details.body.workspace).sort()).toEqual(
      ['allowJoinRequests', 'description', 'id', 'name', 'type'].sort(),
    );
    await request(app.getHttpServer())
      .get(`/api/workspaces/${buildingId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);
    const outsiderWorkspaces = await request(app.getHttpServer())
      .get('/api/workspaces')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    expect(outsiderWorkspaces.body.workspaces).toEqual([]);
    expect(
      await prisma.membership.findUnique({
        where: {
          userId_workspaceId: { userId: outsiderId, workspaceId: buildingId },
        },
      }),
    ).toBeNull();
  });

  it('hides private details by guessed ID from normal users', async () => {
    await request(app.getHttpServer())
      .get(`/api/workspaces/${privateId}/public`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(404);
  });

  it('leaves the membership listing contract and Platform Admin policy separate', async () => {
    const ownerWorkspaces = await request(app.getHttpServer())
      .get('/api/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const ownedIds = ownerWorkspaces.body.workspaces.map(
      (workspace: { id: string }) => workspace.id,
    );
    expect(ownedIds).toContain(livingId);
    expect(ownedIds).toContain(buildingId);
    expect(ownedIds).toContain(privateId);

    await prisma.platformAdmin.create({
      data: { userId: outsiderId, adminLevel: 'SUPER_ADMIN' },
    });
    const adminDiscovery = await request(app.getHttpServer())
      .get('/api/workspaces/discovery')
      .query({ type: 'LIVING', search: `${namePrefix} Private` })
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    expect(adminDiscovery.body.workspaces).toEqual([]);

    const adminPrivateProjection = await request(app.getHttpServer())
      .get(`/api/workspaces/${privateId}/public`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    expect(adminPrivateProjection.body.workspace).toEqual({
      id: privateId,
      name: `${namePrefix} Private`,
      description: null,
      type: 'LIVING',
      allowJoinRequests: false,
    });
  });

  it('rejects a member journey attempting the other workspace type and blocks member creation', async () => {
    await request(app.getHttpServer()).get('/api/workspaces/discovery')
      .query({ type: 'BUILDING' }).set('Authorization', `Bearer ${outsiderToken}`).expect(403);
    await request(app.getHttpServer()).post('/api/workspaces')
      .set('Authorization', `Bearer ${outsiderToken}`).send({ name: 'Unauthorized workspace', type: 'LIVING' }).expect(403);
    await request(app.getHttpServer()).post(`/api/workspaces/${buildingId}/join-requests`)
      .set('Authorization', `Bearer ${outsiderToken}`).expect(403);
  });
});
