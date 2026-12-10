import { InvitationsService } from './invitations.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';

describe('InvitationsService', () => {
  let service: InvitationsService;
  let mockPrisma: any;
  let mockNotifications: any;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      workspace: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        upsert: vi.fn(),
      },
      invitation: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      notification: {
        create: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      role: {
        findFirst: vi.fn(),
      },
      platformAdmin: { findUnique: vi.fn().mockResolvedValue(null) },
    };

    mockNotifications = { createNotificationInTransaction: vi.fn() };

    service = new InvitationsService(mockPrisma, mockNotifications);
  });

  describe('create', () => {
    it('generates secure token, sets 7-day expiration and creates invitation', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Building Test',
        status: 'ACTIVE',
        building: { address: 'Avenue 1' },
        household: null,
      });
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'role-resident-id',
        name: 'RESIDENT',
        workspaceId: null,
        permissions: [],
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'existing-u1',
        email: 'invitee@test.com',
      });
      mockPrisma.membership.findUnique
        .mockResolvedValueOnce(null) // invitee has no previous membership
        .mockResolvedValueOnce({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
      mockPrisma.invitation.findFirst.mockResolvedValue(null); // no active invite
      mockPrisma.invitation.create.mockResolvedValue({
        id: 'inv-1',
        email: 'invitee@test.com',
        token: 'mock-token',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      const result = await service.create('ws-1', 'inviter-id', {
        email: 'INVITEE@TEST.COM',
      });

      expect(result.id).toBe('inv-1');
      expect(mockPrisma.invitation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'invitee@test.com',
            workspaceId: 'ws-1',
            status: 'PENDING',
          }),
        }),
      );
      expect(mockNotifications.createNotificationInTransaction).toHaveBeenCalledWith(
        mockPrisma,
        'existing-u1',
        'Workspace Invitation',
        expect.stringContaining('Building Test'),
        'INVITATION',
        'ws-1',
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'INVITATION_CREATED',
          }),
        }),
      );
    });

    it('rejects inviting a user who is already an active member', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({ id: 'ws-1', status: 'ACTIVE', building: { workspaceId: 'ws-1' }, household: null });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'existing-u1',
        email: 'active@test.com',
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
      });

      await expect(
        service.create('ws-1', 'inviter-id', { email: 'active@test.com' }),
      ).rejects.toThrow(ConflictException);
    });

    it('does not let a MANAGER invite OWNER, MANAGER, or unheld custom permissions', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1', name: 'Building', status: 'ACTIVE',
        building: { workspaceId: 'ws-1' }, household: null,
      });
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.platformAdmin.findUnique.mockResolvedValue(null);
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: { name: 'MANAGER', permissions: [{ code: 'members:invite' }, { code: 'workspace:view' }] },
      });
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'custom-role', name: 'CUSTOM_ARCHIVER', workspaceId: 'ws-1',
        permissions: [{ code: 'workspace:archive' }],
      });
      await expect(service.create('ws-1', 'manager-id', {
        email: 'invitee@example.com', roleId: 'custom-role',
      })).rejects.toThrow(ForbiddenException);

      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'manager-role', name: 'MANAGER', workspaceId: null, permissions: [],
      });
      await expect(service.create('ws-1', 'manager-id', {
        email: 'another@example.com', roleId: 'manager-role',
      })).rejects.toThrow(ForbiddenException);
    });

    it('keeps PROVIDER out of the general workspace invitation system', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({ id: 'building-1', status: 'ACTIVE', building: { workspaceId: 'building-1' }, household: null });
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.role.findFirst.mockResolvedValue({ id: 'provider-role', name: 'PROVIDER', workspaceId: null, permissions: [] });
      await expect(service.create('building-1', 'owner-1', { email: 'provider@example.test', roleId: 'provider-role' })).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.invitation.create).not.toHaveBeenCalled();
    });
  });

  describe('accept', () => {
    it('accepts invitation, creates active membership with default specialization role', async () => {
      const mockInvite = {
        id: 'inv-1',
        email: 'newuser@test.com',
        workspaceId: 'ws-1',
        roleId: 'role-resident-id',
        role: {
          id: 'role-resident-id',
          name: 'RESIDENT',
          workspaceId: null,
          permissions: [],
        },
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 100000),
        workspace: {
          id: 'ws-1',
          status: 'ACTIVE',
          building: { address: 'Avenue 1' },
          household: null,
        },
      };
      mockPrisma.invitation.findUnique.mockResolvedValue(mockInvite);
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'role-resident-id',
        name: 'RESIDENT',
        workspaceId: null,
        permissions: [],
      });
      mockPrisma.membership.findUnique.mockResolvedValue(null);
      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-new',
        role: { name: 'RESIDENT' },
      });
      mockPrisma.invitation.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.accept(
        'valid-token',
        'user-1',
        'newuser@test.com',
      );

      expect(result.message).toContain('accepted successfully');
      expect(result.role).toBe('RESIDENT');
      expect(mockPrisma.membership.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            workspaceId: 'ws-1',
            roleId: 'role-resident-id',
            status: 'ACTIVE',
          }),
        }),
      );
      expect(mockPrisma.invitation.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'ACCEPTED',
          }),
        }),
      );
      expect(mockPrisma.invitation.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: createHash('sha256').update('valid-token').digest('hex') } }));
    });

    it('rejects if current user email does not match invitation email', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        email: 'recipient@test.com',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 100000),
      });

      await expect(
        service.accept('valid-token', 'user-2', 'hacker@test.com'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects if invitation is expired', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        email: 'expired@test.com',
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 100000),
      });

      await expect(
        service.accept('token-exp', 'user-1', 'expired@test.com'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('token handling and lifecycle', () => {
    it('hashes preview tokens and returns a safe workspace projection', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', email: 'recipient@example.com', status: 'PENDING', expiresAt: new Date(Date.now() + 100000),
        role: { id: 'resident', name: 'RESIDENT' }, invitedBy: { fullName: 'Owner' },
        workspace: { id: 'ws-1', name: 'Building', building: { workspaceId: 'ws-1' }, household: null },
      });
      const result = await service.getByToken('raw-secret');
      expect(mockPrisma.invitation.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: createHash('sha256').update('raw-secret').digest('hex') } }));
      expect(result.workspace).toEqual({ id: 'ws-1', name: 'Building', type: 'BUILDING', workspaceType: 'BUILDING' });
      expect(result.workspace).not.toHaveProperty('details');
    });


    it('rotates the token on resend and persists only its hash', async () => {
      mockPrisma.invitation.findFirst.mockResolvedValue({ id: 'inv-1', email: 'recipient@example.com', status: 'PENDING', expiresAt: new Date(Date.now() + 100000), tokenHash: 'old-hash', invitedUserId: null });
      const result = await service.resend('ws-1', 'inv-1', 'owner-1');
      const replacementHash = mockPrisma.invitation.updateMany.mock.calls[0][0].data.tokenHash;
      expect(replacementHash).toBe(createHash('sha256').update(result.invitation.token).digest('hex'));
      expect(replacementHash).not.toBe('old-hash');
    });

    it('does not create a membership when a concurrent acceptance loses its claim', async () => {
      mockPrisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', email: 'newuser@test.com', workspaceId: 'ws-1', roleId: 'role-r', status: 'PENDING', expiresAt: new Date(Date.now() + 100000),
        role: { id: 'role-r', name: 'RESIDENT', workspaceId: null, isCustom: false, permissions: [] },
        workspace: { id: 'ws-1', name: 'Building', status: 'ACTIVE', building: { workspaceId: 'ws-1' }, household: null },
      });
      mockPrisma.membership.findUnique.mockResolvedValue(null);
      mockPrisma.invitation.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.accept('raw-token', 'user-1', 'newuser@test.com')).rejects.toThrow(ConflictException);
      expect(mockPrisma.membership.create).not.toHaveBeenCalled();
    });
  });

  describe('revoke', () => {
    it('revokes pending invitation', async () => {
      mockPrisma.invitation.findFirst.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        workspaceId: 'ws-1',
      });
      mockPrisma.invitation.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.revoke('ws-1', 'inv-1', 'admin-id');
      expect(result.message).toContain('revoked successfully');
      expect(mockPrisma.invitation.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'REVOKED' },
        }),
      );
    });
  });
});

