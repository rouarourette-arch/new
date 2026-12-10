import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Living invitation registration and acceptance (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerToken: string;
  let ownerId: string;
  let workspaceId: string;
  let inviteeEmail: string;
  let invitationId: string;
  let invitationToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const owner = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'Living Owner', email: `living_owner_${Date.now()}@example.com`, password: 'Password123!', onboardingJourney: 'OWNER' }).expect(201);
    ownerToken = owner.body.accessToken;
    ownerId = owner.body.user.id;
    const workspace = await request(app.getHttpServer()).post('/api/workspaces').set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Invitation Living Home', type: 'LIVING' }).expect(201);
    workspaceId = workspace.body.workspace.id;
    inviteeEmail = `new_living_invitee_${Date.now()}@example.com`;
    const created = await request(app.getHttpServer()).post(`/api/workspaces/${workspaceId}/invitations`).set('Authorization', `Bearer ${ownerToken}`).send({ email: inviteeEmail }).expect(201);
    invitationId = created.body.invitation.id;
    invitationToken = created.body.invitation.token;
  });

  afterAll(async () => { await app.close(); });

  it('registers an account only, then accepts the invitation into the intended Living workspace', async () => {
    const preview = await request(app.getHttpServer()).get(`/api/invitations/${invitationToken}`).expect(200);
    expect(preview.body.invitation.workspace.type).toBe('HOUSEHOLD');
    expect(preview.body.invitation.workspace.workspaceType).toBe('LIVING');
    expect(preview.body.invitation.role.name).toBe('ROOMMATE');
    expect(preview.body.invitation.invitedBy.fullName).toBe('Living Owner');

    const registered = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'New Living Member', email: inviteeEmail, password: 'Password123!' }).expect(201);
    const token = registered.body.accessToken;
    expect((await request(app.getHttpServer()).get('/api/workspaces').set('Authorization', `Bearer ${token}`).expect(200)).body.workspaces).toEqual([]);
    expect(await prisma.membership.count({ where: { userId: registered.body.user.id } })).toBe(0);

    const accepted = await request(app.getHttpServer()).post(`/api/invitations/${invitationToken}/accept`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(accepted.body).toMatchObject({ workspaceId, role: 'ROOMMATE', workspaceType: 'LIVING', workspace: { id: workspaceId, type: 'LIVING' } });
    const workspaces = (await request(app.getHttpServer()).get('/api/workspaces').set('Authorization', `Bearer ${token}`).expect(200)).body.workspaces;
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0].myMembership.role).toBe('ROOMMATE');

    const auditEvents = await prisma.auditLog.findMany({ where: { entityType: 'INVITATION', entityId: invitationId, action: { in: ['INVITATION_CREATED', 'INVITATION_ACCEPTED'] } } });
    expect(auditEvents.map(event => event.action)).toEqual(expect.arrayContaining(['INVITATION_CREATED', 'INVITATION_ACCEPTED']));
    expect(await prisma.notification.count({ where: { userId: ownerId, workspaceId, type: 'INVITATION_ACCEPTED' } })).toBe(1);
  });

  it('prevents duplicate pending invites, rotates resend tokens, and revokes the replacement', async () => {
    const email = `lifecycle_${Date.now()}@example.com`;
    const created = await request(app.getHttpServer()).post(`/api/workspaces/${workspaceId}/invitations`).set('Authorization', `Bearer ${ownerToken}`).send({ email }).expect(201);
    const oldToken = created.body.invitation.token;
    const id = created.body.invitation.id;
    await request(app.getHttpServer()).post(`/api/workspaces/${workspaceId}/invitations`).set('Authorization', `Bearer ${ownerToken}`).send({ email: email.toUpperCase() }).expect(409);

    const resent = await request(app.getHttpServer()).post(`/api/workspaces/${workspaceId}/invitations/${id}/resend`).set('Authorization', `Bearer ${ownerToken}`).expect(200);
    const freshToken = resent.body.invitation.token;
    expect(freshToken).not.toBe(oldToken);
    await request(app.getHttpServer()).get(`/api/invitations/${oldToken}`).expect(404);
    await request(app.getHttpServer()).delete(`/api/workspaces/${workspaceId}/invitations/${id}`).set('Authorization', `Bearer ${ownerToken}`).expect(200);
    const preview = await request(app.getHttpServer()).get(`/api/invitations/${freshToken}`).expect(200);
    expect(preview.body.invitation.status).toBe('REVOKED');
  });

  it('marks rejected and expired invitations unusable', async () => {
    const rejected = await request(app.getHttpServer()).post(`/api/workspaces/${workspaceId}/invitations`).set('Authorization', `Bearer ${ownerToken}`).send({ email: `rejected_${Date.now()}@example.com` }).expect(201);
    const rejectedToken = rejected.body.invitation.token;
    await request(app.getHttpServer()).post(`/api/invitations/${rejectedToken}/reject`).expect(200);
    expect((await request(app.getHttpServer()).get(`/api/invitations/${rejectedToken}`).expect(200)).body.invitation.status).toBe('REJECTED');

    const expired = await request(app.getHttpServer()).post(`/api/workspaces/${workspaceId}/invitations`).set('Authorization', `Bearer ${ownerToken}`).send({ email: `expired_${Date.now()}@example.com` }).expect(201);
    await prisma.invitation.update({ where: { id: expired.body.invitation.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app.getHttpServer()).get(`/api/invitations/${expired.body.invitation.token}`).expect(400);
    expect((await prisma.invitation.findUnique({ where: { id: expired.body.invitation.id } }))?.status).toBe('EXPIRED');
  });
});
