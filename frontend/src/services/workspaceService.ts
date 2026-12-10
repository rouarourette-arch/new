
/**
 * Workspace Service
 * Connects frontend workspace, membership, and invitation management
 * to the NestJS backend endpoints.
 */

import { apiClient } from './apiClient';
import { filterPermissionsForWorkspace } from './workspacePermissionApplicability';
import {
  Workspace,
  WorkspaceMember,
  UserRole,
  WorkspaceType,
} from '../types';

type ApiRecord = Record<string, any>;

function getRoleName(rawRole: unknown): string | undefined {
  if (typeof rawRole === 'string') {
    return rawRole;
  }

  if (rawRole && typeof rawRole === 'object') {
    const role = rawRole as ApiRecord;

    if (typeof role.name === 'string') {
      return role.name;
    }
  }

  return undefined;
}

export function mapRole(rawRole?: string): UserRole {
  if (!rawRole) {
    throw new Error('Workspace membership role is missing from the backend response.');
  }

  const normalizedRole = rawRole.toUpperCase();

  switch (normalizedRole) {
    case 'OWNER':
      return 'WORKSPACE_OWNER';

    case 'MANAGER':
      return 'WORKSPACE_MANAGER';

    case 'PLATFORM_ADMIN':
    case 'WORKSPACE_OWNER':
    case 'WORKSPACE_MANAGER':
    case 'RESIDENT':
    case 'ROOMMATE':
    case 'PROVIDER':
      return normalizedRole as UserRole;

    default:
      throw new Error(`Unsupported workspace role: ${rawRole}`);
  }
}

function mapWorkspaceType(workspace: ApiRecord): WorkspaceType {
  if (workspace.type === 'BUILDING' || workspace.building) {
    return 'BUILDING';
  }

  if (
    workspace.type === 'HOUSEHOLD' ||
    workspace.type === 'LIVING' ||
    workspace.household
  ) {
    return 'LIVING';
  }

  throw new Error(
    `Cannot determine workspace type for workspace ${workspace.id ?? ''}.`,
  );
}

function formatDate(value: unknown): string | undefined {
  if (!value) return undefined;

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  return date.toISOString().split('T')[0];
}

function getWorkspaceRole(workspace: ApiRecord): UserRole {
  if (typeof workspace.myMembership?.role !== 'string') {
    throw new Error('Workspace response is missing the current user membership role.');
  }
  return mapRole(workspace.myMembership.role);
}

function getWorkspaceAddress(workspace: ApiRecord): string | undefined {
  const address =
    workspace.building?.address ??
    workspace.household?.address ??
    workspace.address;

  const city =
    workspace.building?.city ??
    workspace.household?.city ??
    workspace.city;

  if (typeof address !== 'string' || !address.trim()) {
    return typeof city === 'string' && city.trim()
      ? city.trim()
      : undefined;
  }

  if (typeof city === 'string' && city.trim()) {
    return `${address.trim()}, ${city.trim()}`;
  }

  return address.trim();
}

function getMembersCount(workspace: ApiRecord): number | undefined {
  if (typeof workspace.memberCount === 'number') {
    return workspace.memberCount;
  }

  if (Array.isArray(workspace.memberships)) {
    return workspace.memberships.length;
  }

  return undefined;
}

function getUnitsCount(workspace: ApiRecord): number | undefined {
  const building = workspace.building;

  if (typeof building?.unitsCount === 'number') {
    return building.unitsCount;
  }

  if (typeof workspace.unitsCount === 'number') {
    return workspace.unitsCount;
  }

  if (Array.isArray(building?.units)) {
    return building.units.length;
  }

  return undefined;
}

function mapWorkspace(workspace: ApiRecord): Workspace {
  if (!workspace?.id || !workspace?.name) {
    throw new Error('Invalid workspace data received from the backend.');
  }

  const type = mapWorkspaceType(workspace);

  const role = getWorkspaceRole(workspace);
  const permissions = workspace.myMembership?.permissions;

  const address = getWorkspaceAddress(workspace);
  const city =
    workspace.building?.city ??
    workspace.household?.city ??
    workspace.city;

  const numberOfFloors = workspace.building?.numberOfFloors;

  const membersCount = getMembersCount(workspace);
  const unitsCount = getUnitsCount(workspace);
  const activeSince = formatDate(workspace.createdAt);

  return {
    id: workspace.id,
    name: workspace.name,
    type,
    role,
    ...(Array.isArray(permissions) && permissions.every((item: unknown) => typeof item === 'string')
      ? { permissions }
      : {}),

    ...(address ? { address } : {}),
    ...(typeof city === 'string' ? { city } : {}),
    ...(typeof numberOfFloors === 'number' ? { numberOfFloors } : {}),
    ...(typeof workspace.description === 'string'
      ? { description: workspace.description }
      : {}),
    ...(typeof workspace.isDiscoverable === 'boolean' ? { isDiscoverable: workspace.isDiscoverable } : {}),
    ...(typeof workspace.allowJoinRequests === 'boolean' ? { allowJoinRequests: workspace.allowJoinRequests } : {}),
    ...(typeof workspace.allowProviderAssignments === 'boolean' ? { allowProviderAssignments: workspace.allowProviderAssignments } : {}),
    ...(typeof unitsCount === 'number' ? { unitsCount } : {}),
    ...(typeof membersCount === 'number' ? { membersCount } : {}),
    ...(activeSince ? { activeSince } : {}),
  };
}

function mapMemberStatus(status: unknown): WorkspaceMember['status'] {
  switch (status) {
    case 'ACTIVE':
      return 'ACTIVE';
    case 'PENDING':
    case 'INVITED':
      return 'INVITED';
    case 'SUSPENDED':
      return 'SUSPENDED';
    case 'LEFT':
      return 'LEFT';

    default:
      throw new Error(`Unsupported membership status: ${String(status)}`);
  }
}

function getBackendRoleName(role: string): string {
  switch (role) {
    case 'WORKSPACE_OWNER':
      return 'OWNER';

    case 'WORKSPACE_MANAGER':
      return 'MANAGER';

    default:
      return role;
  }
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'REVOKED';

export interface BackendInvitationResponse {
  id: string;
  email: string;
  status: InvitationStatus;
  expiresAt: string;
  role: {
    id: string;
    name: string;
  };
  invitedBy?: {
    fullName: string;
  } | null;
  workspace: {
    id: string;
    name: string;
    type: 'BUILDING' | 'HOUSEHOLD';
    workspaceType: 'BUILDING' | 'LIVING';
  };
}

export interface AcceptInvitationResponse {
  message: string;
  workspaceId: string;
  role: string;
  workspace: { id: string; name: string; type: 'BUILDING' | 'LIVING' };
  workspaceType: 'BUILDING' | 'LIVING';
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
  role?: string;
  unitOrRoom?: string;
}

export interface WorkspaceRole {
  id: string;
  name: string;
  description: string | null;
  isCustom: boolean;
  permissions: Array<{ id?: string; code: string; description?: string | null }>;
}

export interface WorkspacePermission {
  id: string;
  code: string;
  description: string | null;
}

export interface CreatedInvitation {
  member: WorkspaceMember;
  token: string;
}

export interface ResentInvitationLink {
  message: string;
  invitation: { id: string; email: string; expiresAt: string; token: string };
}

export interface WorkspaceInvitationSummary {
  id: string;
  email: string;
  status: InvitationStatus;
  roleName: string;
  expiresAt: string | null;
}

export interface WorkspaceAuditRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  user: { id: string; fullName: string; email: string };
  workspace: { id: string; name: string } | null;
}

export interface WorkspaceAuditPage {
  items: WorkspaceAuditRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const INVITATION_STATUSES = new Set<InvitationStatus>(['PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'REVOKED']);

function mapInvitationPreview(value: unknown): BackendInvitationResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid invitation preview response from the backend.');
  const invitation = value as ApiRecord;
  const workspace = invitation.workspace;
  const role = invitation.role;
  if (!workspace || typeof workspace !== 'object' || !role || typeof role !== 'object') throw new Error('The backend returned an incomplete invitation preview.');
  const workspaceRecord = workspace as ApiRecord;
  const roleRecord = role as ApiRecord;
  if (!invitation.id || typeof invitation.email !== 'string' || !INVITATION_STATUSES.has(invitation.status) || typeof invitation.expiresAt !== 'string' || !roleRecord.id || typeof roleRecord.name !== 'string' || !workspaceRecord.id || typeof workspaceRecord.name !== 'string' || !['BUILDING', 'HOUSEHOLD'].includes(workspaceRecord.type) || !['BUILDING', 'LIVING'].includes(workspaceRecord.workspaceType)) {
    throw new Error('The backend returned an invalid invitation preview.');
  }
  const invitedBy = invitation.invitedBy;
  if (invitedBy !== null && invitedBy !== undefined && (typeof invitedBy !== 'object' || typeof (invitedBy as ApiRecord).fullName !== 'string')) {
    throw new Error('The backend returned invalid inviter details.');
  }
  return {
    id: String(invitation.id),
    email: invitation.email,
    status: invitation.status as InvitationStatus,
    expiresAt: invitation.expiresAt,
    role: { id: String(roleRecord.id), name: roleRecord.name },
    invitedBy: invitedBy && typeof invitedBy === 'object' ? { fullName: String((invitedBy as ApiRecord).fullName) } : null,
    workspace: {
      id: String(workspaceRecord.id),
      name: workspaceRecord.name,
      type: workspaceRecord.type as 'BUILDING' | 'HOUSEHOLD',
      workspaceType: workspaceRecord.workspaceType as 'BUILDING' | 'LIVING',
    },
  };
}

function mapMembershipRoleName(rawRole: unknown): string {
  const roleName = getRoleName(rawRole);
  if (!roleName) throw new Error('Workspace membership role is missing from the backend response.');
  const normalized = roleName.toUpperCase();
  if (normalized === 'OWNER') return 'WORKSPACE_OWNER';
  if (normalized === 'MANAGER') return 'WORKSPACE_MANAGER';
  return normalized;
}

function mapWorkspaceRole(value: ApiRecord): WorkspaceRole {
  const rawPermissions = value.permissions;
  if (!value.id || typeof value.name !== 'string' || !Array.isArray(rawPermissions)) {
    throw new Error('Invalid workspace role data received from the backend.');
  }
  const permissions = rawPermissions.map((permission: unknown) => {
    if (typeof permission === 'string') return { code: permission };
    if (!permission || typeof permission !== 'object' || typeof (permission as ApiRecord).code !== 'string') {
      throw new Error(`Invalid permission data received for role ${value.name}.`);
    }
    const item = permission as ApiRecord;
    return {
      ...(typeof item.id === 'string' ? { id: item.id } : {}),
      code: item.code as string,
      ...(typeof item.description === 'string' ? { description: item.description } : {}),
    };
  });
  return {
    id: String(value.id),
    name: value.name,
    description: typeof value.description === 'string' ? value.description : null,
    isCustom: value.isCustom === true,
    permissions,
  };
}

function isAllowedInvitationRoleName(name: string): boolean {
  const normalized = name.toUpperCase();
  return !['OWNER', 'WORKSPACE_OWNER', 'MANAGER', 'WORKSPACE_MANAGER', 'PROVIDER', 'PLATFORM_ADMIN'].includes(normalized)
    && !normalized.startsWith('PLATFORM_');
}

export const workspaceService = {
  async getWorkspaceAuditLogs(workspaceId: string, page = 1, limit = 50): Promise<WorkspaceAuditPage> {
    const response = await apiClient.get<{
      items: ApiRecord[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/workspaces/${encodeURIComponent(workspaceId)}/audit-logs`, { params: { page, limit } });
    if (!Array.isArray(response.items)) throw new Error('Invalid workspace activity response.');
    const items = response.items.map((item): WorkspaceAuditRecord => {
      const user = item.user as ApiRecord | undefined;
      if (!item.id || typeof item.action !== 'string' || typeof item.entityType !== 'string' || typeof item.entityId !== 'string' || typeof item.createdAt !== 'string' || !user || typeof user.id !== 'string' || typeof user.fullName !== 'string' || typeof user.email !== 'string') {
        throw new Error('The backend returned an incomplete activity record.');
      }
      const workspace = item.workspace as ApiRecord | null | undefined;
      return {
        id: String(item.id),
        action: item.action,
        entityType: item.entityType,
        entityId: item.entityId,
        createdAt: item.createdAt,
        user: { id: user.id, fullName: user.fullName, email: user.email },
        workspace: workspace && typeof workspace.id === 'string' && typeof workspace.name === 'string'
          ? { id: workspace.id, name: workspace.name }
          : null,
      };
    });
    return {
      items,
      total: Number(response.total) || 0,
      page: Number(response.page) || page,
      limit: Number(response.limit) || limit,
      totalPages: Number(response.totalPages) || 1,
    };
  },

  async getWorkspaces(): Promise<Workspace[]> {
    const res = await apiClient.get<{ workspaces: ApiRecord[] }>(
      '/workspaces',
    );

    if (!Array.isArray(res.workspaces)) {
      throw new Error('Invalid workspaces response from the backend.');
    }

    return res.workspaces.map((workspace) => mapWorkspace(workspace));
  },

  async createWorkspace(dto: CreateWorkspaceDTO): Promise<Workspace> {
    const payload = {
      name: dto.name,
      type: dto.type,
      ...(dto.description !== undefined
        ? { description: dto.description }
        : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.numberOfFloors !== undefined
        ? { numberOfFloors: dto.numberOfFloors }
        : {}),
    };

    const res = await apiClient.post<{ workspace: ApiRecord }>(
      '/workspaces',
      payload,
    );

    if (!res.workspace) {
      throw new Error('The backend did not return the created workspace.');
    }

    return mapWorkspace(res.workspace);
  },

  async selectWorkspace(workspaceId: string): Promise<Workspace> {
    const res = await apiClient.get<{ workspace: ApiRecord }>(
      `/workspaces/${workspaceId}/select`,
    );

    if (!res.workspace) {
      throw new Error('The backend did not return the selected workspace.');
    }

    return mapWorkspace(res.workspace);
  },

  async getMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    const res = await apiClient.get<{ members: ApiRecord[] }>(
      `/workspaces/${workspaceId}/members`,
    );

    if (!Array.isArray(res.members)) {
      throw new Error('Invalid workspace members response from the backend.');
    }

    return this.mapMembers(res.members);
  },

  mapMembers(records: ApiRecord[]): WorkspaceMember[] {
    return records.map((member) => {
      const user = member.user ?? {};
      const fullName =
        user.fullName ??
        user.name ??
        undefined;

      const userId = member.userId ?? user.id;
      const email = user.email;
      const roleName = mapMembershipRoleName(member.role);

      if (!member.id || !userId || !email || !roleName) {
        throw new Error(
          `Incomplete membership data received for membership ${member.id ?? ''}.`,
        );
      }

      const joinedDate = formatDate(member.joinedAt);

      return {
        id: member.id,
        userId,
        email,
        role: roleName,
        ...(typeof member.role?.id === 'string' ? { roleId: member.role.id } : {}),
        ...(typeof member.role?.isCustom === 'boolean' ? { roleIsCustom: member.role.isCustom } : {}),
        ...(Array.isArray(member.role?.permissions) && member.role.permissions.every((code: unknown) => typeof code === 'string')
          ? { permissions: member.role.permissions }
          : {}),
        status: mapMemberStatus(member.status),
        ...(typeof member.contributionPoints === 'number' ? { contributionPoints: member.contributionPoints } : {}),

        ...(typeof fullName === 'string' ? { name: fullName } : {}),
        ...(typeof user.avatar === 'string' ? { avatarUrl: user.avatar } : {}),
        ...(joinedDate ? { joinedDate } : {}),
        ...(typeof user.phone === 'string' ? { phone: user.phone } : {}),
        ...(user.emergencyContactName || user.emergencyContactRelation || user.emergencyContactPhone ? { emergencyContact: {
          name: user.emergencyContactName ?? null,
          relation: user.emergencyContactRelation ?? null,
          phone: user.emergencyContactPhone ?? null,
        } } : {}),
        ...(typeof fullName === 'string' ? { firstName: fullName.trim().split(/\s+/)[0] ?? '', lastName: fullName.trim().split(/\s+/).slice(1).join(' ') } : {}),
      };
    });
  },

  async getMember(workspaceId: string, memberId: string): Promise<WorkspaceMember> {
    const response = await apiClient.get<{ member: ApiRecord }>(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
    );
    if (!response.member) throw new Error('The backend did not return the requested member.');
    const [member] = this.mapMembers([response.member]);
    return member;
  },

  async getRoles(workspaceId: string): Promise<WorkspaceRole[]> {
    const res = await apiClient.get<{ roles: ApiRecord[] }>(
      `/workspaces/${workspaceId}/roles`,
    );

    if (!Array.isArray(res.roles)) {
      throw new Error('Invalid workspace roles response from the backend.');
    }

    return res.roles.map(mapWorkspaceRole);
  },

  async getInvitationRoles(workspaceId: string): Promise<WorkspaceRole[]> {
    const res = await apiClient.get<{ roles: ApiRecord[] }>(
      `/workspaces/${workspaceId}/invitation-roles`,
    );
    if (!Array.isArray(res.roles)) {
      throw new Error('Invalid invitation roles response from the backend.');
    }
    return res.roles.map(mapWorkspaceRole).filter((role) => isAllowedInvitationRoleName(role.name));
  },

  async getPermissions(workspaceType: WorkspaceType): Promise<WorkspacePermission[]> {
    const response = await apiClient.get<{ permissions: ApiRecord[] }>('/permissions');
    if (!Array.isArray(response.permissions)) throw new Error('Invalid permissions response from the backend.');
    const permissions = response.permissions.map((permission) => {
      if (typeof permission.id !== 'string' || typeof permission.code !== 'string') {
        throw new Error('The backend returned an incomplete permission.');
      }
      return {
        id: permission.id,
        code: permission.code,
        description: typeof permission.description === 'string' ? permission.description : null,
      };
    });
    return filterPermissionsForWorkspace(permissions, workspaceType);
  },

  async inviteMember(
    workspaceId: string,
    dto: InviteMemberDTO,
  ): Promise<CreatedInvitation> {
    const email = dto.email.trim().toLowerCase();

    let roleId: string | undefined;
    if (dto.role) {
      try {
        const roles = await this.getInvitationRoles(workspaceId);
        const backendRoleName = getBackendRoleName(dto.role);
        const matched = roles.find(
          (r) =>
            typeof r.name === 'string' &&
            r.name.toUpperCase() === backendRoleName,
        );
        if (!matched?.id) {
          throw new Error(`The requested invitation role is unavailable for workspace ${workspaceId}.`);
        }
        roleId = matched.id;
      } catch (error) {
        throw error instanceof Error
          ? error
          : new Error('Invitation roles could not be verified with the backend.');
      }
    }

    const payload: { email: string; roleId?: string } = { email };
    if (roleId) {
      payload.roleId = roleId;
    }

    const res = await apiClient.post<{ invitation: ApiRecord }>(
      `/workspaces/${workspaceId}/invitations`,
      payload,
    );

    const invitation = res.invitation;

    if (!invitation?.id || typeof invitation.token !== 'string' || !invitation.token) {
      throw new Error(
        'The backend did not return the invitation and one-time link token.',
      );
    }

    const invitationEmail = invitation.email;
    const roleName = getRoleName(invitation.role);

    if (!roleName) {
      throw new Error(
        'The invitation response does not contain a role. Verify the backend invitation response.',
      );
    }

    const joinedDate = formatDate(
      invitation.createdAt ?? invitation.sentAt,
    );

    return {
      member: {
        id: invitation.id,
        ...(typeof invitation.invitedUserId === 'string' ? { userId: invitation.invitedUserId } : {}),
        email: invitationEmail,
        role: mapMembershipRoleName(roleName),
        status: mapMemberStatus(invitation.status),
        ...(typeof invitation.invitedUser?.fullName === 'string' ? { name: invitation.invitedUser.fullName } : {}),
        ...(joinedDate ? { joinedDate } : {}),
      },
      token: invitation.token,
    };
  },

  async updateMemberRole(
    workspaceId: string,
    memberId: string,
    roleId: string,
  ): Promise<void> {
    if (!roleId) throw new Error('A backend role ID is required to update membership role.');
    await apiClient.patch(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
      { roleId },
    );
  },

  async updateMemberStatus(
    workspaceId: string,
    memberId: string,
    status: 'ACTIVE' | 'SUSPENDED',
  ): Promise<void> {
    await apiClient.patch(
      `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
      { status },
    );
  },

  async updateWorkspace(
    workspaceId: string,
    dto: {
      name?: string;
      description?: string;
      address?: string;
      city?: string;
      numberOfFloors?: number;
      isDiscoverable?: boolean;
      allowJoinRequests?: boolean;
      allowProviderAssignments?: boolean;
    },
  ): Promise<Workspace> {
    const res = await apiClient.patch<{ workspace: ApiRecord }>(
      `/workspaces/${workspaceId}`,
      dto,
    );

    if (!res.workspace) {
      throw new Error('The backend did not return the updated workspace.');
    }

    return mapWorkspace(res.workspace);
  },

  async deleteWorkspace(workspaceId: string): Promise<void> {
    await apiClient.delete(`/workspaces/${workspaceId}`);
  },

  async transferOwnership(
    workspaceId: string,
    targetUserId: string,
  ): Promise<unknown> {
    return apiClient.post(
      `/workspaces/${workspaceId}/transfer-ownership`,
      { targetUserId },
    );
  },

  async removeMember(
    workspaceId: string,
    memberId: string,
  ): Promise<void> {
    await apiClient.delete(
      `/workspaces/${workspaceId}/members/${memberId}`,
    );
  },

  async getInvitations(workspaceId: string): Promise<WorkspaceInvitationSummary[]> {
    const res = await apiClient.get<{ invitations: ApiRecord[] }>(
      `/workspaces/${workspaceId}/invitations`,
    );

    if (!Array.isArray(res.invitations)) {
      throw new Error('Invalid invitations response from the backend.');
    }

    return res.invitations.map((invitation) => {
      const roleName = getRoleName(invitation.role);
        if (!invitation.id || typeof invitation.email !== 'string' || typeof invitation.status !== 'string' || !INVITATION_STATUSES.has(invitation.status as InvitationStatus) || !roleName) {
        throw new Error('The backend returned an incomplete invitation summary.');
      }
      return {
        id: String(invitation.id),
        email: invitation.email,
        status: invitation.status as InvitationStatus,
        roleName,
        expiresAt: typeof invitation.expiresAt === 'string' ? invitation.expiresAt : null,
      };
    });
  },

  async resendInvitation(
    workspaceId: string,
    invitationId: string,
  ): Promise<ResentInvitationLink> {
    const response = await apiClient.post<ResentInvitationLink>(
      `/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}/resend`,
      {},
    );
    if (!response.message || !response.invitation?.token || !response.invitation.id || !response.invitation.email || !response.invitation.expiresAt) {
      throw new Error('The backend did not return the refreshed one-time invitation link.');
    }
    return response;
  },

  async revokeInvitation(
    workspaceId: string,
    invitationId: string,
  ): Promise<unknown> {
    return apiClient.delete(
      `/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}`,
    );
  },

  async getInvitationByToken(
    token: string,
  ): Promise<BackendInvitationResponse> {
    const res = await apiClient.get<{ invitation: unknown }>(
      `/invitations/${encodeURIComponent(token)}`,
    );
    return mapInvitationPreview(res.invitation);
  },

  async acceptInvitation(
    token: string,
  ): Promise<AcceptInvitationResponse> {
    const response = await apiClient.post<AcceptInvitationResponse>(
      `/invitations/${encodeURIComponent(token)}/accept`,
      {},
    );
    if (!response?.message || !response.workspaceId || !response.workspace?.id || response.workspace.id !== response.workspaceId || !['BUILDING', 'LIVING'].includes(response.workspaceType) || response.workspace.type !== response.workspaceType) {
      throw new Error('The backend did not return verified workspace context for the accepted invitation.');
    }
    return response;
  },

  async rejectInvitation(
    token: string,
  ): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>(
      `/invitations/${encodeURIComponent(token)}/reject`,
      {},
    );
  },
};
