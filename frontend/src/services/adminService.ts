
import { apiClient } from './apiClient';
import {
  PlatformTenant,
  PlatformUser,
  AuditLogEntry,
  WorkspaceType,
} from '../types';

// =================== API RESPONSE TYPES ===================

interface AdminWorkspaceResponse {
  id: string;
  name: string;
  status?: string | null;
  createdAt?: string | null;
  building?: {
    id?: string;
    numberOfFloors?: number | null;
  } | null;
  memberships?: {
    user?: {
      email?: string | null;
    } | null;
  }[];
}

interface AdminUserResponse {
  id: string;
  fullName?: string | null;
  email: string;
  isPlatformAdmin?: boolean | null;
  membershipsCount?: number | null;
  isActive?: boolean | null;
  createdAt?: string | null;
}

interface AdminListResponse<T> {
  items: T[];
  total: number;
}

interface AdminWorkspaceItem {
  id: string;
  name: string;
  type: 'BUILDING' | 'HOUSEHOLD';
  status?: string;
  membersCount?: number;
  createdAt?: string;
}

interface AdminAuditLogResponse {
  id: string;
  createdAt?: string | null;
  user?: {
    fullName?: string | null;
    email?: string | null;
  } | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
}

interface AdminStatsResponse {
  [key: string]: unknown;
}

interface AdminRoleResponse {
  id: string;
  name: string;
  description?: string | null;
  permissions?: string[];
}

function requireList<T>(value: unknown, resource: string): T[] {
  if (!Array.isArray(value)) {
    throw new Error(`The ${resource} response is invalid.`);
  }
  return value as T[];
}

// =================== MAPPERS ===================

function mapTenantStatus(
  status?: string | null,
): PlatformTenant['status'] {
  switch (status) {
    case 'ACTIVE':
      return 'HEALTHY';
    case 'ARCHIVED':
      return 'WARNING';
    case 'SUSPENDED':
      return 'SUSPENDED';
    default:
      return null;
  }
}

function mapUserStatus(
  isActive?: boolean | null,
): PlatformUser['status'] {
  if (isActive === true) return 'ACTIVE';
  if (isActive === false) return 'LOCKED';
  return null;
}

// =================== ADMIN SERVICE ===================

export const adminService = {
  async getStats(): Promise<AdminStatsResponse> {
    return apiClient.get<AdminStatsResponse>('/admin/stats');
  },

  async getTenants(): Promise<PlatformTenant[]> {
    const res = await apiClient.get<AdminListResponse<AdminWorkspaceItem>>('/admin/workspaces');

    return requireList<AdminWorkspaceItem>(res.items, 'platform workspaces').map((workspace) => ({
      id: workspace.id,
      name: workspace.name,
      type: workspace.type === 'BUILDING' ? 'BUILDING' : 'LIVING',
      activeUnitsOrRooms: workspace.membersCount ?? null,
      status: mapTenantStatus(workspace.status),
      createdDate: workspace.createdAt
        ? new Date(workspace.createdAt).toISOString()
        : null,
    }));
  },

  async getWorkspaces(): Promise<AdminWorkspaceItem[]> {
    const res = await apiClient.get<AdminListResponse<AdminWorkspaceItem>>('/admin/workspaces');
    return requireList<AdminWorkspaceItem>(res.items, 'platform workspaces');
  },

  async updateTenantStatus(
    id: string,
    status: 'ACTIVE' | 'ARCHIVED' | 'SUSPENDED',
  ): Promise<void> {
    await apiClient.patch(
      `/admin/workspaces/${id}/status`,
      { status },
    );
  },

  async getUsers(): Promise<PlatformUser[]> {
    const res = await apiClient.get<AdminListResponse<AdminUserResponse>>('/admin/users');

    return requireList<AdminUserResponse>(res.items, 'platform users').map((user) => ({
      id: user.id,
      name: user.fullName || user.email,
      email: user.email,
      role: user.isPlatformAdmin === true
        ? 'PLATFORM_ADMIN'
        : null,
      isPlatformAdmin: user.isPlatformAdmin === true,
      tenantsCount: user.membershipsCount ?? null,
      status: mapUserStatus(user.isActive),
      lastLogin: null as string | null,
    }));
  },

  async updateUserStatus(
    id: string,
    isActive: boolean,
  ): Promise<void> {
    await apiClient.patch(
      `/admin/users/${id}/status`,
      { isActive },
    );
  },

  async getAuditLogs(): Promise<AuditLogEntry[]> {
    const res = await apiClient.get<AdminListResponse<AdminAuditLogResponse>>('/admin/audit-logs');

    return requireList<AdminAuditLogResponse>(res.items, 'platform audit logs').map((log) => ({
      id: log.id,
      timestamp: log.createdAt
        ? new Date(log.createdAt).toISOString()
        : '',
      actorName: log.user?.fullName ?? null,
      actorEmail: log.user?.email ?? null,
      action: log.action,
      details:
        log.entityType && log.entityId
          ? `${log.entityType} ID: ${log.entityId}`
          : log.entityType ?? null,
    }));
  },

  async getRoles(): Promise<AdminRoleResponse[]> {
    return requireList<AdminRoleResponse>(await apiClient.get<AdminRoleResponse[]>('/admin/roles'), 'platform roles');
  },
};
