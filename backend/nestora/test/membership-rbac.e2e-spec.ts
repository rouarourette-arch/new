import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Membership and role management (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: { id: string; token: string };
  let target: { id: string; token: string };
  let manager: { id: string; token: string };
  let outsider: { id: string; token: string };
  let inactive: { id: string; token: string };
  let buildingId: string;
  let livingId: string;
  let residentMembershipId: string;
  let roommateMembershipId: string;
  let managerMembershipId: string;
  let inactiveMembershipId: string;
  const suffix = randomUUID();
  const workspaceIds: string[] = [];
  const userIds: string[] = [];

  beforeAll(async () => {
    const fixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const register = async (name: string, onboardingJourney?: 'OWNER') => {
      const response = await request(app.getHttpServer()).post('/api/auth/register').send({
        fullName: `B7 ${name}`,
        email: `b7_${name.toLowerCase()}_${suffix}@example.com`,
        password: 'Password123!B7',
        ...(onboardingJourney ? { onboardingJourney } : {}),
      }).expect(201);
      userIds.push(response.body.user.id);
      return { id: response.body.user.id as string, token: response.body.accessToken as string };
    };
    owner = await register('Owner', 'OWNER');
    target = await register('Target');
    manager = await register('Manager');
    outsider = await register('Outsider');
    inactive = await register('Inactive');

    const createWorkspace = async (name: string, type: 'BUILDING' | 'LIVING') => {
      const response = await request(app.getHttpServer()).post('/api/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send(type === 'BUILDING'
          ? { name: `B7 ${name} ${suffix}`, type, address: '8 Test Street', city: 'Tunis', numberOfFloors: 3 }
          : { name: `B7 ${name} ${suffix}`, type })
        .expect(201);
      workspaceIds.push(response.body.workspace.id);
      return response.body.workspace.id as string;
    };
    buildingId = await createWorkspace('Building', 'BUILDING');
    livingId = await createWorkspace('Living', 'LIVING');
    const globalRole = async (name: string) => {
      const role = await prisma.role.findFirst({ where: { workspaceId: null, name } });
      if (!role) throw new Error(`Global ${name} role is not seeded`);
      return role;
    };
    const resident = await globalRole('RESIDENT');
    const roommate = await globalRole('ROOMMATE');
    const managerRole = await globalRole('MANAGER');
    const addMembership = async (userId: string, workspaceId: string, roleId: string) => {
      const membership = await prisma.membership.create({ data: {
        userId, workspaceId, roleId, status: 'ACTIVE', joinedAt: new Date(),
      } });
      return membership.id;
    };
    residentMembershipId = await addMembership(target.id, buildingId, resident.id);
    roommateMembershipId = await addMembership(target.id, livingId, roommate.id);
    managerMembershipId = await addMembership(manager.id, buildingId, managerRole.id);
    inactiveMembershipId = await addMembership(inactive.id, buildingId, resident.id);
    const viewPermission = await prisma.permission.findUnique({ where: { code: 'workspace:view' } });
    if (!viewPermission) throw new Error('workspace:view permission is not seeded');
    const limitedRole = await prisma.role.create({
      data: {
        name: `B7_LIMITED_${suffix.slice(0, 8)}`,
        workspaceId: buildingId,
        isCustom: true,
        permissions: { connect: { id: viewPermission.id } },
      },
    });
    await addMembership(outsider.id, buildingId, limitedRole.id);
    await prisma.user.update({ where: { id: inactive.id }, data: { isActive: false } });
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

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('lets the OWNER list and retrieve workspace members with assigned roles and effective permissions', async () => {
    const list = await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/members`)
      .set(auth(owner.token)).expect(200);
    expect(list.body.members.some((item: any) => item.id === residentMembershipId && item.role.name === 'RESIDENT')).toBe(true);
    const detail = await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).expect(200);
    expect(detail.body.member.role.permissions).toContain('workspace:view');
  });

  it('blocks unrelated users from member and role data', async () => {
    await request(app.getHttpServer()).get(`/api/workspaces/${livingId}/members`).set(auth(outsider.token)).expect(403);
    await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/members`).set(auth(outsider.token)).expect(403);
    await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/members/${residentMembershipId}`).set(auth(outsider.token)).expect(403);
    await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/roles`).set(auth(outsider.token)).expect(403);
  });

  it('keeps the default MANAGER role separate from owner and platform privileges', async () => {
    const assignedRole = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: manager.id, workspaceId: buildingId } },
      include: { role: { include: { permissions: true } } },
    });
    const codes = assignedRole?.role.permissions.map((permission) => permission.code) ?? [];
    expect(codes).not.toContain('roles:assign');
    expect(codes).not.toContain('roles:customize');
    expect(codes).not.toContain('workspace:transfer_ownership');
    expect(codes).not.toContain('members:remove');
    expect(codes).not.toContain('members:review_join_requests');
    expect(codes.some((code) => code.startsWith('admin:'))).toBe(false);
    const roleOptions = await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/roles`)
      .set(auth(manager.token)).expect(200);
    expect(roleOptions.body.roles).toEqual([]);
  });

  it('allows the OWNER to promote RESIDENT to MANAGER and updates only this workspace', async () => {
    const roles = await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/roles`).set(auth(owner.token)).expect(200);
    const managerOption = roles.body.roles.find((role: any) => role.name === 'MANAGER');
    const result = await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ roleId: managerOption.id }).expect(200);
    expect(result.body.member.role.name).toBe('MANAGER');
    expect(result.body.member.role.permissions).toEqual(expect.arrayContaining(managerOption.permissions.map((permission: any) => permission.code)));
    expect(await prisma.auditLog.count({ where: { entityId: residentMembershipId, action: 'MEMBERSHIP_PROMOTED_TO_MANAGER' } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: target.id, workspaceId: buildingId, type: 'MEMBERSHIP_UPDATED' } })).toBe(1);
    const otherWorkspace = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: target.id, workspaceId: livingId } }, include: { role: true } });
    expect(otherWorkspace?.role.name).toBe('ROOMMATE');
  });

  it('does not offer or allow MANAGER assignment in a Living workspace', async () => {
    const roles = await request(app.getHttpServer()).get(`/api/workspaces/${livingId}/roles`).set(auth(owner.token)).expect(200);
    const managerOption = roles.body.roles.find((role: any) => role.name === 'MANAGER');
    expect(managerOption).toBeUndefined();
    const managerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } });
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}/members/${roommateMembershipId}`)
      .set(auth(owner.token)).send({ roleId: managerRole!.id }).expect(400);
  });

  it('lets the OWNER demote Managers to each workspace default role', async () => {
    const roles = await request(app.getHttpServer()).get(`/api/workspaces/${buildingId}/roles`).set(auth(owner.token)).expect(200);
    const residentRole = roles.body.roles.find((role: any) => role.name === 'RESIDENT');
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ roleId: residentRole.id }).expect(200)
      .expect(({ body }) => expect(body.member.role.name).toBe('RESIDENT'));
    // Model a pre-existing invalid membership to retain the OWNER's legacy
    // demotion workflow while new Living MANAGER assignments are blocked.
    const managerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } });
    await prisma.membership.update({ where: { id: roommateMembershipId }, data: { roleId: managerRole!.id } });
    const livingRoles = await request(app.getHttpServer()).get(`/api/workspaces/${livingId}/roles`).set(auth(owner.token)).expect(200);
    const roommateRole = livingRoles.body.roles.find((role: any) => role.name === 'ROOMMATE');
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}/members/${roommateMembershipId}`)
      .set(auth(owner.token)).send({ roleId: roommateRole.id }).expect(200)
      .expect(({ body }) => expect(body.member.role.name).toBe('ROOMMATE'));
    expect(await prisma.auditLog.count({ where: { workspaceId: buildingId, action: 'MEMBERSHIP_DEMOTED_FROM_MANAGER' } })).toBe(1);
  });

  it('rejects self role changes, manager role grants, direct OWNER assignment and platform roles', async () => {
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${managerMembershipId}`)
      .set(auth(manager.token)).send({ roleId: (await prisma.role.findFirst({ where: { workspaceId: null, name: 'RESIDENT' } }))?.id }).expect(400);
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(manager.token)).send({ roleId: (await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } }))?.id }).expect(403);
    const ownerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'OWNER' } });
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(manager.token)).send({ roleId: ownerRole?.id }).expect(403);
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ roleId: ownerRole?.id }).expect(400);
    const providerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'PROVIDER' } });
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ roleId: providerRole?.id }).expect(400);
  });

  it('prevents a Living MANAGER from changing or removing the OWNER, transferring ownership, or archiving the household', async () => {
    const managerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } });
    const roommateRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'ROOMMATE' } });
    expect(managerRole).not.toBeNull();
    expect(roommateRole).not.toBeNull();
    await prisma.membership.create({ data: {
      userId: manager.id,
      workspaceId: livingId,
      roleId: managerRole!.id,
      status: 'ACTIVE',
      joinedAt: new Date(),
    } });
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}`)
      .set(auth(owner.token)).send({ isDiscoverable: true, allowJoinRequests: true, allowProviderAssignments: true }).expect(200);
    const originalHousehold = await prisma.household.findUniqueOrThrow({ where: { workspaceId: livingId } });
    await request(app.getHttpServer()).patch(`/api/households/${livingId}`)
      .set(auth(manager.token)).send({ address: 'Manager verification address' }).expect(200);
    expect(await prisma.household.findUniqueOrThrow({ where: { workspaceId: livingId } }).then(item => item.address)).toBe('Manager verification address');
    await request(app.getHttpServer()).patch(`/api/households/${livingId}`)
      .set(auth(owner.token)).send({ address: originalHousehold.address }).expect(200);
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}`)
      .set(auth(manager.token)).send({ allowJoinRequests: false }).expect(200);
    expect(await prisma.workspace.findUniqueOrThrow({ where: { id: livingId } }).then(item => item.allowJoinRequests)).toBe(false);
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}`)
      .set(auth(owner.token)).send({ allowJoinRequests: true }).expect(200);
    const ownerMembership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: owner.id, workspaceId: livingId } },
    });
    expect(ownerMembership).not.toBeNull();

    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}/members/${ownerMembership!.id}`)
      .set(auth(manager.token)).send({ roleId: roommateRole!.id }).expect(400);
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}/members/${ownerMembership!.id}`)
      .set(auth(manager.token)).send({ status: 'SUSPENDED' }).expect(400);
    await request(app.getHttpServer()).delete(`/api/workspaces/${livingId}/members/${ownerMembership!.id}`)
      .set(auth(manager.token)).expect(403);
    await request(app.getHttpServer()).post(`/api/workspaces/${livingId}/transfer-ownership`)
      .set(auth(manager.token)).send({ targetUserId: target.id }).expect(403);
    await request(app.getHttpServer()).delete(`/api/workspaces/${livingId}`)
      .set(auth(manager.token)).expect(403);
  });

  it('keeps custom roles scoped to one workspace', async () => {
    const created = await request(app.getHttpServer()).post(`/api/workspaces/${buildingId}/roles`)
      .set(auth(owner.token)).send({ name: `B7_CUSTOM_${suffix.slice(0, 8)}`, permissionCodes: ['maintenance:view'] }).expect(201);
    const changed = await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ roleId: created.body.role.id }).expect(200);
    expect(changed.body.member.role.isCustom).toBe(true);
    await request(app.getHttpServer()).patch(`/api/workspaces/${livingId}/members/${roommateMembershipId}`)
      .set(auth(owner.token)).send({ roleId: created.body.role.id }).expect(404);
    expect(await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: target.id, workspaceId: livingId } }, include: { role: true } }).then((item) => item?.role.name)).toBe('ROOMMATE');
  });

  it('keeps MANAGER and elevated custom roles out of invitations', async () => {
    const managerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } });
    const ownerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'OWNER' } });
    await request(app.getHttpServer()).post(`/api/workspaces/${buildingId}/invitations`)
      .set(auth(owner.token))
      .send({ email: `b7_forbidden_owner_${suffix}@example.com`, roleId: ownerRole?.id })
      .expect(403);
    await request(app.getHttpServer()).post(`/api/workspaces/${buildingId}/invitations`)
      .set(auth(manager.token))
      .send({ email: `b7_forbidden_manager_${suffix}@example.com`, roleId: managerRole?.id })
      .expect(403);

    const elevatedRole = await request(app.getHttpServer()).post(`/api/workspaces/${buildingId}/roles`)
      .set(auth(owner.token))
      .send({ name: `B7_ARCHIVE_${suffix.slice(0, 8)}`, permissionCodes: ['workspace:archive'] })
      .expect(201);
    await request(app.getHttpServer()).post(`/api/workspaces/${buildingId}/invitations`)
      .set(auth(manager.token))
      .send({ email: `b7_forbidden_custom_${suffix}@example.com`, roleId: elevatedRole.body.role.id })
      .expect(403);
  });

  it('suspends and explicitly restores memberships with audit and notification records', async () => {
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ status: 'SUSPENDED' }).expect(200);
    expect(await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: target.id, workspaceId: buildingId } } }).then((item) => item?.status)).toBe('SUSPENDED');
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ status: 'ACTIVE' }).expect(200);
    expect(await prisma.auditLog.count({ where: { entityId: residentMembershipId, action: 'MEMBERSHIP_RESTORED' } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: target.id, workspaceId: buildingId, type: 'MEMBERSHIP_UPDATED' } })).toBeGreaterThanOrEqual(2);
  });

  it('does not assign workspace roles to inactive users', async () => {
    const managerRole = await prisma.role.findFirst({ where: { workspaceId: null, name: 'MANAGER' } });
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${inactiveMembershipId}`)
      .set(auth(owner.token)).send({ roleId: managerRole?.id }).expect(409);
  });

  it('uses the existing remove route and never allows the OWNER to be removed', async () => {
    await request(app.getHttpServer()).delete(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).expect(200);
    await request(app.getHttpServer()).patch(`/api/workspaces/${buildingId}/members/${residentMembershipId}`)
      .set(auth(owner.token)).send({ status: 'ACTIVE' }).expect(409);
    const ownerMembership = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: owner.id, workspaceId: buildingId } } });
    await request(app.getHttpServer()).delete(`/api/workspaces/${buildingId}/members/${ownerMembership?.id}`)
      .set(auth(owner.token)).expect(400);
  });
});
