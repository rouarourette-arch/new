/**
 * Platform Administration Service
 * Connects frontend administration interface to NestJS backend admin endpoints:
 * - Stats:        /api/admin/stats
 * - Users:        /api/admin/users
 * - Workspaces:   /api/admin/workspaces
 * - Audit Logs:   /api/admin/audit-logs
 * - Roles:        /api/admin/roles
 */

import { apiClient } from './apiClient';
import { PlatformTenant, PlatformUser, AuditLogEntry } from '../types';

export const adminService = {
  async getStats(): Promise<any> {
    const res = await apiClient.get<{ stats: any }>('/admin/stats');
    return res.stats;
  },

  async getTenants(): Promise<PlatformTenant[]> {
    const res = await apiClient.get<{ workspaces: any[] }>('/admin/workspaces');
    return (res.workspaces || []).map((ws: any) => ({
      id: ws.id,
      name: ws.name,
      subdomain: ws.name.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      type: ws.building ? 'BUILDING' : 'LIVING',
      ownerEmail: ws.memberships?.[0]?.user?.email || 'admin@nestora.app',
      activeUnitsOrRooms: ws.building ? ws.building.numberOfFloors * 4 : 4,
      monthlyRevenueEstimate: 450,
      healthScore: 98,
      status: (ws.status === 'SUSPENDED' ? 'SUSPENDED' : ws.status === 'ARCHIVED' ? 'WARNING' : 'HEALTHY') as 'HEALTHY' | 'WARNING' | 'SUSPENDED',
      createdDate: ws.createdAt ? new Date(ws.createdAt).toISOString().split('T')[0] : '2026-01-01',
    }));
  },

  async updateTenantStatus(id: string, status: 'ACTIVE' | 'ARCHIVED' | 'SUSPENDED'): Promise<void> {
    await apiClient.patch(`/admin/workspaces/${id}/status`, { status });
  },

  async getUsers(): Promise<PlatformUser[]> {
    const res = await apiClient.get<{ users: any[] }>('/admin/users');
    return (res.users || []).map((u: any) => {
      const isPlatformAdmin = !!u.platformAdmin;
      return {
        id: u.id,
        name: u.fullName || u.email,
        email: u.email,
        role: isPlatformAdmin ? 'PLATFORM_ADMIN' : 'RESIDENT',
        tenantsCount: u.memberships?.length || 1,
        mfaEnabled: true,
        lastLogin: 'Today, 14:20',
        status: (u.isActive ? 'ACTIVE' : 'LOCKED') as 'ACTIVE' | 'LOCKED',
      };
    });
  },

  async updateUserStatus(id: string, isActive: boolean): Promise<void> {
    await apiClient.patch(`/admin/users/${id}/status`, { isActive });
  },

  async getAuditLogs(): Promise<AuditLogEntry[]> {
    const res = await apiClient.get<{ auditLogs: any[] }>('/admin/audit-logs');
    return (res.auditLogs || []).map((log: any) => ({
      id: log.id,
      timestamp: log.createdAt ? new Date(log.createdAt).toISOString() : new Date().toISOString(),
      actorName: log.user?.fullName || 'System',
      actorEmail: log.user?.email || 'system@nestora.app',
      actorRole: 'PLATFORM_ADMIN',
      action: log.action,
      category: 'SYSTEM',
      details: `${log.entityType} ID: ${log.entityId}`,
      ipAddress: '127.0.0.1',
      status: 'SUCCESS',
    }));
  },

  async getRoles(): Promise<any[]> {
    const res = await apiClient.get<{ roles: any[] }>('/admin/roles');
    return res.roles || [];
  },
};
