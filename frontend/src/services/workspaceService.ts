/**
 * Workspace Service
 * Connects frontend workspace, membership, and invitation management
 * to the NestJS backend endpoints:
 * - GET    /api/workspaces
 * - POST   /api/workspaces
 * - GET    /api/workspaces/:id
 * - GET    /api/workspaces/:id/select
 * - PATCH  /api/workspaces/:id
 * - GET    /api/workspaces/:workspaceId/members
 * - PATCH  /api/workspaces/:workspaceId/members/:id
 * - DELETE /api/workspaces/:workspaceId/members/:id
 * - POST   /api/workspaces/:workspaceId/invitations
 * - GET    /api/workspaces/:workspaceId/invitations
 * - GET    /api/workspaces/:workspaceId/roles
 */

import { apiClient } from './apiClient';
import { Workspace, WorkspaceMember, UserRole, WorkspaceType } from '../types';

export function mapRole(rawRole?: string): UserRole {
  if (!rawRole) return 'RESIDENT';
  if (rawRole === 'OWNER') return 'WORKSPACE_OWNER';
  if (rawRole === 'MANAGER') return 'WORKSPACE_MANAGER';
  if (
    rawRole === 'PLATFORM_ADMIN' ||
    rawRole === 'WORKSPACE_OWNER' ||
    rawRole === 'WORKSPACE_MANAGER' ||
    rawRole === 'RESIDENT' ||
    rawRole === 'ROOMMATE' ||
    rawRole === 'PROVIDER'
  ) {
    return rawRole as UserRole;
  }
  return 'RESIDENT';
}

export interface CreateWorkspaceDTO {
  name: string;
  type: WorkspaceType;
  description?: string;
  address?: string;
  city?: string;
  numberOfFloors?: number;
}

export interface InviteMemberDTO {
  name?: string;
  email: string;
  role?: UserRole;
  unitOrRoom?: string;
}

export const workspaceService = {
  async getWorkspaces(): Promise<Workspace[]> {
    const res = await apiClient.get<{ workspaces: any[] }>('/workspaces');
    return (res.workspaces || []).map((ws: any) => {
      const isBuilding = !!ws.building || ws.type === 'BUILDING';
      const roleStr = ws.myMembership?.role || ws.memberships?.[0]?.role?.name;
      const userRole = mapRole(roleStr || (isBuilding ? 'RESIDENT' : 'ROOMMATE'));
      const address = ws.building
        ? `${ws.building.address}${ws.building.city ? `, ${ws.building.city}` : ''}`
        : ws.household?.address || 'Tunis, Tunisia';
      const membersCount = ws.memberCount ?? ws.memberships?.length ?? 1;

      return {
        id: ws.id,
        name: ws.name,
        type: (isBuilding ? 'BUILDING' : 'LIVING') as WorkspaceType,
        role: userRole,
        address,
        unitsCount: ws.building?.numberOfFloors ? ws.building.numberOfFloors * 4 : undefined,
        membersCount,
        avatar: isBuilding ? '🏢' : '🏡',
        plan: isBuilding ? 'Enterprise Property' : 'Pro Resident',
        activeSince: ws.createdAt ? new Date(ws.createdAt).toISOString().split('T')[0] : '2026-01-01',
      };
    });
  },

  async createWorkspace(dto: CreateWorkspaceDTO): Promise<Workspace> {
    const res = await apiClient.post<{ workspace: any }>('/workspaces', {
      name: dto.name,
      type: dto.type === 'BUILDING' ? 'BUILDING' : 'HOUSEHOLD',
      description: dto.description,
      address: dto.address || (dto.type === 'BUILDING' ? 'Avenue Habib Bourguiba' : undefined),
      city: dto.city || (dto.type === 'BUILDING' ? 'Tunis' : undefined),
      numberOfFloors: dto.numberOfFloors || (dto.type === 'BUILDING' ? 4 : undefined),
    });

    const ws = res.workspace;
    const isBuilding = dto.type === 'BUILDING';
    return {
      id: ws.id,
      name: ws.name,
      type: dto.type,
      role: 'WORKSPACE_OWNER',
      address: dto.address || (dto.city ? `${dto.address || 'Tunis'}, ${dto.city}` : 'Tunis, Tunisia'),
      membersCount: 1,
      avatar: isBuilding ? '🏢' : '🏡',
      plan: isBuilding ? 'Enterprise Property' : 'Pro Resident',
      activeSince: new Date().toISOString().split('T')[0],
    };
  },

  async selectWorkspace(workspaceId: string): Promise<Workspace> {
    const res = await apiClient.get<{ workspace: any }>(`/workspaces/${workspaceId}/select`);
    const ws = res.workspace;
    const isBuilding = !!ws.building || ws.type === 'BUILDING';
    const roleStr = ws.myMembership?.role || ws.memberships?.[0]?.role?.name;
    const roleName = mapRole(roleStr || 'OWNER');
    const address = ws.building
      ? `${ws.building.address}${ws.building.city ? `, ${ws.building.city}` : ''}`
      : ws.household?.address || 'Tunis, Tunisia';

    return {
      id: ws.id,
      name: ws.name,
      type: (isBuilding ? 'BUILDING' : 'LIVING') as WorkspaceType,
      role: roleName,
      address,
      membersCount: ws.memberCount ?? ws.memberships?.length ?? 1,
      unitsCount: ws.building?.numberOfFloors ? ws.building.numberOfFloors * 4 : undefined,
      avatar: isBuilding ? '🏢' : '🏡',
      plan: isBuilding ? 'Enterprise Property' : 'Pro Resident',
      activeSince: ws.createdAt ? new Date(ws.createdAt).toISOString().split('T')[0] : '2026-01-01',
    };
  },

  async getMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    const res = await apiClient.get<{ members: any[] }>(`/workspaces/${workspaceId}/members`);
    return (res.members || []).map((m: any) => ({
      id: m.id,
      userId: m.userId || m.user?.id,
      name: m.user?.fullName || m.user?.name || 'Workspace Member',
      firstName: m.user?.firstName || (m.user?.fullName ? m.user.fullName.split(' ')[0] : 'Member'),
      lastName: m.user?.lastName || (m.user?.fullName ? m.user.fullName.split(' ').slice(1).join(' ') : ''),
      email: m.user?.email || '',
      avatarUrl: m.user?.avatar || '',
      role: (m.role?.name || 'RESIDENT') as UserRole,
      unitOrRoom: m.unitOrRoom || 'Unit Main',
      joinedDate: m.joinedAt ? new Date(m.joinedAt).toISOString().split('T')[0] : '2026-01-01',
      status: (m.status === 'ACTIVE' ? 'ACTIVE' : m.status === 'PENDING' ? 'INVITED' : 'PAUSED') as 'ACTIVE' | 'INVITED' | 'PAUSED',
      phone: m.user?.phone || '+1 (555) 000-0000',
      bio: m.user?.bio || 'Active community member.',
    }));
  },

  async getRoles(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ roles: any[] }>(`/workspaces/${workspaceId}/roles`);
    return res.roles || [];
  },

  async inviteMember(workspaceId: string, dto: InviteMemberDTO): Promise<WorkspaceMember> {
    const res = await apiClient.post<{ invitation: any }>(`/workspaces/${workspaceId}/invitations`, {
      email: dto.email.trim().toLowerCase(),
    });

    const inv = res.invitation || {};
    return {
      id: inv.id || `inv_${Date.now()}`,
      userId: inv.invitedUserId || '',
      name: dto.name || dto.email.split('@')[0],
      email: dto.email,
      avatarUrl: '',
      role: dto.role || 'RESIDENT',
      unitOrRoom: dto.unitOrRoom || 'Pending Unit',
      joinedDate: new Date().toISOString().split('T')[0],
      status: 'INVITED',
    };
  },

  async updateMemberRole(workspaceId: string, memberId: string, roleName: UserRole): Promise<void> {
    // Look up roleId from available roles
    const roles = await this.getRoles(workspaceId);
    const targetRole = roles.find((r) => r.name === roleName) || roles[0];
    if (targetRole) {
      await apiClient.patch(`/workspaces/${workspaceId}/members/${memberId}`, {
        roleId: targetRole.id,
      });
    }
  },

  async updateWorkspace(
    workspaceId: string,
    dto: { name?: string; description?: string; address?: string; city?: string; numberOfFloors?: number }
  ): Promise<Workspace> {
    const res = await apiClient.patch<{ workspace: any }>(`/workspaces/${workspaceId}`, dto);
    const ws = res.workspace;
    const isBuilding = !!ws.building || ws.type === 'BUILDING';
    const roleStr = ws.myMembership?.role || ws.memberships?.[0]?.role?.name;
    const userRole = mapRole(roleStr || (isBuilding ? 'RESIDENT' : 'ROOMMATE'));
    const address = ws.building
      ? `${ws.building.address}${ws.building.city ? `, ${ws.building.city}` : ''}`
      : ws.household?.address || 'Tunis, Tunisia';

    return {
      id: ws.id,
      name: ws.name,
      type: (isBuilding ? 'BUILDING' : 'LIVING') as WorkspaceType,
      role: userRole,
      address,
      city: ws.building?.city,
      numberOfFloors: ws.building?.numberOfFloors,
      description: ws.description,
      unitsCount: ws.building?.numberOfFloors ? ws.building.numberOfFloors * 4 : undefined,
      membersCount: ws.memberCount ?? ws.memberships?.length ?? 1,
      avatar: isBuilding ? '🏢' : '🏡',
      plan: isBuilding ? 'Enterprise Property' : 'Pro Resident',
      activeSince: ws.createdAt ? new Date(ws.createdAt).toISOString().split('T')[0] : '2026-01-01',
    };
  },

  async deleteWorkspace(workspaceId: string): Promise<void> {
    await apiClient.delete(`/workspaces/${workspaceId}`);
  },

  async transferOwnership(workspaceId: string, targetUserId: string): Promise<any> {
    const res = await apiClient.post(`/workspaces/${workspaceId}/transfer-ownership`, { targetUserId });
    return res;
  },

  async removeMember(workspaceId: string, memberId: string): Promise<void> {
    await apiClient.delete(`/workspaces/${workspaceId}/members/${memberId}`);
  },

  async getInvitations(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ invitations: any[] }>(`/workspaces/${workspaceId}/invitations`);
    return res.invitations || [];
  },

  async resendInvitation(workspaceId: string, invitationId: string): Promise<any> {
    return apiClient.post(`/workspaces/${workspaceId}/invitations/${invitationId}/resend`, {});
  },

  async revokeInvitation(workspaceId: string, invitationId: string): Promise<any> {
    return apiClient.delete(`/workspaces/${workspaceId}/invitations/${invitationId}`);
  },

  async getInvitationByToken(token: string): Promise<any> {
    const res = await apiClient.get<{ invitation: any }>(`/invitations/${token}`);
    return res.invitation;
  },

  async acceptInvitation(token: string): Promise<any> {
    return apiClient.post(`/invitations/${token}/accept`, {});
  },

  async rejectInvitation(token: string): Promise<any> {
    return apiClient.post(`/invitations/${token}/reject`, {});
  },
};
