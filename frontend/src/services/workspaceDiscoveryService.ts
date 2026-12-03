import { apiClient } from './apiClient';

export type DiscoverableWorkspaceType = 'LIVING' | 'BUILDING';
export type JoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type DiscoverySort = 'NEWEST' | 'NAME_ASC' | 'NAME_DESC';

export interface PublicWorkspaceSummary {
  id: string;
  name: string;
  description: string | null;
  type: DiscoverableWorkspaceType;
  allowJoinRequests: boolean;
}

export interface PublicWorkspaceDetails extends PublicWorkspaceSummary {}

export interface JoinRequestRecord {
  id: string;
  status: JoinRequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  workspace: { id: string; name: string; type: DiscoverableWorkspaceType };
}

export interface WorkspaceJoinRequestRecord extends JoinRequestRecord {
  requester: { id: string; fullName: string };
}

export interface DiscoveryResult {
  workspaces: PublicWorkspaceSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export type JoinRequestAction = 'OPEN_WORKSPACE' | 'REFRESH_ACCESS' | 'CANCEL_REQUEST' | 'SUBMIT_REQUEST' | 'REQUESTS_CLOSED';

export function getJoinRequestAction(input: {
  allowJoinRequests: boolean;
  hasActiveMembership: boolean;
  requestStatus: JoinRequestStatus | null;
}): JoinRequestAction {
  if (input.hasActiveMembership) return 'OPEN_WORKSPACE';
  if (input.requestStatus === 'APPROVED') return 'REFRESH_ACCESS';
  if (input.requestStatus === 'PENDING') return 'CANCEL_REQUEST';
  if (input.allowJoinRequests) return 'SUBMIT_REQUEST';
  return 'REQUESTS_CLOSED';
}

type ApiRecord = Record<string, unknown>;

function mapWorkspace(value: unknown): PublicWorkspaceSummary {
  if (!value || typeof value !== 'object') throw new Error('Invalid public workspace response.');
  const item = value as ApiRecord;
  if (
    typeof item.id !== 'string' || typeof item.name !== 'string' ||
    (item.type !== 'LIVING' && item.type !== 'BUILDING') ||
    typeof item.allowJoinRequests !== 'boolean' ||
    (item.description !== null && item.description !== undefined && typeof item.description !== 'string')
  ) throw new Error('The backend returned an incomplete public workspace.');

  // Return only the safe projection defined by the public discovery contract.
  return {
    id: item.id,
    name: item.name,
    description: typeof item.description === 'string' ? item.description : null,
    type: item.type,
    allowJoinRequests: item.allowJoinRequests,
  };
}

function mapJoinRequest(value: unknown): JoinRequestRecord {
  if (!value || typeof value !== 'object') throw new Error('Invalid join request response.');
  const item = value as ApiRecord;
  const rawWorkspace = item.workspace;
  if (!rawWorkspace || typeof rawWorkspace !== 'object') throw new Error('Join request response is missing its workspace.');
  const workspace = rawWorkspace as ApiRecord;
  const status = item.status;
  if (
    typeof item.id !== 'string' || typeof item.createdAt !== 'string' ||
    !['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(String(status)) ||
    typeof workspace.id !== 'string' || typeof workspace.name !== 'string' ||
    (workspace.type !== 'LIVING' && workspace.type !== 'BUILDING')
  ) throw new Error('The backend returned an incomplete join request.');
  return {
    id: item.id,
    status: status as JoinRequestStatus,
    createdAt: item.createdAt,
    reviewedAt: typeof item.reviewedAt === 'string' ? item.reviewedAt : null,
    rejectionReason: typeof item.rejectionReason === 'string' ? item.rejectionReason : null,
    cancelledAt: typeof item.cancelledAt === 'string' ? item.cancelledAt : null,
    workspace: { id: workspace.id, name: workspace.name, type: workspace.type },
  };
}

function mapWorkspaceJoinRequest(value: unknown): WorkspaceJoinRequestRecord {
  const request = mapJoinRequest(value);
  const item = value as ApiRecord;
  const rawRequester = item.requester;
  if (!rawRequester || typeof rawRequester !== 'object') throw new Error('Join request response is missing its requester.');
  const requester = rawRequester as ApiRecord;
  if (typeof requester.id !== 'string' || typeof requester.fullName !== 'string') {
    throw new Error('The backend returned incomplete requester information.');
  }
  return { ...request, requester: { id: requester.id, fullName: requester.fullName } };
}

export const workspaceDiscoveryService = {
  async discover(params: {
    type: DiscoverableWorkspaceType;
    search?: string;
    page: number;
    limit: number;
    sort: DiscoverySort;
  }): Promise<DiscoveryResult> {
    const response = await apiClient.get<{
      workspaces: unknown[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>('/workspaces/discovery', { params });
    const pagination = response.pagination;
    if (!Array.isArray(response.workspaces) || !pagination ||
      ![pagination.page, pagination.limit, pagination.total, pagination.totalPages].every(Number.isInteger)) {
      throw new Error('Invalid workspace discovery response from the backend.');
    }
    return { workspaces: response.workspaces.map(mapWorkspace), pagination };
  },

  async getPublicDetails(workspaceId: string): Promise<PublicWorkspaceDetails> {
    const response = await apiClient.get<{ workspace: unknown }>(`/workspaces/${encodeURIComponent(workspaceId)}/public`);
    return mapWorkspace(response.workspace);
  },

  async listMyJoinRequests(): Promise<JoinRequestRecord[]> {
    const response = await apiClient.get<{ requests: unknown[] }>('/join-requests');
    if (!Array.isArray(response.requests)) throw new Error('Invalid join request list from the backend.');
    return response.requests.map(mapJoinRequest);
  },

  async submitJoinRequest(workspaceId: string): Promise<JoinRequestRecord> {
    const response = await apiClient.post<{ request: unknown }>(`/workspaces/${encodeURIComponent(workspaceId)}/join-requests`);
    return mapJoinRequest(response.request);
  },

  async cancelJoinRequest(requestId: string): Promise<JoinRequestRecord> {
    const response = await apiClient.post<{ request: unknown }>(`/join-requests/${encodeURIComponent(requestId)}/cancel`);
    return mapJoinRequest(response.request);
  },

  async listWorkspaceJoinRequests(workspaceId: string): Promise<WorkspaceJoinRequestRecord[]> {
    const response = await apiClient.get<{ requests: unknown[] }>(`/workspaces/${encodeURIComponent(workspaceId)}/join-requests`);
    if (!Array.isArray(response.requests)) throw new Error('Invalid workspace join request list from the backend.');
    return response.requests.map(mapWorkspaceJoinRequest);
  },

  async approveJoinRequest(workspaceId: string, requestId: string): Promise<JoinRequestRecord> {
    const response = await apiClient.post<{ request: unknown; membership: unknown }>(
      `/workspaces/${encodeURIComponent(workspaceId)}/join-requests/${encodeURIComponent(requestId)}/approve`,
    );
    if (!response.membership) throw new Error('The backend did not confirm an approved membership.');
    return mapJoinRequest(response.request);
  },

  async rejectJoinRequest(workspaceId: string, requestId: string): Promise<JoinRequestRecord> {
    const response = await apiClient.post<{ request: unknown }>(
      `/workspaces/${encodeURIComponent(workspaceId)}/join-requests/${encodeURIComponent(requestId)}/reject`,
      {},
    );
    return mapJoinRequest(response.request);
  },
};
