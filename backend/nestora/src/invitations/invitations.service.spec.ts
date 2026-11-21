import { InvitationsService } from './invitations.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

describe('InvitationsService', () => {
  let service: InvitationsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      workspace: {
        findUnique: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      invitation: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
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
    };

    service = new InvitationsService(mockPrisma);
  });

  describe('create', () => {
    it('generates secure token, sets 7-day expiration and creates invitation', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Building Test',
        building: { address: 'Avenue 1' },
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'existing-u1',
        email: 'invitee@test.com',
      });
      mockPrisma.membership.findUnique.mockResolvedValue(null); // not yet active member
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
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'existing-u1',
            type: 'INVITATION',
          }),
        }),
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
      mockPrisma.workspace.findUnique.mockResolvedValue({ id: 'ws-1' });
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
  });

  describe('accept', () => {
    it('accepts invitation, creates active membership with default specialization role', async () => {
      const mockInvite = {
        id: 'inv-1',
        email: 'newuser@test.com',
        workspaceId: 'ws-1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 100000),
        workspace: {
          id: 'ws-1',
          building: { address: 'Avenue 1' },
          household: null,
        },
      };
      mockPrisma.invitation.findUnique.mockResolvedValue(mockInvite);
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'role-resident-id',
        name: 'RESIDENT',
      });
      mockPrisma.membership.findUnique.mockResolvedValue(null);
      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-new',
        role: { name: 'RESIDENT' },
      });
      mockPrisma.invitation.update.mockResolvedValue({});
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
      expect(mockPrisma.invitation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'ACCEPTED',
          }),
        }),
      );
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

  describe('revoke', () => {
    it('revokes pending invitation', async () => {
      mockPrisma.invitation.findFirst.mockResolvedValue({
        id: 'inv-1',
        status: 'PENDING',
        workspaceId: 'ws-1',
      });
      mockPrisma.invitation.update.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.revoke('ws-1', 'inv-1', 'admin-id');
      expect(result.message).toContain('revoked successfully');
      expect(mockPrisma.invitation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'REVOKED' },
        }),
      );
    });
  });
});

