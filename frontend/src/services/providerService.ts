import { apiClient } from './apiClient';

export const PROVIDER_SERVICE_CATEGORIES = [
  'PLUMBING', 'ELECTRICAL', 'ELEVATOR', 'CLEANING', 'SECURITY', 'HVAC', 'GENERAL',
] as const;
export type ProviderServiceCategory = typeof PROVIDER_SERVICE_CATEGORIES[number];
export type ProviderAssignmentStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REVOKED';

export interface ProviderProfileInput {
  displayName: string;
  companyName?: string;
  contactName: string;
  phone: string;
  serviceCategories: ProviderServiceCategory[];
  description?: string;
}

export interface ProviderProfile extends ProviderProfileInput {
  id: string;
  userId: string;
  companyName: string | null;
  description: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProviderWorkspace {
  id: string;
  name: string;
  description: string | null;
  type: 'BUILDING' | 'LIVING';
}

export interface ProviderDiscoveryResult {
  workspaces: ProviderWorkspace[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface ProviderAssignment {
  id: string;
  workspaceId: string;
  status: ProviderAssignmentStatus;
  requestMessage: string | null;
  rejectionReason: string | null;
  createdAt: string | null;
  reviewedAt: string | null;
  cancelledAt: string | null;
  workspace: { id: string; name: string; status: string | null; type: 'BUILDING' | 'LIVING' } | null;
  events: Array<{ status: ProviderAssignmentStatus; reason: string | null; createdAt: string }>;
  providerProfile?: Pick<ProviderProfile, 'id' | 'displayName' | 'companyName' | 'contactName' | 'phone' | 'serviceCategories' | 'description'>;
}

export interface ProviderIntervention {
  id: string;
  instructions: string | null;
  plannedDate: string | null;
  status: string;
  progress: number | null;
  completedAt: string | null;
  history?: Array<{ id: string; action: string; createdAt: string; user?: { id: string; fullName: string } }>;
  maintenanceRequest: { id: string; title: string; description: string; category: string; priority: string; status: string; locationLabel?: string | null; apartment?: { number: string } | null };
}

export interface ProviderInterventionUpdate {
  id: string;
  maintenanceRequestId: string;
  instructions: string | null;
  plannedDate: string | null;
  status: string;
  progress: number | null;
  completedAt: string | null;
}

export interface ProviderLivingRequest {
  id: string; title: string; description: string; category: string; urgency: string; room: string;
  status: string; resolvedAt: string | null; createdAt: string;
}

export interface ProviderReceivedRating {
  id: string;
  rating: number;
  review: string | null;
  createdAt: string;
  author: { id: string; fullName: string };
  building: { id: string; name: string };
  intervention: { id: string; maintenanceRequest: { id: string; title: string } };
}

type RecordValue = Record<string, unknown>;
const ASSIGNMENT_STATUSES = new Set<ProviderAssignmentStatus>(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'REVOKED']);
const isRecord = (value: unknown): value is RecordValue => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function requiredString(source: RecordValue, key: string, label = key): string {
  const value = source[key];
  if (typeof value !== 'string' || !value) throw new Error(`Invalid ${label} in provider API response.`);
  return value;
}

function mapProfile(value: unknown): ProviderProfile | null {
  if (value === null) return null;
  if (!isRecord(value) || !Array.isArray(value.serviceCategories) || !value.serviceCategories.every((item) => typeof item === 'string' && PROVIDER_SERVICE_CATEGORIES.includes(item as ProviderServiceCategory))) {
    throw new Error('Invalid provider profile response from server.');
  }
  const categories = value.serviceCategories as ProviderServiceCategory[];
  const id = requiredString(value, 'id', 'provider profile ID');
  const userId = requiredString(value, 'userId', 'provider user ID');
  const displayName = requiredString(value, 'displayName', 'provider display name');
  const contactName = requiredString(value, 'contactName', 'provider contact name');
  const phone = requiredString(value, 'phone', 'provider phone');
  if (typeof value.isActive !== 'boolean') throw new Error('Invalid provider profile status from server.');
  return {
    id, userId, displayName, contactName, phone, serviceCategories: categories,
    companyName: typeof value.companyName === 'string' ? value.companyName : null,
    description: typeof value.description === 'string' ? value.description : null,
    isActive: value.isActive,
    ...(typeof value.createdAt === 'string' ? { createdAt: value.createdAt } : {}),
    ...(typeof value.updatedAt === 'string' ? { updatedAt: value.updatedAt } : {}),
  };
}

function mapWorkspace(value: unknown): ProviderWorkspace {
  if (!isRecord(value) || (value.type !== 'BUILDING' && value.type !== 'LIVING')) throw new Error('Invalid provider discovery workspace response.');
  return {
    id: requiredString(value, 'id', 'workspace ID'),
    name: requiredString(value, 'name', 'workspace name'),
    type: value.type,
    description: typeof value.description === 'string' ? value.description : null,
  };
}

function mapAssignment(value: unknown): ProviderAssignment {
  if (!isRecord(value) || !ASSIGNMENT_STATUSES.has(value.status as ProviderAssignmentStatus)) throw new Error('Invalid provider assignment response from server.');
  const workspace = isRecord(value.workspace) ? value.workspace : null;
  const events = Array.isArray(value.events) ? value.events.map((event) => {
    if (!isRecord(event) || !ASSIGNMENT_STATUSES.has(event.status as ProviderAssignmentStatus) || typeof event.createdAt !== 'string') throw new Error('Invalid provider assignment event response.');
    return { status: event.status as ProviderAssignmentStatus, reason: typeof event.reason === 'string' ? event.reason : null, createdAt: event.createdAt };
  }) : [];
  let providerProfile: ProviderAssignment['providerProfile'];
  if (isRecord(value.providerProfile)) {
    const categories = value.providerProfile.serviceCategories;
    if (!Array.isArray(categories) || !categories.every((category) => typeof category === 'string' && PROVIDER_SERVICE_CATEGORIES.includes(category as ProviderServiceCategory))) {
      throw new Error('Invalid service categories in provider assignment response.');
    }
    providerProfile = {
      id: requiredString(value.providerProfile, 'id', 'provider profile ID'),
      displayName: requiredString(value.providerProfile, 'displayName', 'provider display name'),
      contactName: requiredString(value.providerProfile, 'contactName', 'provider contact name'),
      phone: requiredString(value.providerProfile, 'phone', 'provider phone'),
      companyName: typeof value.providerProfile.companyName === 'string' ? value.providerProfile.companyName : null,
      description: typeof value.providerProfile.description === 'string' ? value.providerProfile.description : null,
      serviceCategories: categories as ProviderServiceCategory[],
    };
  }
  const workspaceType = workspace?.building ? 'BUILDING' : workspace?.household ? 'LIVING' : workspace?.type;
  return {
    id: requiredString(value, 'id', 'assignment ID'),
    workspaceId: requiredString(value, 'workspaceId', 'assignment workspace ID'),
    status: value.status as ProviderAssignmentStatus,
    requestMessage: typeof value.requestMessage === 'string' ? value.requestMessage : null,
    rejectionReason: typeof value.rejectionReason === 'string' ? value.rejectionReason : null,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : null,
    reviewedAt: typeof value.reviewedAt === 'string' ? value.reviewedAt : null,
    cancelledAt: typeof value.cancelledAt === 'string' ? value.cancelledAt : null,
    workspace: workspace && (workspaceType === 'BUILDING' || workspaceType === 'LIVING') && typeof workspace.id === 'string' && typeof workspace.name === 'string'
      ? { id: workspace.id, name: workspace.name, status: typeof workspace.status === 'string' ? workspace.status : null, type: workspaceType }
      : null,
    events,
    ...(providerProfile ? { providerProfile } : {}),
  };
}

export const providerService = {
  async getProfile(): Promise<ProviderProfile | null> {
    const response = await apiClient.get<{ profile: unknown }>('/providers/profile');
    if (!response || !('profile' in response)) throw new Error('Invalid provider profile response from server.');
    return mapProfile(response.profile);
  },

  async getMyRatings(): Promise<ProviderReceivedRating[]> {
    const response = await apiClient.get<{ ratings: unknown[] }>('/providers/ratings');
    if (!Array.isArray(response?.ratings)) throw new Error('Invalid provider rating history response from server.');
    return response.ratings.map((value) => {
      if (!isRecord(value) || !isRecord(value.author) || !isRecord(value.building) || !isRecord(value.intervention) || !isRecord(value.intervention.maintenanceRequest) || typeof value.rating !== 'number') throw new Error('Invalid provider rating history response from server.');
      return {
        id: requiredString(value, 'id'), rating: value.rating, review: typeof value.review === 'string' ? value.review : null,
        createdAt: requiredString(value, 'createdAt'),
        author: { id: requiredString(value.author, 'id'), fullName: requiredString(value.author, 'fullName') },
        building: { id: requiredString(value.building, 'id'), name: requiredString(value.building, 'name') },
        intervention: { id: requiredString(value.intervention, 'id'), maintenanceRequest: { id: requiredString(value.intervention.maintenanceRequest, 'id'), title: requiredString(value.intervention.maintenanceRequest, 'title') } },
      };
    });
  },

  async createProfile(input: ProviderProfileInput): Promise<ProviderProfile> {
    const response = await apiClient.post<{ profile: unknown }>('/providers/profile', input);
    const profile = mapProfile(response?.profile);
    if (!profile) throw new Error('The server did not return the saved provider profile.');
    return profile;
  },

  async updateProfile(input: ProviderProfileInput): Promise<ProviderProfile> {
    const response = await apiClient.patch<{ profile: unknown }>('/providers/profile', input);
    const profile = mapProfile(response?.profile);
    if (!profile) throw new Error('The server did not return the saved provider profile.');
    return profile;
  },

  async discoverWorkspaces(query: { type?: 'BUILDING' | 'LIVING'; search?: string; page?: number; limit?: number }): Promise<ProviderDiscoveryResult> {
    const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== ''));
    const response = await apiClient.get<{ workspaces: unknown[]; pagination: unknown }>('/providers/workspaces', { params });
    if (!Array.isArray(response?.workspaces) || !isRecord(response.pagination)) throw new Error('Invalid provider discovery response from server.');
    const pagination = response.pagination;
    for (const key of ['page', 'limit', 'total', 'totalPages'] as const) if (typeof pagination[key] !== 'number') throw new Error('Invalid provider discovery pagination from server.');
    return {
      workspaces: response.workspaces.map(mapWorkspace),
      pagination: { page: pagination.page as number, limit: pagination.limit as number, total: pagination.total as number, totalPages: pagination.totalPages as number },
    };
  },

  async requestAssignment(workspaceId: string, requestMessage?: string): Promise<ProviderAssignment> {
    const response = await apiClient.post<{ assignment: unknown }>(`/providers/workspaces/${encodeURIComponent(workspaceId)}/assignments`, requestMessage ? { requestMessage } : {});
    return mapAssignment(response?.assignment);
  },

  async getMyAssignments(): Promise<ProviderAssignment[]> {
    const response = await apiClient.get<{ assignments: unknown[] }>('/providers/assignments');
    if (!Array.isArray(response?.assignments)) throw new Error('Invalid provider assignments response from server.');
    return response.assignments.map(mapAssignment);
  },

  async getMyAssignment(assignmentId: string): Promise<ProviderAssignment> {
    const response = await apiClient.get<{ assignment: unknown }>(`/providers/assignments/${encodeURIComponent(assignmentId)}`);
    return mapAssignment(response?.assignment);
  },

  async selectAssignment(assignmentId: string): Promise<{ assignmentId: string; workspace: ProviderWorkspace; role: 'PROVIDER'; capabilities: string[] }> {
    const response = await apiClient.get<{ context: unknown }>(`/providers/assignments/${encodeURIComponent(assignmentId)}/select`);
    if (!isRecord(response?.context) || response.context.role !== 'PROVIDER' || !Array.isArray(response.context.capabilities) || !response.context.capabilities.every((item) => typeof item === 'string')) throw new Error('Invalid provider assignment context from server.');
    return { assignmentId: requiredString(response.context, 'assignmentId'), workspace: mapWorkspace(response.context.workspace), role: 'PROVIDER', capabilities: response.context.capabilities as string[] };
  },

  async cancelAssignment(assignmentId: string): Promise<ProviderAssignment> {
    const response = await apiClient.post<{ assignment: unknown }>(`/providers/assignments/${encodeURIComponent(assignmentId)}/cancel`, {});
    return mapAssignment(response?.assignment);
  },

  async getOperations(assignmentId: string): Promise<ProviderIntervention[]> {
    const response = await apiClient.get<{ interventions: unknown[] }>(`/providers/assignments/${encodeURIComponent(assignmentId)}/operations`);
    if (!Array.isArray(response?.interventions)) throw new Error('Invalid assigned intervention response from server.');
    return response.interventions.map((value) => {
      if (!isRecord(value) || !isRecord(value.maintenanceRequest)) throw new Error('Invalid assigned intervention response from server.');
      const request = value.maintenanceRequest;
      return {
        id: requiredString(value, 'id', 'intervention ID'),
        instructions: typeof value.instructions === 'string' ? value.instructions : null,
        plannedDate: typeof value.plannedDate === 'string' ? value.plannedDate : null,
        status: requiredString(value, 'status', 'intervention status'),
        progress: typeof value.progress === 'number' ? value.progress : null,
        completedAt: typeof value.completedAt === 'string' ? value.completedAt : null,
        maintenanceRequest: {
          id: requiredString(request, 'id', 'maintenance request ID'),
          title: requiredString(request, 'title', 'maintenance request title'),
          description: typeof request.description === 'string' ? request.description : '',
          category: requiredString(request, 'category', 'maintenance category'),
          priority: requiredString(request, 'priority', 'maintenance priority'),
          status: requiredString(request, 'status', 'maintenance request status'),
          locationLabel: typeof request.locationLabel === 'string' ? request.locationLabel : null,
          apartment: isRecord(request.apartment) && typeof request.apartment.number === 'string'
            ? { number: request.apartment.number }
            : null,
        },
      };
    });
  },

  async updateOperation(assignmentId: string, interventionId: string, update: { status?: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'; progress?: number }): Promise<ProviderInterventionUpdate> {
    const response = await apiClient.patch<{ intervention: unknown }>(`/providers/assignments/${encodeURIComponent(assignmentId)}/operations/${encodeURIComponent(interventionId)}`, update);
    const result = response?.intervention;
    if (!isRecord(result)) throw new Error('The server did not return the updated intervention.');
    return {
      id: requiredString(result, 'id', 'intervention ID'),
      maintenanceRequestId: requiredString(result, 'maintenanceRequestId', 'maintenance request ID'),
      instructions: typeof result.instructions === 'string' ? result.instructions : null,
      plannedDate: typeof result.plannedDate === 'string' ? result.plannedDate : null,
      status: requiredString(result, 'status', 'intervention status'),
      progress: typeof result.progress === 'number' ? result.progress : null,
      completedAt: typeof result.completedAt === 'string' ? result.completedAt : null,
    };
  },

  async getLivingRequests(assignmentId: string): Promise<ProviderLivingRequest[]> {
    const response = await apiClient.get<{ requests: unknown[] }>(`/providers/assignments/${encodeURIComponent(assignmentId)}/household-requests`);
    if (!Array.isArray(response?.requests)) throw new Error('Invalid assigned household request response from server.');
    return response.requests.map((value) => {
      if (!isRecord(value)) throw new Error('Invalid assigned household request response from server.');
      return {
        id: requiredString(value, 'id'), title: requiredString(value, 'title'),
        description: requiredString(value, 'description'), category: requiredString(value, 'category'),
        urgency: requiredString(value, 'urgency'), room: requiredString(value, 'room'),
        status: requiredString(value, 'status'), resolvedAt: typeof value.resolvedAt === 'string' ? value.resolvedAt : null,
        createdAt: requiredString(value, 'createdAt'),
      };
    });
  },

  async updateLivingRequest(assignmentId: string, requestId: string, status: 'IN_PROGRESS' | 'RESOLVED'): Promise<void> {
    await apiClient.patch(`/providers/assignments/${encodeURIComponent(assignmentId)}/household-requests/${encodeURIComponent(requestId)}`, { status });
  },

  async listWorkspaceRequests(workspaceId: string, status?: 'PENDING' | 'APPROVED'): Promise<ProviderAssignment[]> {
    const query = status ? `?status=${status}` : '';
    const response = await apiClient.get<{ assignments: unknown[] }>(`/providers/workspaces/${encodeURIComponent(workspaceId)}/assignments${query}`);
    if (!Array.isArray(response?.assignments)) throw new Error('Invalid provider assignment review response from server.');
    return response.assignments.map(mapAssignment);
  },

  async approveRequest(workspaceId: string, assignmentId: string): Promise<ProviderAssignment> {
    const response = await apiClient.post<{ assignment: unknown }>(`/providers/workspaces/${encodeURIComponent(workspaceId)}/assignments/${encodeURIComponent(assignmentId)}/approve`, {});
    return mapAssignment(response?.assignment);
  },

  async rejectRequest(workspaceId: string, assignmentId: string, rejectionReason: string): Promise<ProviderAssignment> {
    const response = await apiClient.post<{ assignment: unknown }>(`/providers/workspaces/${encodeURIComponent(workspaceId)}/assignments/${encodeURIComponent(assignmentId)}/reject`, { rejectionReason });
    return mapAssignment(response?.assignment);
  },

  async revokeAssignment(workspaceId: string, assignmentId: string): Promise<ProviderAssignment> {
    const response = await apiClient.post<{ assignment: unknown }>(`/providers/workspaces/${encodeURIComponent(workspaceId)}/assignments/${encodeURIComponent(assignmentId)}/revoke`, {});
    return mapAssignment(response?.assignment);
  },
};
