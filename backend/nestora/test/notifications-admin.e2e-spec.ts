import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';

describe('Notifications & Administration (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let notificationsService: NotificationsService;

  let platformAdminToken: string;
  let platformAdminUser: any;

  let regularUserToken: string;
  let regularUser: any;

  let otherUserToken: string;
  let otherUser: any;

  let workspaceId: string;
  let notificationId: string;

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
    notificationsService = app.get(NotificationsService);

    // 1. Authenticate Default Platform Admin (seeded in core seed)
    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'admin@nestora.app',
        password: 'Admin1234!',
      })
      .expect(200);
    platformAdminToken = adminLoginRes.body.accessToken;
    platformAdminUser = adminLoginRes.body.user;

    // 2. Register Regular User 1
    const regRes1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Regular User One',
        email: `notif_user1_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    regularUserToken = regRes1.body.accessToken;
    regularUser = regRes1.body.user;

    // 3. Register Regular User 2
    const regRes2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Regular User Two',
        email: `notif_user2_${Date.now()}@example.com`,
        password: 'Password123!',
      })
      .expect(201);
    otherUserToken = regRes2.body.accessToken;
    otherUser = regRes2.body.user;

    // 4. Create Workspace for Regular User 1
    const wsRes = await request(app.getHttpServer())
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${regularUserToken}`)
      .send({
        name: 'Administration Test Household',
        type: 'HOUSEHOLD',
      })
      .expect(201);
    workspaceId = wsRes.body.workspace.id;

    // 5. Create notifications for Regular User 1
    const notifRes1 = await notificationsService.createNotification(
      regularUser.id,
      'Welcome to Nestora',
      'Your workspace has been created successfully',
      'WELCOME',
      workspaceId,
    );
    notificationId = notifRes1.notification.id;

    await notificationsService.createNotification(
      regularUser.id,
      'Chore reminder',
      'Please remember to take out trash',
      'TASK_REMINDER',
      workspaceId,
    );
  });

  afterAll(async () => {
    try {
      if (workspaceId) {
        await prisma.auditLog.deleteMany({ where: { workspaceId } });
        await prisma.workspace.deleteMany({ where: { id: workspaceId } });
      }
      const testUserIds = [regularUser?.id, otherUser?.id].filter(Boolean);
      if (testUserIds.length > 0) {
        await prisma.notification.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.auditLog.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });
      }
    } catch (e) {
      // Ignore cleanup cascade warnings
    }
    if (app) {
      await app.close();
    }
  });

  // -------------------------------------------------------------
  // 1. Notifications (SC-US11)
  // -------------------------------------------------------------
  describe('Notifications (SC-US11)', () => {
    it('GET /api/notifications - lists user notifications with pagination', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/notifications')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
      expect(res.body.total).toBeGreaterThanOrEqual(2);
      expect(res.body.items[0].userId).toBe(regularUser.id);
    });

    it('GET /api/notifications/unread-count - gets unread count', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(res.body.unreadCount).toBeGreaterThanOrEqual(2);
    });

    it('GET /api/notifications/:id - gets single notification detail', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/notifications/${notificationId}`)
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(res.body.notification.id).toBe(notificationId);
      expect(res.body.notification.title).toBe('Welcome to Nestora');
    });

    it('PATCH /api/notifications/:id/read - marks single notification as read', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/notifications/${notificationId}/read`)
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(res.body.notification.isRead).toBe(true);

      // Verify unread count decremented
      const countRes = await request(app.getHttpServer())
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(countRes.body.unreadCount).toBe(1);
    });

    it('GET /api/notifications/:id - prevents cross-user notification access', async () => {
      // Other user tries to access User 1's notification
      await request(app.getHttpServer())
        .get(`/api/notifications/${notificationId}`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .expect(404);
    });

    it('POST /api/notifications/read-all - marks all unread notifications as read', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/notifications/read-all')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(201);

      expect(res.body.updatedCount).toBeGreaterThanOrEqual(1);

      const countRes = await request(app.getHttpServer())
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(countRes.body.unreadCount).toBe(0);
    });

    it('GET & PATCH /api/notifications/preferences - updates delivery preferences', async () => {
      const patchRes = await request(app.getHttpServer())
        .patch('/api/notifications/preferences')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .send({
          emailNotifications: false,
          pushNotifications: true,
        })
        .expect(200);

      expect(patchRes.body.emailNotifications).toBe(false);
      expect(patchRes.body.pushNotifications).toBe(true);

      const getRes = await request(app.getHttpServer())
        .get('/api/notifications/preferences')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(getRes.body.emailNotifications).toBe(false);
      expect(getRes.body.pushNotifications).toBe(true);
    });
  });

  // -------------------------------------------------------------
  // 2. Centralized Audit Logs
  // -------------------------------------------------------------
  describe('Workspace Audit Logs', () => {
    it('GET /api/workspaces/:workspaceId/audit-logs - owner queries workspace audit logs', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/audit-logs`)
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(200);

      expect(res.body.items).toBeDefined();
      expect(res.body.total).toBeGreaterThanOrEqual(1);
      expect(res.body.items[0].workspaceId).toBe(workspaceId);
    });

    it('GET /api/workspaces/:workspaceId/audit-logs - rejects non-member access', async () => {
      await request(app.getHttpServer())
        .get(`/api/workspaces/${workspaceId}/audit-logs`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .expect(403);
    });
  });

  // -------------------------------------------------------------
  // 3. Platform Administration (SC-US12)
  // -------------------------------------------------------------
  describe('Platform Administration (SC-US12)', () => {
    it('GET /api/admin/stats - blocks regular users who are not platform admins', async () => {
      // Regular user (even if workspace owner) cannot access /api/admin
      await request(app.getHttpServer())
        .get('/api/admin/stats')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(403);
    });

    it('GET /api/admin/stats - allows platform admin to access monitoring overview', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/stats')
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .expect(200);

      expect(res.body.users.total).toBeGreaterThanOrEqual(1);
      expect(res.body.workspaces.total).toBeGreaterThanOrEqual(1);
      expect(res.body.operations).toBeDefined();
    });

    it('GET /api/admin/users - lists platform users with search', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/users?search=Regular')
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
      expect(res.body.items[0].fullName).toContain('Regular');
    });

    it('GET /api/admin/users/:id - gets detailed user profile and memberships', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/admin/users/${regularUser.id}`)
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .expect(200);

      expect(res.body.id).toBe(regularUser.id);
      expect(res.body.memberships.length).toBeGreaterThanOrEqual(1);
      expect(res.body.memberships[0].workspaceName).toBe('Administration Test Household');
    });

    it('PATCH /api/admin/users/:id/status - suspends a user account', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/admin/users/${otherUser.id}/status`)
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .send({ isActive: false })
        .expect(200);

      expect(res.body.isActive).toBe(false);

      // Verify suspended user cannot log in
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: otherUser.email,
          password: 'Password123!',
        })
        .expect(401);

      // Reactivate user
      await request(app.getHttpServer())
        .patch(`/api/admin/users/${otherUser.id}/status`)
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .send({ isActive: true })
        .expect(200);
    });

    it('PATCH /api/admin/users/:id/status - prevents self-suspension of platform admin', async () => {
      await request(app.getHttpServer())
        .patch(`/api/admin/users/${platformAdminUser.id}/status`)
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .send({ isActive: false })
        .expect(400);
    });

    it('GET /api/admin/workspaces - lists platform workspaces with type filter', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/workspaces?type=HOUSEHOLD')
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
      expect(res.body.items[0].type).toBe('HOUSEHOLD');
    });

    it('PATCH /api/admin/workspaces/:id/status - updates workspace status to SUSPENDED', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/admin/workspaces/${workspaceId}/status`)
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .send({ status: 'SUSPENDED' })
        .expect(200);

      expect(res.body.status).toBe('SUSPENDED');

      // Restore to ACTIVE
      await request(app.getHttpServer())
        .patch(`/api/admin/workspaces/${workspaceId}/status`)
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .send({ status: 'ACTIVE' })
        .expect(200);
    });

    it('GET /api/admin/audit-logs - queries platform-wide audit log', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
      expect(res.body.total).toBeGreaterThanOrEqual(1);
    });

    it('GET /api/admin/roles - lists system and workspace roles', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/roles')
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .expect(200);

      expect(res.body.length).toBeGreaterThanOrEqual(5); // OWNER, MANAGER, RESIDENT, ROOMMATE, PROVIDER
      const roleNames = res.body.map((r: any) => r.name);
      expect(roleNames).toContain('OWNER');
      expect(roleNames).toContain('MANAGER');
    });
  });
});

