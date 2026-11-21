import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Workspaces (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let ownerToken: string;
  let ownerUser: any;

  let secondUserToken: string;
  let secondUser: any;

  let thirdUserToken: string;
  let thirdUser: any;

  let buildingWorkspaceId: string;
  let householdWorkspaceId: string;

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

    // Register User 1 (Workspace creator / owner)
    const res1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Workspace Owner User',
        email: `ws_owner_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    ownerToken = res1.body.accessToken;
    ownerUser = res1.body.user;

    // Register User 2 (Member / Target owner)
    const res2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Workspace Member User',
        email: `ws_member_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    secondUserToken = res2.body.accessToken;
    secondUser = res2.body.user;

    // Register User 3 (Outsider / Non-member)
    const res3 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Outsider User',
        email: `ws_outsider_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    thirdUserToken = res3.body.accessToken;
    thirdUser = res3.body.user;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/workspaces', () => {
    it('creates a BUILDING workspace with creator as OWNER', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Résidence Les Jasmins',
          description: 'A premier residential condominium',
          type: 'BUILDING',
          address: '42 Avenue de Carthage',
          city: 'Tunis',
          numberOfFloors: 6,
        })
        .expect(201);

      expect(res.body.workspace).toBeDefined();
      expect(res.body.workspace.name).toBe('Résidence Les Jasmins');
      expect(res.body.workspace.type).toBe('BUILDING');
      expect(res.body.workspace.building.address).toBe('42 Avenue de Carthage');
      expect(res.body.workspace.building.city).toBe('Tunis');
      expect(res.body.workspace.building.numberOfFloors).toBe(6);
      expect(res.body.workspace.myMembership.role).toBe('OWNER');
      expect(res.body.workspace.myMembership.status).toBe('ACTIVE');

      buildingWorkspaceId = res.body.workspace.id;
    });

    it('rejects BUILDING workspace creation if address/city/numberOfFloors are missing', async () => {
      await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Incomplete Building',
          type: 'BUILDING',
        })
        .expect(400);
    });

    it('creates a HOUSEHOLD workspace with creator as OWNER', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Coloc Lac 2',
          description: 'Student and young professionals flatshare',
          type: 'HOUSEHOLD',
          address: 'Rue du Lac Biwa, Les Berges du Lac',
        })
        .expect(201);

      expect(res.body.workspace).toBeDefined();
      expect(res.body.workspace.name).toBe('Coloc Lac 2');
      expect(res.body.workspace.type).toBe('HOUSEHOLD');
      expect(res.body.workspace.household.address).toBe(
        'Rue du Lac Biwa, Les Berges du Lac',
      );
      expect(res.body.workspace.myMembership.role).toBe('OWNER');

      householdWorkspaceId = res.body.workspace.id;
    });
  });

  describe('GET /api/workspaces', () => {
    it('lists all active workspaces for the authenticated user', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/workspaces')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(Array.isArray(res.body.workspaces)).toBe(true);
      expect(res.body.workspaces.length).toBeGreaterThanOrEqual(2);

      const building = res.body.workspaces.find(
        (w: any) => w.id === buildingWorkspaceId,
      );
      expect(building).toBeDefined();
      expect(building.type).toBe('BUILDING');
      expect(building.myMembership.role).toBe('OWNER');

      const household = res.body.workspaces.find(
        (w: any) => w.id === householdWorkspaceId,
      );
      expect(household).toBeDefined();
      expect(household.type).toBe('HOUSEHOLD');
      expect(household.myMembership.role).toBe('OWNER');
    });

    it('returns empty list for user with no memberships', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/workspaces')
        .set('Authorization', `Bearer ${thirdUserToken}`)
        .expect(200);

      expect(res.body.workspaces).toEqual([]);
    });
  });

  describe('GET /api/workspaces/:id & /api/workspaces/:id/select', () => {
    it('retrieves workspace details for active member', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/workspaces/${buildingWorkspaceId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.workspace.id).toBe(buildingWorkspaceId);
      expect(res.body.workspace.building.city).toBe('Tunis');
      expect(res.body.workspace.myMembership.role).toBe('OWNER');
      expect(res.body.workspace.myMembership.permissions).toContain('workspace:view');
    });

    it('returns workspace context on select route for switching', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/workspaces/${householdWorkspaceId}/select`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.workspace.id).toBe(householdWorkspaceId);
      expect(res.body.workspace.household.name).toBe('Coloc Lac 2');
    });

    it('denies access to non-member user (workspace isolation test)', async () => {
      await request(app.getHttpServer())
        .get(`/api/workspaces/${buildingWorkspaceId}`)
        .set('Authorization', `Bearer ${thirdUserToken}`)
        .expect(403);
    });
  });

  describe('PATCH /api/workspaces/:id', () => {
    it('updates workspace and building details', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/workspaces/${buildingWorkspaceId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Résidence Les Jasmins - Rénovée',
          description: 'Updated description',
          numberOfFloors: 7,
        })
        .expect(200);

      expect(res.body.workspace.name).toBe('Résidence Les Jasmins - Rénovée');
      expect(res.body.workspace.building.numberOfFloors).toBe(7);
    });

    it('denies update from outsider', async () => {
      await request(app.getHttpServer())
        .patch(`/api/workspaces/${buildingWorkspaceId}`)
        .set('Authorization', `Bearer ${thirdUserToken}`)
        .send({
          name: 'Hacked Name',
        })
        .expect(403);
    });
  });

  describe('PATCH /api/workspaces/:id/status & DELETE /api/workspaces/:id', () => {
    it('archives workspace via DELETE endpoint', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/workspaces/${householdWorkspaceId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.workspace.status).toBe('ARCHIVED');
    });

    it('reactivates workspace via status endpoint', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/workspaces/${householdWorkspaceId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          status: 'ACTIVE',
        })
        .expect(200);

      expect(res.body.workspace.status).toBe('ACTIVE');
    });
  });

  describe('POST /api/workspaces/:id/transfer-ownership', () => {
    it('transfers ownership to an active member', async () => {
      // First, add secondUser as an ACTIVE resident member in buildingWorkspaceId
      const residentRole = await prisma.role.findFirst({
        where: { workspaceId: null, name: 'RESIDENT' },
      });
      expect(residentRole).toBeDefined();

      await prisma.membership.create({
        data: {
          userId: secondUser.id,
          workspaceId: buildingWorkspaceId,
          roleId: residentRole!.id,
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
      });

      // User 1 transfers ownership to User 2
      const res = await request(app.getHttpServer())
        .post(`/api/workspaces/${buildingWorkspaceId}/transfer-ownership`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          targetUserId: secondUser.id,
        })
        .expect(200);

      expect(res.body.newOwnerId).toBe(secondUser.id);

      // Verify User 2 is now OWNER
      const user2Check = await request(app.getHttpServer())
        .get(`/api/workspaces/${buildingWorkspaceId}`)
        .set('Authorization', `Bearer ${secondUserToken}`)
        .expect(200);

      expect(user2Check.body.workspace.myMembership.role).toBe('OWNER');

      // Verify User 1 is demoted to MANAGER
      const user1Check = await request(app.getHttpServer())
        .get(`/api/workspaces/${buildingWorkspaceId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(user1Check.body.workspace.myMembership.role).toBe('MANAGER');
    });

    it('rejects ownership transfer if target user is not in workspace', async () => {
      await request(app.getHttpServer())
        .post(`/api/workspaces/${buildingWorkspaceId}/transfer-ownership`)
        .set('Authorization', `Bearer ${secondUserToken}`) // secondUser is now owner
        .send({
          targetUserId: thirdUser.id, // outsider
        })
        .expect(400);
    });

    it('rejects self-transfer of ownership', async () => {
      await request(app.getHttpServer())
        .post(`/api/workspaces/${buildingWorkspaceId}/transfer-ownership`)
        .set('Authorization', `Bearer ${secondUserToken}`)
        .send({
          targetUserId: secondUser.id,
        })
        .expect(400);
    });
  });
});

