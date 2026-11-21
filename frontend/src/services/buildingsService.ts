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
    return (res.apartments || []).map((apt: any) => {
      const primaryOwner = apt.ownerships?.[0]?.user?.fullName || 'Property Owner';
      const primaryResident = apt.residencies?.[0]?.user?.fullName || 'Resident';
      return {
        id: apt.id,
        buildingId: apt.buildingId,
        unitNumber: apt.number,
        floor: apt.floor,
        type: (apt.type || '2BR') as any,
        areaSqFt: Number(apt.area),
        ownershipSharePercentage: apt.ownerships?.[0]?.ownershipPercentage
          ? Number(apt.ownerships[0].ownershipPercentage)
          : 5,
        residentName: primaryResident,
        ownerName: primaryOwner,
        status: (apt.residencies?.length ? 'OCCUPIED' : 'VACANT') as 'OCCUPIED' | 'VACANT',
        currentMonthlyDues: 180,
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
      type: '2BR',
      areaSqFt: Number(apt.area),
      ownershipSharePercentage: 5,
      residentName: 'Vacant',
      ownerName: 'Unassigned',
      status: 'VACANT',
      currentMonthlyDues: 180,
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
      startDate: payload.startDate || new Date().toISOString().split('T')[0],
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
      startDate: payload.startDate || new Date().toISOString().split('T')[0],
      isPrimary: payload.isPrimary ?? true,
    });
    return res;
  },

  // ----------------- Building Expenses -----------------
  async getExpenses(workspaceId: string): Promise<BuildingExpense[]> {
    const res = await apiClient.get<{ expenses: any[] }>(`/buildings/${workspaceId}/expenses`);
    return (res.expenses || []).map((e: any) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      amount: Number(e.amount),
      category: e.category,
      expenseDate: e.expenseDate ? new Date(e.expenseDate).toISOString().split('T')[0] : '2026-11-01',
      status: e.status || 'RECORDED',
      buildingId: e.buildingId,
      contributionsCount: e.contributions?.length ?? e._count?.contributions ?? 0,
      totalCollected: (e.contributions || []).reduce((acc: number, c: any) => acc + Number(c.paidAmount || 0), 0),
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
      allocationMethod: payload.allocationMethod || 'AREA_PRORATA',
      dueDate: payload.dueDate || new Date().toISOString().split('T')[0],
    });
    const e = res.expense;
    return {
      id: e.id,
      title: e.title,
      description: e.description,
      amount: Number(e.amount),
      category: e.category,
      expenseDate: e.expenseDate ? new Date(e.expenseDate).toISOString().split('T')[0] : payload.expenseDate,
      status: e.status || 'RECORDED',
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
    return (res.contributions || []).map((c: any) => ({
      id: c.id,
      unitNumber: c.apartment?.number || 'Unit',
      ownerName: c.apartment?.ownerships?.[0]?.user?.fullName || 'Co-owner',
      period: c.dueDate
        ? new Date(c.dueDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
        : 'Nov 2026',
      baseDues: Number(c.amount) * 0.7,
      reserveFundContribution: Number(c.amount) * 0.3,
      specialAssessments: 0,
      totalDue: Number(c.amount),
      status: (c.status === 'PAID' ? 'RECORDED_PAID' : c.status === 'PARTIALLY_PAID' ? 'PENDING' : 'PENDING') as
        | 'RECORDED_PAID'
        | 'PENDING',
      recordedDate: c.payments?.[0]?.paymentDate
        ? new Date(c.payments[0].paymentDate).toISOString().split('T')[0]
        : undefined,
    }));
  },

  async getPayments(workspaceId: string, contributionId?: string): Promise<BuildingPayment[]> {
    const qs = contributionId ? `?contributionId=${contributionId}` : '';
    const res = await apiClient.get<{ payments: any[] }>(`/buildings/${workspaceId}/payments${qs}`);
    return (res.payments || []).map((p: any) => ({
      id: p.id,
      amount: Number(p.amount),
      paymentDate: p.paymentDate ? new Date(p.paymentDate).toISOString().split('T')[0] : '2026-11-01',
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

  async recordContributionPaid(workspaceId: string, contributionId: string, amount: number = 180): Promise<void> {
    await this.recordPayment(workspaceId, contributionId, {
      amount,
      paymentDate: new Date().toISOString().split('T')[0],
      method: 'BANK_TRANSFER',
    });
  },

  // ----------------- Maintenance & Providers -----------------
  async getTickets(workspaceId: string): Promise<BuildingMaintenanceTicket[]> {
    const res = await apiClient.get<{ requests: any[] }>(`/buildings/${workspaceId}/maintenance-requests`);
    return (res.requests || []).map((r: any) => ({
      id: r.id,
      ticketNumber: `TKT-${r.id.substring(0, 4).toUpperCase()}`,
      title: r.title,
      buildingName: 'Main Residence',
      location: r.apartment?.number ? `Apartment ${r.apartment.number}` : 'Common Area',
      priority: (r.priority?.toUpperCase() || 'MEDIUM') as any,
      status: (r.status === 'COMPLETED'
        ? 'COMPLETED'
        : r.status === 'IN_PROGRESS'
          ? 'IN_PROGRESS'
          : r.status === 'ACCEPTED'
            ? 'DISPATCHED'
            : 'NEW') as any,
      assignedProviderName: r.interventions?.[0]?.serviceProvider?.companyName,
      assignedProviderId: r.interventions?.[0]?.serviceProviderId,
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : '2026-11-01',
      estimatedCost: 250,
      description: r.description,
    }));
  },

  async createTicket(
    workspaceId: string,
    payload: { title: string; description: string; priority: string; category: string; apartmentId?: string }
  ): Promise<BuildingMaintenanceTicket> {
    const cleanPayload: any = {
      title: payload.title,
      description: payload.description,
      priority: payload.priority || 'MEDIUM',
      category: payload.category || 'GENERAL',
    };
    if (payload.apartmentId && payload.apartmentId.trim()) {
      cleanPayload.apartmentId = payload.apartmentId.trim();
    }
    const res = await apiClient.post<{ request: any }>(`/buildings/${workspaceId}/maintenance-requests`, cleanPayload);

    const r = res.request;
    return {
      id: r.id,
      ticketNumber: `TKT-${r.id.substring(0, 4).toUpperCase()}`,
      title: r.title,
      buildingName: 'Main Residence',
      location: 'Common Area',
      priority: (r.priority?.toUpperCase() || 'MEDIUM') as any,
      status: 'NEW',
      createdAt: new Date().toISOString().split('T')[0],
      estimatedCost: 250,
      description: r.description,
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
    const res = await apiClient.get<{ providers?: any[]; serviceProviders?: any[] }>(`/buildings/${workspaceId}/service-providers`);
    const list = res.providers || res.serviceProviders || [];
    return list.map((sp: any) => ({
      id: sp.id,
      name: sp.companyName,
      category: 'Plumbing & Pipes' as any,
      contactPerson: sp.contactName,
      phone: sp.phone,
      email: sp.email,
      rating: 4.8,
      activeContracts: 2,
      complianceVerified: true,
      hourlyRate: 65,
      status: 'AVAILABLE' as const,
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
    return (res.interventions || []).map((i: any) => ({
      id: i.id,
      instructions: i.instructions,
      plannedDate: i.plannedDate ? new Date(i.plannedDate).toISOString().split('T')[0] : undefined,
      status: i.status || 'ASSIGNED',
      progress: i.progress ?? 0,
      completedAt: i.completedAt,
      maintenanceRequestId: i.maintenanceRequestId,
      serviceProviderId: i.serviceProviderId,
      serviceProvider: i.serviceProvider
        ? {
          id: i.serviceProvider.id,
          name: i.serviceProvider.companyName,
          category: 'Plumbing & Pipes' as any,
          contactPerson: i.serviceProvider.contactName,
          phone: i.serviceProvider.phone,
          email: i.serviceProvider.email,
          rating: 4.8,
          activeContracts: 1,
          complianceVerified: true,
          hourlyRate: 65,
          status: 'AVAILABLE' as const,
        }
        : undefined,
      maintenanceRequest: i.maintenanceRequest
        ? {
          id: i.maintenanceRequest.id,
          ticketNumber: `TKT-${i.maintenanceRequest.id.substring(0, 4).toUpperCase()}`,
          title: i.maintenanceRequest.title,
          buildingName: 'Main Residence',
          location: i.maintenanceRequest.apartment?.number
            ? `Apartment ${i.maintenanceRequest.apartment.number}`
            : 'Common Area',
          priority: (i.maintenanceRequest.priority?.toUpperCase() || 'MEDIUM') as any,
          status: i.maintenanceRequest.status as any,
          createdAt: i.maintenanceRequest.createdAt
            ? new Date(i.maintenanceRequest.createdAt).toISOString().split('T')[0]
            : '2026-11-01',
          estimatedCost: 250,
          description: i.maintenanceRequest.description,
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
    return (res.documents || []).map((d: any) => this._mapDocument(d));
  },

  _mapDocument(d: any): BuildingDocument {
    const name = d.name || 'Document';
    const ext = name.split('.').pop()?.toLowerCase();
    return {
      id: d.id,
      name,
      category: (d.category || 'GENERAL') as any,
      uploadDate: d.uploadedAt ? new Date(d.uploadedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      fileSize: d.fileSize || '',
      fileType: (ext === 'docx' ? 'DOCX' : ext === 'xlsx' ? 'XLSX' : 'PDF') as any,
      uploadedBy: d.uploader?.fullName || 'Property Manager',
      accessLevel: 'ALL_RESIDENTS' as const,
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

    // Metadata-only fallback (no physical file)
    const res = await apiClient.post<{ document: any }>(`/buildings/${workspaceId}/documents`, {
      name: payload.name,
      fileUrl: `/uploads/documents/placeholder-${Date.now()}.pdf`,
      category: payload.category,
    });
    return this._mapDocument(res.document);
  },

  /** @deprecated Use uploadDocumentFile instead */
  async uploadDocument(
    workspaceId: string,
    payload: { name: string; fileUrl: string; category: string; description?: string }
  ): Promise<BuildingDocument> {
    const res = await apiClient.post<{ document: any }>(`/buildings/${workspaceId}/documents`, {
      name: payload.name,
      fileUrl: payload.fileUrl || '/uploads/documents/placeholder.pdf',
      category: payload.category || 'GENERAL',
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
    return (res.announcements || []).map((a: any) => ({
      id: a.id,
      title: a.title,
      category: 'General Notice' as any,
      author: a.creator?.fullName || 'Management Board',
      authorRole: 'Manager',
      date: a.publishedAt ? new Date(a.publishedAt).toISOString().split('T')[0] : '2026-11-01',
      content: a.content,
      pinned: true,
      acknowledgedCount: 12,
      totalRecipients: 24,
    }));
  },

  async addAnnouncement(workspaceId: string, payload: { title: string; content: string; category?: string; pinned?: boolean; isPinned?: boolean; targetAudience?: string }): Promise<Announcement> {
    const res = await apiClient.post<{ announcement: any }>(`/buildings/${workspaceId}/announcements`, {
      title: payload.title,
      content: payload.content,
      isPinned: payload.pinned ?? payload.isPinned ?? false,
      pinned: payload.pinned ?? payload.isPinned ?? false,
      targetAudience: payload.targetAudience ?? 'ALL_RESIDENTS',
      category: payload.category ?? 'General Notice',
    });

    const a = res.announcement;
    return {
      id: a.id,
      title: a.title,
      category: (payload.category as any) || 'General Notice',
      author: 'Property Manager',
      authorRole: 'Manager',
      date: new Date().toISOString().split('T')[0],
      content: a.content,
      pinned: payload.pinned ?? payload.isPinned ?? false,
      acknowledgedCount: 0,
      totalRecipients: 24,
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
    return (res.meetings || []).map((m: any) => {
      const hasVotes = m.votes && m.votes.length > 0;
      const status = m.status === 'CONCLUDED'
        ? 'CONCLUDED'
        : m.status === 'VOTING_OPEN' || hasVotes
          ? 'VOTING_OPEN'
          : 'SCHEDULED';

      return {
        id: m.id,
        title: m.title,
        date: m.meetingDate ? new Date(m.meetingDate).toISOString().split('T')[0] : '2026-11-20',
        location: m.description || 'Community Hall & Hybrid Meet',
        type: 'Annual General Assembly' as const,
        status: status as any,
        quorumAchieved: true,
        quorumPercentage: 78,
        agendaItems: (m.votes || []).map((v: any) => {
          const userVote = currentUserId
            ? (v.responses || []).find((r: any) => r.userId === currentUserId)?.choice
            : undefined;

          return {
            id: v.id,
            topic: v.title,
            requiresVote: true,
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
