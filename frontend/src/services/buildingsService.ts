/**
 * Buildings Domain Service
 * Connects frontend co-ownership and property operations to NestJS backend endpoints:
 * - Building Profile:        /api/buildings/:workspaceId
 * - Apartments & Residents:  /api/buildings/:workspaceId/apartments
 * - Expenses & Dues:         /api/buildings/:workspaceId/expenses
 * - Contributions:           /api/buildings/:workspaceId/contributions
 * - Payments Recording:      /api/buildings/:workspaceId/contributions/:id/payments
 * - Maintenance & Providers: /api/buildings/:workspaceId/maintenance-requests
 * - Interventions:           /api/buildings/:workspaceId/interventions
 * - Documents:               /api/buildings/:workspaceId/documents
 * - Announcements:           /api/buildings/:workspaceId/announcements
 * - General Assemblies:      /api/buildings/:workspaceId/meetings
 * - Financial Reports:       /api/buildings/:workspaceId/reports/financial
 */

import { apiClient } from './apiClient';
import {
  Unit,
  CommonContribution,
  BuildingMaintenanceTicket,
  ServiceProvider,
  BuildingDocument,
  Announcement,
  AssemblyMeeting,
  BuildingExpense,
  BuildingPayment,
  Intervention,
} from '../types';

function requireArray<T>(value: unknown, resource: string): T[] {
  if (!Array.isArray(value)) throw new Error(`The ${resource} response is invalid.`);
  return value as T[];
}

export const buildingsService = {
  // ----------------- Building Details -----------------
  async getBuilding(workspaceId: string): Promise<any> {
    const res = await apiClient.get<{ building: any }>(`/buildings/${workspaceId}`);
    return res.building;
  },

  async updateBuilding(
    workspaceId: string,
    payload: { address?: string; city?: string; numberOfFloors?: number }
  ): Promise<any> {
    const res = await apiClient.patch<{ building: any }>(`/buildings/${workspaceId}`, payload);
    return res.building;
  },

  // ----------------- Apartments / Units -----------------
  async getUnits(workspaceId: string): Promise<Unit[]> {
    const res = await apiClient.get<{ apartments: any[] }>(`/buildings/${workspaceId}/apartments`);
    return requireArray<any>(res.apartments, 'building units').map((apt: any) => {
      return {
        id: apt.id,
        buildingId: apt.buildingId,
        unitNumber: apt.number,
        floor: apt.floor,
        type: apt.type ?? null,
        areaSqFt: Number(apt.area),
        ownershipSharePercentage: apt.currentOwners?.[0]?.ownershipPercentage
          ? Number(apt.currentOwners[0].ownershipPercentage)
          : null,
        residentName: apt.currentResidents?.[0]?.user?.fullName ?? null,
        ownerName: apt.currentOwners?.[0]?.user?.fullName ?? null,
        residentUserId: apt.currentResidents?.[0]?.user?.id ?? null,
        ownerUserId: apt.currentOwners?.[0]?.user?.id ?? null,
        status: (apt.currentResidents?.length ? 'OCCUPIED' : 'VACANT') as 'OCCUPIED' | 'VACANT',
        currentMonthlyDues: apt.currentMonthlyDues == null ? null : Number(apt.currentMonthlyDues),
      };
    });
  },

  async createUnit(
    workspaceId: string,
    payload: { unitNumber: string; floor: number; squareMeters: number; description?: string }
  ): Promise<Unit> {
    const res = await apiClient.post<{ apartment: any }>(`/buildings/${workspaceId}/apartments`, {
      number: payload.unitNumber,
      floor: payload.floor,
      area: payload.squareMeters,
      description: payload.description,
    });

    const apt = res.apartment;
    return {
      id: apt.id,
      buildingId: apt.buildingId,
      unitNumber: apt.number,
      floor: apt.floor,
      areaSqFt: Number(apt.area),
      residentName: null,
      ownerName: null,
      residentUserId: null,
      ownerUserId: null,
      ownershipSharePercentage: null,
      currentMonthlyDues: null,
      status: null,
    };
  },

  async updateUnit(workspaceId: string, apartmentId: string, payload: any): Promise<void> {
    await apiClient.patch(`/buildings/${workspaceId}/apartments/${apartmentId}`, payload);
  },

  async deleteUnit(workspaceId: string, apartmentId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/apartments/${apartmentId}`);
  },

  async assignOwnership(
    workspaceId: string,
    apartmentId: string,
    payload: { userId: string; ownershipPercentage: number; startDate?: string }
  ): Promise<any> {
    const res = await apiClient.post(`/buildings/${workspaceId}/apartments/${apartmentId}/ownerships`, {
      userId: payload.userId,
      ownershipPercentage: payload.ownershipPercentage,
      ...(payload.startDate ? { startDate: payload.startDate } : {}),
    });
    return res;
  },

  async assignResidency(
    workspaceId: string,
    apartmentId: string,
    payload: { userId: string; startDate?: string; isPrimary?: boolean }
  ): Promise<any> {
    const res = await apiClient.post(`/buildings/${workspaceId}/apartments/${apartmentId}/residencies`, {
      userId: payload.userId,
      ...(payload.startDate ? { startDate: payload.startDate } : {}),
      isPrimary: payload.isPrimary ?? true,
    });
    return res;
  },

  // ----------------- Building Expenses -----------------
  async getExpenses(workspaceId: string): Promise<BuildingExpense[]> {
    const res = await apiClient.get<{ expenses: any[] }>(`/buildings/${workspaceId}/expenses`);
    return requireArray<any>(res.expenses, 'building expenses').map((e: any) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      amount: Number(e.amount),
      category: e.category,
      expenseDate: e.expenseDate ? new Date(e.expenseDate).toISOString().split('T')[0] : '',
      status: e.status,
      buildingId: e.buildingId,
      contributionsCount: e.contributionsCount ?? null,
      totalCollected: e.totalPaid == null ? null : Number(e.totalPaid),
    }));
  },

  async createExpense(
    workspaceId: string,
    payload: {
      title: string;
      amount: number;
      category: string;
      description?: string;
      expenseDate: string;
      allocationMethod?: 'AREA_PRORATA' | 'EQUAL';
      dueDate?: string;
    }
  ): Promise<BuildingExpense> {
    const res = await apiClient.post<{ expense: any }>(`/buildings/${workspaceId}/expenses`, {
      title: payload.title,
      amount: payload.amount,
      category: payload.category,
      description: payload.description,
      expenseDate: payload.expenseDate,
      ...(payload.allocationMethod ? { allocationMethod: payload.allocationMethod } : {}),
      ...(payload.dueDate ? { dueDate: payload.dueDate } : {}),
    });
    const e = res.expense;
    return {
      id: e.id,
      title: e.title,
      description: e.description,
      amount: Number(e.amount),
      category: e.category,
      expenseDate: e.expenseDate ? new Date(e.expenseDate).toISOString().split('T')[0] : payload.expenseDate,
      status: e.status,
      buildingId: e.buildingId,
    };
  },

  async updateExpense(
    workspaceId: string,
    expenseId: string,
    payload: { title?: string; description?: string; category?: string }
  ): Promise<void> {
    await apiClient.patch(`/buildings/${workspaceId}/expenses/${expenseId}`, payload);
  },

  async deleteExpense(workspaceId: string, expenseId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/expenses/${expenseId}`);
  },

  // ----------------- Contributions & Payments -----------------
  async getContributions(
    workspaceId: string,
    filters?: { status?: string; apartmentId?: string }
  ): Promise<CommonContribution[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.apartmentId) params.append('apartmentId', filters.apartmentId);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const res = await apiClient.get<{ contributions: any[] }>(`/buildings/${workspaceId}/contributions${qs}`);
    return requireArray<any>(res.contributions, 'building contributions').map((c: any) => ({
      id: c.id,
      unitNumber: c.apartment?.number ?? null,
      ownerName: c.apartment?.ownerships?.[0]?.user?.fullName ?? null,
      period: c.dueDate
        ? new Date(c.dueDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
        : null,
      totalDue: Number(c.amount),
      status: c.status === 'PAID' ? 'RECORDED_PAID' : c.status,
      recordedDate: c.payments?.[0]?.paymentDate
        ? new Date(c.payments[0].paymentDate).toISOString().split('T')[0]
        : undefined,
    }));
  },

  async getPayments(workspaceId: string, contributionId?: string): Promise<BuildingPayment[]> {
    const qs = contributionId ? `?contributionId=${contributionId}` : '';
    const res = await apiClient.get<{ payments: any[] }>(`/buildings/${workspaceId}/payments${qs}`);
    return requireArray<any>(res.payments, 'building payments').map((p: any) => ({
      id: p.id,
      amount: Number(p.amount),
      paymentDate: p.paymentDate ? new Date(p.paymentDate).toISOString().split('T')[0] : null,
      method: p.method,
      proofUrl: p.proofUrl,
      contributionId: p.contributionId,
      apartmentNumber: p.contribution?.apartment?.number,
      expenseTitle: p.contribution?.expense?.title,
    }));
  },

  async recordPayment(
    workspaceId: string,
    contributionId: string,
    payload: { amount: number; paymentDate?: string; method?: string; proofUrl?: string }
  ): Promise<any> {
    const res = await apiClient.post(`/buildings/${workspaceId}/contributions/${contributionId}/payments`, {
      amount: payload.amount,
      paymentDate: payload.paymentDate || new Date().toISOString().split('T')[0],
      method: payload.method || 'BANK_TRANSFER',
      proofUrl: payload.proofUrl,
    });
    return res;
  },

  async reversePayment(workspaceId: string, paymentId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/payments/${paymentId}`);
  },

  async recordContributionPaid(workspaceId: string, contributionId: string): Promise<void> {
    throw new Error(`Recording a payment requires amount, date, and method from the user. Use recordPayment for contribution ${contributionId} in workspace ${workspaceId}.`);
  },

  // ----------------- Maintenance & Providers -----------------
  async getTickets(workspaceId: string): Promise<BuildingMaintenanceTicket[]> {
    const res = await apiClient.get<{ requests: any[] }>(`/buildings/${workspaceId}/maintenance-requests`);
    return requireArray<any>(res.requests, 'building maintenance requests').map((r: any) => ({
      id: r.id,
      ticketNumber: r.ticketNumber ?? null,
      title: r.title,
      location: r.apartment?.number ? `Apartment ${r.apartment.number}` : null,
      priority: r.priority?.toUpperCase() ?? null,
      status: r.status,
      assignedProviderName: r.interventions?.[0]?.serviceProvider?.companyName,
      assignedProviderId: r.interventions?.[0]?.serviceProviderId,
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : null,
      estimatedCost: r.estimatedCost == null ? null : Number(r.estimatedCost),
      description: r.description ?? '',
    }));
  },

  async createTicket(
    workspaceId: string,
    payload: { title: string; description: string; priority: string; category: string; apartmentId?: string }
  ): Promise<BuildingMaintenanceTicket> {
    const cleanPayload: any = {
      title: payload.title,
      description: payload.description,
      priority: payload.priority,
      category: payload.category,
    };
    if (payload.apartmentId && payload.apartmentId.trim()) {
      cleanPayload.apartmentId = payload.apartmentId.trim();
    }
    const res = await apiClient.post<{ request: any }>(`/buildings/${workspaceId}/maintenance-requests`, cleanPayload);

    const r = res.request;
    return {
      id: r.id,
      ticketNumber: r.ticketNumber ?? null,
      title: r.title,
      location: r.apartment?.number ? `Apartment ${r.apartment.number}` : null,
      priority: r.priority?.toUpperCase() ?? null,
      status: r.status,
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : null,
      estimatedCost: r.estimatedCost == null ? null : Number(r.estimatedCost),
      description: r.description ?? '',
    };
  },

  async updateTicketStatus(workspaceId: string, ticketId: string, status: string): Promise<void> {
    let mappedStatus = status;
    if (status === 'DISPATCHED') mappedStatus = 'ACCEPTED';
    if (status === 'NEW') mappedStatus = 'PENDING';
    await apiClient.patch(`/buildings/${workspaceId}/maintenance-requests/${ticketId}/review`, {
      status: mappedStatus,
    });
  },

  async reviewRequest(
    workspaceId: string,
    ticketId: string,
    payload: { status: 'ACCEPTED' | 'REJECTED' | string; notes?: string; rejectionReason?: string }
  ): Promise<void> {
    await apiClient.patch(`/buildings/${workspaceId}/maintenance-requests/${ticketId}/review`, {
      status: payload.status,
      notes: payload.notes || payload.rejectionReason,
    });
  },

  async getProviders(workspaceId: string): Promise<ServiceProvider[]> {
    const res = await apiClient.get<{ providers: any[] }>(`/buildings/${workspaceId}/service-providers`);
    const list = requireArray<any>(res.providers, 'service providers');
    return list.map((sp: any) => ({
      id: sp.id,
      name: sp.companyName ?? sp.displayName,
      category: sp.category ?? sp.serviceCategories?.join(', ') ?? null,
      contactPerson: sp.contactName,
      phone: sp.phone,
      email: sp.email,
      rating: sp.rating == null ? null : Number(sp.rating),
      activeContracts: sp.activeContracts == null ? null : Number(sp.activeContracts),
      complianceVerified: typeof sp.complianceVerified === 'boolean' ? sp.complianceVerified : null,
      hourlyRate: sp.hourlyRate == null ? null : Number(sp.hourlyRate),
      status: sp.status ?? null,
    }));
  },

  async createServiceProvider(
    workspaceId: string,
    dto: { companyName: string; contactName: string; phone: string; email: string; category?: string }
  ): Promise<any> {
    const res = await apiClient.post<{ serviceProvider: any }>(`/buildings/${workspaceId}/service-providers`, dto);
    return res.serviceProvider;
  },

  async updateServiceProvider(
    workspaceId: string,
    providerId: string,
    dto: Partial<{ companyName: string; contactName: string; phone: string; email: string; category?: string }>
  ): Promise<any> {
    const res = await apiClient.patch<{ serviceProvider: any }>(`/buildings/${workspaceId}/service-providers/${providerId}`, dto);
    return res.serviceProvider;
  },

  async deleteServiceProvider(
    workspaceId: string,
    providerId: string
  ): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/service-providers/${providerId}`);
  },

  // ----------------- Interventions -----------------
  async getInterventions(workspaceId: string): Promise<Intervention[]> {
    const res = await apiClient.get<{ interventions: any[] }>(`/buildings/${workspaceId}/interventions`);
    return requireArray<any>(res.interventions, 'building interventions').map((i: any) => ({
      id: i.id,
      instructions: i.instructions,
      plannedDate: i.plannedDate ? new Date(i.plannedDate).toISOString().split('T')[0] : undefined,
      status: i.status,
      progress: i.progress ?? null,
      completedAt: i.completedAt,
      maintenanceRequestId: i.maintenanceRequestId,
      serviceProviderId: i.serviceProviderId,
      serviceProvider: i.serviceProvider
        ? {
          id: i.serviceProvider.id,
          name: i.serviceProvider.companyName,
          category: i.serviceProvider.category ?? null,
          contactPerson: i.serviceProvider.contactName,
          phone: i.serviceProvider.phone,
          email: i.serviceProvider.email,
          rating: i.serviceProvider.rating == null ? null : Number(i.serviceProvider.rating),
          activeContracts: i.serviceProvider.activeContracts == null ? null : Number(i.serviceProvider.activeContracts),
          complianceVerified: typeof i.serviceProvider.complianceVerified === 'boolean' ? i.serviceProvider.complianceVerified : null,
          hourlyRate: i.serviceProvider.hourlyRate == null ? null : Number(i.serviceProvider.hourlyRate),
          status: i.serviceProvider.status ?? null,
        }
        : undefined,
      maintenanceRequest: i.maintenanceRequest
        ? {
          id: i.maintenanceRequest.id,
          ticketNumber: i.maintenanceRequest.ticketNumber ?? null,
          title: i.maintenanceRequest.title,
          location: i.maintenanceRequest.apartment?.number
            ? `Apartment ${i.maintenanceRequest.apartment.number}`
            : null,
          priority: i.maintenanceRequest.priority?.toUpperCase() ?? null,
          status: i.maintenanceRequest.status as any,
          createdAt: i.maintenanceRequest.createdAt
            ? new Date(i.maintenanceRequest.createdAt).toISOString().split('T')[0]
            : null,
          estimatedCost: i.maintenanceRequest.estimatedCost == null ? null : Number(i.maintenanceRequest.estimatedCost),
          description: i.maintenanceRequest.description ?? '',
        }
        : undefined,
    }));
  },

  async createIntervention(
    workspaceId: string,
    payload: { maintenanceRequestId: string; serviceProviderId: string; instructions: string; plannedDate?: string }
  ): Promise<any> {
    const res = await apiClient.post(`/buildings/${workspaceId}/interventions`, payload);
    return res;
  },

  async updateIntervention(
    workspaceId: string,
    interventionId: string,
    payload: { status?: string; progress?: number; instructions?: string }
  ): Promise<any> {
    const res = await apiClient.patch(`/buildings/${workspaceId}/interventions/${interventionId}`, payload);
    return res;
  },

  // ----------------- Documents -----------------
  async getDocuments(workspaceId: string): Promise<BuildingDocument[]> {
    const res = await apiClient.get<{ documents: any[] }>(`/buildings/${workspaceId}/documents`);
    return requireArray<any>(res.documents, 'building documents').map((d: any) => this._mapDocument(d));
  },

  _mapDocument(d: any): BuildingDocument {
    const name = d.name;
    if (typeof d.id !== 'string' || typeof name !== 'string' || !name.trim()) {
      throw new Error('The documents response contains an invalid document record.');
    }
    const ext = name.split('.').pop()?.toLowerCase();
    return {
      id: d.id,
      name,
      category: d.category ?? null,
      uploadDate: d.uploadedAt ? new Date(d.uploadedAt).toISOString().split('T')[0] : null,
      fileSize: d.fileSize ?? null,
      fileType: ext === 'docx' ? 'DOCX' : ext === 'xlsx' ? 'XLSX' : ext === 'pdf' ? 'PDF' : null,
      uploadedBy: d.uploader?.fullName ?? null,
      accessLevel: d.accessLevel ?? null,
      fileUrl: d.fileUrl,
    };
  },

  /**
   * Upload a real file via multipart/form-data to the backend upload endpoint.
   * Falls back to metadata-only creation if no file is provided.
   */
  async uploadDocumentFile(
    workspaceId: string,
    payload: { file?: File; name: string; category: string }
  ): Promise<BuildingDocument> {
    if (payload.file) {
      const formData = new FormData();
      formData.append('file', payload.file);
      formData.append('name', payload.name);
      formData.append('category', payload.category);

      const res = await apiClient.post<{ document: any }>(
        `/buildings/${workspaceId}/documents/upload`,
        formData,
      );
      return this._mapDocument(res.document);
    }

    throw new Error('A file is required. Document metadata cannot be submitted as a placeholder.');
  },

  /** @deprecated Use uploadDocumentFile instead */
  async uploadDocument(
    workspaceId: string,
    payload: { name: string; fileUrl: string; category: string; description?: string }
  ): Promise<BuildingDocument> {
    const res = await apiClient.post<{ document: any }>(`/buildings/${workspaceId}/documents`, {
      name: payload.name,
      fileUrl: payload.fileUrl,
      category: payload.category,
    });
    return this._mapDocument(res.document);
  },

  async deleteDocument(workspaceId: string, documentId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/documents/${documentId}`);
  },

  getDocumentDownloadUrl(workspaceId: string, documentId: string): string {
    const baseUrl = import.meta.env.VITE_API_URL || '/api';
    const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    return `${cleanBase}/buildings/${workspaceId}/documents/${documentId}/download`;
  },

  // ----------------- Announcements -----------------
  async getAnnouncements(workspaceId: string): Promise<Announcement[]> {
    const res = await apiClient.get<{ announcements: any[] }>(`/buildings/${workspaceId}/announcements`);
    return requireArray<any>(res.announcements, 'building announcements').map((a: any) => ({
      id: a.id,
      title: a.title,
      category: a.category ?? null,
      author: a.creator?.fullName ?? null,
      authorRole: a.creator?.role ?? null,
      date: a.publishedAt ? new Date(a.publishedAt).toISOString().split('T')[0] : null,
      content: a.content,
      pinned: a.isPinned ?? null,
      acknowledgedCount: Array.isArray(a.acknowledgements) ? a.acknowledgements.length : null,
      totalRecipients: typeof a.totalRecipients === 'number' ? a.totalRecipients : null,
    }));
  },

  async addAnnouncement(workspaceId: string, payload: { title: string; content: string; category?: string; pinned?: boolean; isPinned?: boolean; targetAudience?: string }): Promise<Announcement> {
    const res = await apiClient.post<{ announcement: any }>(`/buildings/${workspaceId}/announcements`, {
      title: payload.title,
      content: payload.content,
      isPinned: payload.pinned ?? payload.isPinned ?? false,
      pinned: payload.pinned ?? payload.isPinned ?? false,
      ...(payload.targetAudience !== undefined ? { targetAudience: payload.targetAudience } : {}),
      ...(payload.category !== undefined ? { category: payload.category } : {}),
    });

    const a = res.announcement;
    return {
      id: a.id,
      title: a.title,
      category: a.category ?? null,
      author: a.creator?.fullName ?? null,
      authorRole: a.creator?.role ?? null,
      date: a.publishedAt ? new Date(a.publishedAt).toISOString().split('T')[0] : null,
      content: a.content,
      pinned: a.isPinned ?? null,
      acknowledgedCount: Array.isArray(a.acknowledgements) ? a.acknowledgements.length : null,
      totalRecipients: typeof a.totalRecipients === 'number' ? a.totalRecipients : null,
    };
  },

  async updateAnnouncement(
    workspaceId: string,
    announcementId: string,
    payload: { title?: string; content?: string; category?: string; pinned?: boolean; isPinned?: boolean; targetAudience?: string }
  ): Promise<void> {
    const cleanPayload: any = {};
    if (payload.title !== undefined) cleanPayload.title = payload.title;
    if (payload.content !== undefined) cleanPayload.content = payload.content;
    if (payload.isPinned !== undefined || payload.pinned !== undefined) {
      cleanPayload.isPinned = payload.isPinned ?? payload.pinned;
      cleanPayload.pinned = cleanPayload.isPinned;
    }
    if (payload.targetAudience !== undefined) cleanPayload.targetAudience = payload.targetAudience;
    if (payload.category !== undefined) cleanPayload.category = payload.category;

    await apiClient.patch(`/buildings/${workspaceId}/announcements/${announcementId}`, cleanPayload);
  },

  async deleteAnnouncement(workspaceId: string, announcementId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/announcements/${announcementId}`);
  },

  // ----------------- Meetings & Voting -----------------
  async getMeetings(workspaceId: string, currentUserId?: string): Promise<AssemblyMeeting[]> {
    const res = await apiClient.get<{ meetings: any[] }>(`/buildings/${workspaceId}/meetings`);
    return requireArray<any>(res.meetings, 'building meetings').map((m: any) => {
      const status = m.status === 'CONCLUDED'
        ? 'CONCLUDED'
        : m.status === 'VOTING_OPEN'
          ? 'VOTING_OPEN'
          : m.status;

      return {
        id: m.id,
        title: m.title,
        date: m.meetingDate ? new Date(m.meetingDate).toISOString().split('T')[0] : '',
        location: m.location ?? null,
        type: m.type ?? null,
        status: status as any,
        quorumAchieved: m.quorumAchieved ?? null,
        quorumPercentage: m.quorumPercentage ?? null,
        agendaItems: (m.votes || []).map((v: any) => {
          const userVote = currentUserId
            ? (v.responses || []).find((r: any) => r.userId === currentUserId)?.choice
            : undefined;

          return {
            id: v.id,
            topic: v.title,
            requiresVote: v.requiresVote === true,
            userVote,
            votesFor: (v.responses || []).filter((r: any) => r.choice === 'FOR').length,
            votesAgainst: (v.responses || []).filter((r: any) => r.choice === 'AGAINST').length,
            votesAbstain: (v.responses || []).filter((r: any) => r.choice === 'ABSTAIN').length,
          };
        }),
      };
    });
  },

  async createMeeting(
    workspaceId: string,
    dto: { title: string; description?: string; meetingDate: string }
  ): Promise<any> {
    const res = await apiClient.post<{ meeting: any }>(`/buildings/${workspaceId}/meetings`, dto);
    return res.meeting;
  },

  async updateMeeting(
    workspaceId: string,
    meetingId: string,
    dto: { title?: string; description?: string; meetingDate?: string; status?: string }
  ): Promise<any> {
    const res = await apiClient.patch<{ meeting: any }>(`/buildings/${workspaceId}/meetings/${meetingId}`, dto);
    return res.meeting;
  },

  async deleteMeeting(workspaceId: string, meetingId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/meetings/${meetingId}`);
  },

  async createVote(
    workspaceId: string,
    meetingId: string,
    dto: { title: string; description?: string; startDate: string; endDate: string }
  ): Promise<any> {
    const res = await apiClient.post<{ vote: any }>(`/buildings/${workspaceId}/meetings/${meetingId}/votes`, dto);
    return res.vote;
  },

  async castVote(workspaceId: string, voteId: string, choice: 'FOR' | 'AGAINST' | 'ABSTAIN'): Promise<void> {
    await apiClient.post(`/buildings/${workspaceId}/votes/${voteId}/respond`, {
      choice,
    });
  },

  async getVoteResults(workspaceId: string, voteId: string): Promise<any> {
    return apiClient.get(`/buildings/${workspaceId}/votes/${voteId}/results`);
  },

  async getFinancialReport(workspaceId: string): Promise<any> {
    const res = await apiClient.get<{ report: any }>(`/buildings/${workspaceId}/reports/financial`);
    return res.report;
  },
};
