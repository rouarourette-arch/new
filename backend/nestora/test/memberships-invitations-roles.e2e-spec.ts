import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Memberships, Invitations & Roles RBAC (e2e)', () => {
  let app: INestApplication<App>;

  let ownerToken: string;
  let ownerUser: any;

  let inviteeEmail: string;
  let inviteeToken: string;
  let inviteeUser: any;

  let workspaceId: string;
  let invitationToken: string;
  let invitationId: string;
  let inviteeMembershipId: string;
  let customRoleId: string;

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

    // 1. Register Workspace Owner
    const ownerRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'RBAC Owner',
        email: `rbac_owner_${Date.now()}@example.com`,
        password: 'Password123!',
        onboardingJourney: 'OWNER',
      })
      .expect(201);
    ownerToken = ownerRes.body.accessToken;
    ownerUser = ownerRes.body.user;

    // 2. Create Building Workspace
    const wsRes = await request(app.getHttpServer())
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Palais RBAC',
        description: 'Workspace for RBAC and Membership verification',
        type: 'BUILDING',
        address: '100 Boulevard 7 Novembre',
        city: 'Tunis',
        numberOfFloors: 4,
      })
      .expect(201);
    workspaceId = wsRes.body.workspace.id;

    // 3. Register Invitee
    inviteeEmail = `invitee_${Date.now()}@example.com`;
    const inviteeRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Future Resident',
        email: inviteeEmail,
        password: 'Password123!',
      })
      .expect(201);
    inviteeToken = inviteeRes.body.accessToken;
    inviteeUser = inviteeRes.body.user;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Roles & Permissions Endpoints', () => {
    it('GET /api/permissions lists all seeded system permissions', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/permissions')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(Array.isArray(res.body.permissions)).toBe(true);
      expect(res.body.permissions.length).toBeGreaterThanOrEqual(40);
      const codes = res.body.permissions.map((p: any) => p.code);
      expect(codes).toContain('workspace:view');
      expect(codes).toContain('members:invite');
      expect(codes).toContain('roles:customize');
    });

    it('GET /api/workspaces/:workspaceId/roles lists available workspace roles', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/roles`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(Array.isArray(res.body.roles)).toBe(true);
      const roleNames = res.body.roles.map((r: any) => r.name);
      expect(roleNames).not.toContain('OWNER');
      expect(roleNames).toContain('MANAGER');
      expect(roleNames).toContain('RESIDENT');
      expect(roleNames).not.toContain('PROVIDER');
    });

    it('GET /api/workspaces/:workspaceId/invitation-roles excludes roles invitations cannot assign', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/invitation-roles`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const roleNames = res.body.roles.map((role: any) => role.name);
      expect(roleNames).toContain('RESIDENT');
      expect(roleNames).not.toContain('OWNER');
      expect(roleNames).not.toContain('MANAGER');
      expect(roleNames).not.toContain('PROVIDER');
    });

    it('POST /api/workspaces/:workspaceId/roles creates custom role', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/workspaces/${workspaceId}/roles`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'BUILDING_SYNDIC_ASSISTANT',
          description: 'Custom assistant role',
          permissionCodes: ['maintenance:view', 'maintenance:process'],
        })
        .expect(201);

      expect(res.body.role).toBeDefined();
      expect(res.body.role.name).toBe('BUILDING_SYNDIC_ASSISTANT');
      expect(res.body.role.isCustom).toBe(true);
      customRoleId = res.body.role.id;
    });

    it('denies custom role creation to unauthorized users', async () => {
      await request(app.getHttpServer())
        .post(`/api/workspaces/${workspaceId}/roles`)
        .set('Authorization', `Bearer ${inviteeToken}`) // not in workspace yet
        .send({
          name: 'HACKED_ROLE',
          permissionCodes: ['workspace:view'],
        })
        .expect(403);
    });
  });

  describe('Invitations Endpoints', () => {
    it('POST /api/workspaces/:workspaceId/invitations creates invitation', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          email: inviteeEmail,
        })
        .expect(201);

      expect(res.body.invitation).toBeDefined();
      expect(res.body.invitation.email).toBe(inviteeEmail);
      expect(res.body.invitation.status).toBe('PENDING');
      expect(res.body.invitation.token).toBeDefined();

      invitationToken = res.body.invitation.token;
      invitationId = res.body.invitation.id;
    });

    it('GET /api/invitations/:token allows public preview of invitation', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/invitations/${invitationToken}`)
        .expect(200);

      expect(res.body.invitation.email).toBe(inviteeEmail);
      expect(res.body.invitation.workspace.name).toBe('Palais RBAC');
      expect(res.body.invitation.workspace.type).toBe('BUILDING');
    });

    it('POST /api/invitations/:token/accept accepts invitation and assigns default RESIDENT role', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/invitations/${invitationToken}/accept`)
        .set('Authorization', `Bearer ${inviteeToken}`)
        .expect(200);

      expect(res.body.workspaceId).toBe(workspaceId);
      expect(res.body.role).toBe('RESIDENT');
    });

    it('cannot re-accept already accepted invitation', async () => {
      await request(app.getHttpServer())
        .post(`/api/invitations/${invitationToken}/accept`)
        .set('Authorization', `Bearer ${inviteeToken}`)
        .expect(400);
    });
  });

  describe('Memberships Endpoints', () => {
    it('GET /api/workspaces/:workspaceId/members lists members', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(Array.isArray(res.body.members)).toBe(true);
      expect(res.body.members.length).toBe(2);

      const ownerMember = res.body.members.find(
        (m: any) => m.userId === ownerUser.id,
      );
      expect(ownerMember.role.name).toBe('OWNER');

      const residentMember = res.body.members.find(
        (m: any) => m.userId === inviteeUser.id,
      );
      expect(residentMember.role.name).toBe('RESIDENT');
      inviteeMembershipId = residentMember.id;
    });

    it('PATCH /api/workspaces/:workspaceId/members/:id reassigns role to custom role', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/workspaces/${workspaceId}/members/${inviteeMembershipId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          roleId: customRoleId,
        })
        .expect(200);

      expect(res.body.member.role.id).toBe(customRoleId);
      expect(res.body.member.role.name).toBe('BUILDING_SYNDIC_ASSISTANT');
    });

    it('DELETE /api/workspaces/:workspaceId/members/:id removes member', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/workspaces/${workspaceId}/members/${inviteeMembershipId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.message).toContain('successfully removed');
    });
  });
});

