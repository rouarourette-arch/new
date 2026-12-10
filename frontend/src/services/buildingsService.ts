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

function mapBuildingContribution(contribution: any, expense?: any): CommonContribution {
  const sourceExpense = contribution.expense ?? expense;
  const periodDate = sourceExpense?.expenseDate ?? contribution.dueDate;
  return {
    id: contribution.id,
    apartmentId: contribution.apartmentId ?? contribution.apartment?.id ?? null,
    expenseId: contribution.expenseId ?? sourceExpense?.id ?? null,
    unitNumber: contribution.apartment?.number ?? null,
    purpose: sourceExpense?.title ?? null,
    category: sourceExpense?.category ?? null,
    ownerName: contribution.apartment?.ownerships?.[0]?.user?.fullName ?? null,
    period: periodDate
      ? new Date(periodDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
      : null,
    totalDue: Number(contribution.amount),
    amountPaid: Number(contribution.paidAmount),
    remainingBalance: Number(contribution.remainingAmount),
    dueDate: contribution.dueDate ? new Date(contribution.dueDate).toISOString().split('T')[0] : null,
    status: contribution.status === 'PAID' ? 'RECORDED_PAID' : contribution.status,
    recordedDate: contribution.payments?.[0]?.paymentDate
      ? new Date(contribution.payments[0].paymentDate).toISOString().split('T')[0]
      : undefined,
  };
}

function mapBuildingExpense(expense: any, workspaceId: string): BuildingExpense {
  const contributions = Array.isArray(expense.contributions)
    ? expense.contributions.map((contribution: any) => mapBuildingContribution(contribution, expense))
    : undefined;
  return {
    id: expense.id,
    title: expense.title,
    description: expense.description,
    amount: Number(expense.amount),
    category: expense.category,
    expenseDate: expense.expenseDate ? new Date(expense.expenseDate).toISOString().split('T')[0] : '',
    status: expense.status,
    buildingId: expense.buildingId ?? workspaceId,
    contributionsCount: expense.contributionsCount ?? contributions?.length ?? null,
    totalCollected: expense.totalPaid == null
      ? contributions?.reduce((sum: number, contribution: CommonContribution) => sum + (contribution.amountPaid ?? 0), 0) ?? null
      : Number(expense.totalPaid),
    contributions,
  };
}

function mapMaintenanceTicket(request: any): BuildingMaintenanceTicket {
  const activeIntervention = request.interventions?.find((intervention: any) => !['COMPLETED', 'CANCELLED'].includes(intervention.status))
    ?? request.interventions?.[0];
  return {
    id: request.id,
    ticketNumber: request.ticketNumber ?? null,
    title: request.title,
    location: request.apartment?.number
      ? `Apartment ${request.apartment.number}`
      : request.locationLabel ? `Shared area: ${request.locationLabel}` : 'Shared building area',
    locationLabel: request.apartment?.number ? `Apartment ${request.apartment.number}` : request.locationLabel ?? 'Shared building area',
    category: request.category ?? null,
    createdByName: request.user?.fullName ?? null,
    priority: request.priority?.toUpperCase() ?? null,
    status: request.status,
    assignedProviderName: activeIntervention?.serviceProvider?.companyName,
    assignedProviderId: activeIntervention?.serviceProviderId,
    completionPending: request.interventions?.some((intervention: any) => intervention.status === 'COMPLETED' && intervention.progress === 100) ?? false,
    completedInterventionId: request.status === 'COMPLETED' ? request.interventions?.find((intervention: any) => intervention.status === 'COMPLETED' && intervention.progress === 100)?.id ?? null : null,
    providerReviewId: request.interventions?.find((intervention: any) => intervention.providerReview)?.providerReview?.id ?? null,
    providerReviewsAvailable: request.providerReviewsAvailable === true,
    createdAt: request.createdAt ? new Date(request.createdAt).toISOString().split('T')[0] : null,
    description: request.description ?? '',
    history: Array.isArray(request.history) ? request.history.map((event: any) => ({
      id: event.id,
      action: event.action,
      createdAt: event.createdAt ? new Date(event.createdAt).toISOString() : '',
      actorName: event.user?.fullName ?? null,
    })) : [],
  };
}

function mapBuildingIntervention(intervention: any): Intervention {
  return {
    id: intervention.id,
    instructions: intervention.instructions,
    plannedDate: intervention.plannedDate ? new Date(intervention.plannedDate).toISOString().split('T')[0] : undefined,
    status: intervention.status,
    progress: intervention.progress ?? 0,
    completedAt: intervention.completedAt ? new Date(intervention.completedAt).toISOString() : null,
    maintenanceRequestId: intervention.maintenanceRequestId,
    serviceProviderId: intervention.serviceProviderId,
    history: Array.isArray(intervention.history) ? intervention.history.map((event: any) => ({
      id: event.id,
      action: event.action,
      createdAt: event.createdAt ? new Date(event.createdAt).toISOString() : '',
      actorName: event.user?.fullName ?? null,
    })) : [],
    serviceProvider: intervention.serviceProvider ? {
      id: intervention.serviceProvider.id,
      name: intervention.serviceProvider.companyName,
      category: intervention.serviceProvider.category ?? null,
      contactPerson: intervention.serviceProvider.contactName,
      phone: intervention.serviceProvider.phone,
      email: intervention.serviceProvider.email,
      isApprovedForBuilding: intervention.serviceProvider.isApprovedForBuilding,
    } : undefined,
    maintenanceRequest: intervention.maintenanceRequest ? {
      id: intervention.maintenanceRequest.id,
      title: intervention.maintenanceRequest.title,
      location: intervention.maintenanceRequest.apartment?.number
        ? `Apartment ${intervention.maintenanceRequest.apartment.number}`
        : intervention.maintenanceRequest.locationLabel ? `Shared area: ${intervention.maintenanceRequest.locationLabel}` : 'Shared building area',
      priority: intervention.maintenanceRequest.priority?.toUpperCase() ?? null,
      status: intervention.maintenanceRequest.status,
      createdAt: intervention.maintenanceRequest.createdAt
        ? new Date(intervention.maintenanceRequest.createdAt).toISOString().split('T')[0]
        : null,
      description: intervention.maintenanceRequest.description ?? '',
    } : undefined,
  };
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
        residentName: apt.currentResidents?.[0]?.user?.fullName ?? null,
        ownerName: apt.currentOwners?.[0]?.user?.fullName ?? null,
        residentUserId: apt.currentResidents?.[0]?.user?.id ?? null,
        ownerUserId: apt.currentOwners?.[0]?.user?.id ?? null,
        activeOwnershipId: apt.currentOwners?.[0]?.id ?? null,
        activeResidencyId: apt.currentResidents?.[0]?.id ?? null,
        description: apt.description ?? null,
        status: (apt.currentResidents?.length ? 'OCCUPIED' : 'VACANT') as 'OCCUPIED' | 'VACANT',
        currentMonthlyDues: apt.currentMonthlyDues == null ? null : Number(apt.currentMonthlyDues),
        currentMonthlyDuesMonth: apt.currentMonthlyDuesMonth ?? null,
        monthlyRent: apt.monthlyRent == null ? null : Number(apt.monthlyRent),
      };
    });
  },

  async getUnitDetails(workspaceId: string, apartmentId: string): Promise<any> {
    const res = await apiClient.get<{ apartment: any }>(`/buildings/${workspaceId}/apartments/${apartmentId}`);
    return res.apartment;
  },

  async createUnit(
    workspaceId: string,
    payload: { unitNumber: string; floor: number; squareMeters: number; description?: string; monthlyRent?: number }
  ): Promise<Unit> {
    const res = await apiClient.post<{ apartment: any }>(`/buildings/${workspaceId}/apartments`, {
      number: payload.unitNumber,
      floor: payload.floor,
      area: payload.squareMeters,
      description: payload.description,
      monthlyRent: payload.monthlyRent,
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
      activeOwnershipId: null,
      activeResidencyId: null,
      description: apt.description ?? null,
      currentMonthlyDues: null,
      currentMonthlyDuesMonth: null,
      monthlyRent: apt.monthlyRent == null ? null : Number(apt.monthlyRent),
      status: 'VACANT',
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
    payload: { userId: string; startDate?: string }
  ): Promise<any> {
    const res = await apiClient.post(`/buildings/${workspaceId}/apartments/${apartmentId}/ownerships`, {
      userId: payload.userId,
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

  async updateOwnership(
    workspaceId: string,
    apartmentId: string,
    ownershipId: string,
    payload: { endDate?: string | null }
  ): Promise<any> {
    return apiClient.patch(
      `/buildings/${workspaceId}/apartments/${apartmentId}/ownerships/${ownershipId}`,
      payload,
    );
  },

  async updateResidency(
    workspaceId: string,
    apartmentId: string,
    residencyId: string,
    payload: { isPrimary?: boolean; endDate?: string | null }
  ): Promise<any> {
    return apiClient.patch(
      `/buildings/${workspaceId}/apartments/${apartmentId}/residencies/${residencyId}`,
      payload,
    );
  },

  // ----------------- Building Expenses -----------------
  async getExpenses(workspaceId: string): Promise<BuildingExpense[]> {
    const res = await apiClient.get<{ expenses: any[] }>(`/buildings/${workspaceId}/expenses`);
    return requireArray<any>(res.expenses, 'building expenses').map((expense) => mapBuildingExpense(expense, workspaceId));
  },

  async createExpense(
    workspaceId: string,
    payload: {
      title: string;
      amount: number;
      category: string;
      description?: string;
      expenseDate: string;
      dueDate?: string;
      apartmentIds?: string[];
    }
  ): Promise<BuildingExpense> {
    const res = await apiClient.post<{ expense: any }>(`/buildings/${workspaceId}/expenses`, {
      title: payload.title,
      amount: payload.amount,
      category: payload.category,
      description: payload.description,
      expenseDate: payload.expenseDate,
      ...(payload.dueDate ? { dueDate: payload.dueDate } : {}),
      ...(payload.apartmentIds ? { apartmentIds: payload.apartmentIds } : {}),
    });
    const e = res.expense;
    const created = mapBuildingExpense(e, workspaceId);
    return { ...created, expenseDate: created.expenseDate || payload.expenseDate };
  },

  async updateExpense(
    workspaceId: string,
    expenseId: string,
    payload: { title?: string; description?: string; category?: string; amount?: number; dueDate?: string }
  ): Promise<BuildingExpense> {
    const res = await apiClient.patch<{ expense: any }>(`/buildings/${workspaceId}/expenses/${expenseId}`, payload);
    return mapBuildingExpense(res.expense, workspaceId);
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
    return requireArray<any>(res.contributions, 'building contributions').map((contribution) => mapBuildingContribution(contribution));
  },

  async generateMonthlyDues(workspaceId: string, month: string): Promise<{
    generated: boolean; extended?: boolean; reason?: string; apartmentCount?: number;
    totalEligibleApartmentCount?: number; previouslyProcessedApartmentCount?: number; newlyProcessedApartmentCount?: number;
  }> {
    return apiClient.post(`/buildings/${workspaceId}/contributions/monthly-dues/generate?month=${encodeURIComponent(month)}`, {});
  },

  async generateMonthlyRent(workspaceId: string, month: string): Promise<{ generated: boolean; reason?: string; apartmentCount?: number }> {
    return apiClient.post(`/buildings/${workspaceId}/contributions/monthly-rent/generate?month=${encodeURIComponent(month)}`, {});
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
      category: p.contribution?.expense?.category ?? null,
      payerName: p.recordedBy?.fullName ?? p.recordedBy?.email ?? null,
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

  async recordContributionPaid(workspaceId: string, contributionId: string): Promise<void> {
    throw new Error(`Recording a payment requires amount, date, and method from the user. Use recordPayment for contribution ${contributionId} in workspace ${workspaceId}.`);
  },

  // ----------------- Maintenance & Providers -----------------
  async getTickets(workspaceId: string): Promise<BuildingMaintenanceTicket[]> {
    const res = await apiClient.get<{ requests: any[] }>(`/buildings/${workspaceId}/maintenance-requests`);
    return requireArray<any>(res.requests, 'building maintenance requests').map(mapMaintenanceTicket);
  },

  async createTicket(
    workspaceId: string,
    payload: { title: string; description: string; priority: string; category: string; apartmentId?: string; locationLabel?: string }
  ): Promise<BuildingMaintenanceTicket> {
    const cleanPayload: any = {
      title: payload.title,
      description: payload.description,
      priority: payload.priority,
      category: payload.category,
      locationLabel: payload.locationLabel,
    };
    if (payload.apartmentId && payload.apartmentId.trim()) {
      cleanPayload.apartmentId = payload.apartmentId.trim();
    }
    const res = await apiClient.post<{ request: any }>(`/buildings/${workspaceId}/maintenance-requests`, cleanPayload);

    const r = res.request;
    return mapMaintenanceTicket(r);
  },

  async updateTicketStatus(workspaceId: string, ticketId: string, status: string): Promise<BuildingMaintenanceTicket> {
    let mappedStatus = status;
    if (status === 'DISPATCHED') mappedStatus = 'ACCEPTED';
    if (status === 'NEW') mappedStatus = 'PENDING';
    const res = await apiClient.patch<{ request: any }>(`/buildings/${workspaceId}/maintenance-requests/${ticketId}/review`, {
      status: mappedStatus,
    });
    return mapMaintenanceTicket(res.request);
  },

  async reviewRequest(
    workspaceId: string,
    ticketId: string,
    payload: { status: 'ACCEPTED' | 'REJECTED' | string; notes?: string; rejectionReason?: string }
  ): Promise<BuildingMaintenanceTicket> {
    const res = await apiClient.patch<{ request: any }>(`/buildings/${workspaceId}/maintenance-requests/${ticketId}/review`, {
      status: payload.status,
      notes: payload.notes || payload.rejectionReason,
    });
    return mapMaintenanceTicket(res.request);
  },

  async getProviders(workspaceId: string): Promise<ServiceProvider[]> {
    const res = await apiClient.get<{ providers: any[] }>(`/buildings/${workspaceId}/service-providers`);
    const list = requireArray<any>(res.providers, 'service providers');
    return list.map((sp: any) => ({
      id: sp.id,
      name: sp.companyName ?? sp.displayName,
      category: sp.category ?? sp.serviceCategories?.join(', ') ?? sp.user?.providerProfile?.serviceCategories?.join(', ') ?? null,
      contactPerson: sp.contactName,
      phone: sp.phone,
      email: sp.email,
      rating: sp.averageRating == null ? null : Number(sp.averageRating),
      activeContracts: Number(sp.completedInterventionsCount ?? 0),
      complianceVerified: typeof sp.complianceVerified === 'boolean' ? sp.complianceVerified : null,
      hourlyRate: sp.hourlyRate == null ? null : Number(sp.hourlyRate),
      status: sp.accountActive && sp.profileActive ? 'AVAILABLE' : 'INACTIVE',
      isApprovedForBuilding: sp.isApprovedForBuilding === true,
      buildingAssignmentId: sp.buildingAssignmentId ?? null,
      serviceCategories: Array.isArray(sp.serviceCategories) ? sp.serviceCategories : [],
      accountActive: sp.accountActive === true,
      profileActive: sp.profileActive === true,
      completedInterventionsCount: Number(sp.completedInterventionsCount ?? 0),
      completedInterventions: Array.isArray(sp.completedInterventions) ? sp.completedInterventions : [],
      averageRating: sp.averageRating == null ? null : Number(sp.averageRating),
      reviewCount: Number(sp.reviewCount ?? 0),
      reviews: Array.isArray(sp.reviews) ? sp.reviews : [],
      providerReviewsAvailable: sp.providerReviewsAvailable === true,
    }));
  },

  // ----------------- Interventions -----------------
  async getInterventions(workspaceId: string): Promise<Intervention[]> {
    const res = await apiClient.get<{ interventions: any[] }>(`/buildings/${workspaceId}/interventions`);
    return requireArray<any>(res.interventions, 'building interventions').map(mapBuildingIntervention);
  },

  async createIntervention(
    workspaceId: string,
    payload: { maintenanceRequestId: string; serviceProviderId: string; instructions: string; plannedDate?: string }
  ): Promise<Intervention> {
    const res = await apiClient.post<{ intervention: any }>(`/buildings/${workspaceId}/interventions`, payload);
    return mapBuildingIntervention(res.intervention);
  },

  async updateIntervention(
    workspaceId: string,
    interventionId: string,
    payload: { status?: string; progress?: number; instructions?: string }
  ): Promise<Intervention> {
    const res = await apiClient.patch<{ intervention: any }>(`/buildings/${workspaceId}/interventions/${interventionId}`, payload);
    return mapBuildingIntervention(res.intervention);
  },

  async rateIntervention(workspaceId: string, interventionId: string, payload: { rating: number; review?: string }): Promise<any> {
    const res = await apiClient.post<{ review: any }>(`/buildings/${workspaceId}/interventions/${interventionId}/rating`, payload);
    if (!res.review?.id) throw new Error('The server did not return the saved provider review.');
    return res.review;
  },

  // ----------------- Documents -----------------
  async getDocuments(workspaceId: string, options: { archived?: boolean } = {}): Promise<BuildingDocument[]> {
    const res = await apiClient.get<{ documents: any[] }>(`/buildings/${workspaceId}/documents`, {
      params: options.archived === undefined ? undefined : { archived: String(options.archived) },
    });
    return requireArray<any>(res.documents, 'building documents').map((d: any) => this._mapDocument(d));
  },

  _mapDocument(d: any): BuildingDocument {
    const name = d.name;
    if (typeof d.id !== 'string' || typeof name !== 'string' || !name.trim()) {
      throw new Error('The documents response contains an invalid document record.');
    }
    return {
      id: d.id,
      name,
      category: d.category ?? 'GENERAL',
      uploadDate: d.uploadedAt ? new Date(d.uploadedAt).toISOString().split('T')[0] : null,
      documentDate: d.documentDate ? new Date(d.documentDate).toISOString().split('T')[0] : null,
      fileSize: typeof d.fileSizeBytes === 'number' ? `${(d.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB` : null,
      fileSizeBytes: typeof d.fileSizeBytes === 'number' ? d.fileSizeBytes : null,
      fileType: typeof d.fileType === 'string' ? d.fileType.toUpperCase() : null,
      uploadedBy: d.uploader?.fullName ?? null,
      accessLevel: d.accessLevel ?? 'ALL_RESIDENTS',
      description: d.description ?? null,
      fileAvailable: d.fileAvailable === true,
      archivedAt: d.archivedAt ? new Date(d.archivedAt).toISOString() : null,
    };
  },

  /**
   * Upload a real file via multipart/form-data to the backend upload endpoint.
   */
  async uploadDocumentFile(
    workspaceId: string,
    payload: { file: File; name: string; category: string; description?: string; documentDate?: string; accessLevel: string }
  ): Promise<BuildingDocument> {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('name', payload.name);
    formData.append('category', payload.category);
    formData.append('accessLevel', payload.accessLevel);
    if (payload.description) formData.append('description', payload.description);
    if (payload.documentDate) formData.append('documentDate', payload.documentDate);
    const res = await apiClient.post<{ document: any }>(`/buildings/${workspaceId}/documents/upload`, formData);
    return this._mapDocument(res.document);
  },

  async replaceDocumentFile(workspaceId: string, documentId: string, file: File): Promise<BuildingDocument> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<{ document: any }>(`/buildings/${workspaceId}/documents/${documentId}/replace`, formData);
    return this._mapDocument(res.document);
  },

  async updateDocument(workspaceId: string, documentId: string, payload: Partial<Pick<BuildingDocument, 'name' | 'category' | 'description' | 'documentDate' | 'accessLevel'>>): Promise<BuildingDocument> {
    const res = await apiClient.patch<{ document: any }>(`/buildings/${workspaceId}/documents/${documentId}`, payload);
    return this._mapDocument(res.document);
  },

  async archiveDocument(workspaceId: string, documentId: string): Promise<BuildingDocument> {
    const res = await apiClient.patch<{ document: any }>(`/buildings/${workspaceId}/documents/${documentId}/archive`, {});
    return this._mapDocument(res.document);
  },

  async restoreDocument(workspaceId: string, documentId: string): Promise<BuildingDocument> {
    const res = await apiClient.patch<{ document: any }>(`/buildings/${workspaceId}/documents/${documentId}/restore`, {});
    return this._mapDocument(res.document);
  },

  async deleteDocument(workspaceId: string, documentId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/documents/${documentId}`);
  },

  async getDocumentFile(workspaceId: string, documentId: string, inline = false): Promise<Blob> {
    return apiClient.getBlob(`/buildings/${workspaceId}/documents/${documentId}/download`, {
      disposition: inline ? 'inline' : 'attachment',
    });
  },

  // ----------------- Announcements -----------------
  async getAnnouncements(workspaceId: string, archived = false): Promise<Announcement[]> {
    const res = await apiClient.get<{ announcements: any[] }>(`/buildings/${workspaceId}/announcements${archived ? '?archived=true' : ''}`);
    return requireArray<any>(res.announcements, 'building announcements').map((a: any) => ({
      id: a.id,
      title: a.title,
      category: a.category ?? null,
      targetAudience: a.targetAudience ?? 'ALL_RESIDENTS',
      author: a.creator?.fullName ?? null,
      authorRole: a.creator?.role ?? null,
      date: a.publishedAt ? new Date(a.publishedAt).toISOString().split('T')[0] : null,
      content: a.content,
      pinned: a.isPinned ?? null,
      acknowledgedCount: typeof a.acknowledgedCount === 'number' ? a.acknowledgedCount : (Array.isArray(a.acknowledgements) ? a.acknowledgements.length : null),
      totalRecipients: typeof a.eligibleResidentCount === 'number' ? a.eligibleResidentCount : (typeof a.totalRecipients === 'number' ? a.totalRecipients : null),
      eligibleResidentCount: typeof a.eligibleResidentCount === 'number' ? a.eligibleResidentCount : undefined,
      unacknowledgedCount: typeof a.unacknowledgedCount === 'number' ? a.unacknowledgedCount : undefined,
      acknowledgedResidents: Array.isArray(a.acknowledgedResidents) ? a.acknowledgedResidents : undefined,
      unacknowledgedResidents: Array.isArray(a.unacknowledgedResidents) ? a.unacknowledgedResidents : undefined,
      isAcknowledged: a.isAcknowledged === true,
      archivedAt: a.archivedAt ?? null,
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
      targetAudience: a.targetAudience ?? 'ALL_RESIDENTS',
      author: a.creator?.fullName ?? null,
      authorRole: a.creator?.role ?? null,
      date: a.publishedAt ? new Date(a.publishedAt).toISOString().split('T')[0] : null,
      content: a.content,
      pinned: a.isPinned ?? null,
      acknowledgedCount: typeof a.acknowledgedCount === 'number' ? a.acknowledgedCount : (Array.isArray(a.acknowledgements) ? a.acknowledgements.length : null),
      totalRecipients: typeof a.eligibleResidentCount === 'number' ? a.eligibleResidentCount : (typeof a.totalRecipients === 'number' ? a.totalRecipients : null),
      eligibleResidentCount: typeof a.eligibleResidentCount === 'number' ? a.eligibleResidentCount : undefined,
      unacknowledgedCount: typeof a.unacknowledgedCount === 'number' ? a.unacknowledgedCount : undefined,
      acknowledgedResidents: Array.isArray(a.acknowledgedResidents) ? a.acknowledgedResidents : undefined,
      unacknowledgedResidents: Array.isArray(a.unacknowledgedResidents) ? a.unacknowledgedResidents : undefined,
      isAcknowledged: a.isAcknowledged === true,
      archivedAt: a.archivedAt ?? null,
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

  async acknowledgeAnnouncement(workspaceId: string, announcementId: string): Promise<void> {
    await apiClient.post(`/buildings/${workspaceId}/announcements/${announcementId}/acknowledge`, {});
  },

  async deleteAnnouncement(workspaceId: string, announcementId: string): Promise<void> {
    await apiClient.delete(`/buildings/${workspaceId}/announcements/${announcementId}`);
  },

  async archiveAnnouncement(workspaceId: string, announcementId: string): Promise<void> {
    await apiClient.patch(`/buildings/${workspaceId}/announcements/${announcementId}/archive`, {});
  },

  async restoreAnnouncement(workspaceId: string, announcementId: string): Promise<void> {
    await apiClient.patch(`/buildings/${workspaceId}/announcements/${announcementId}/restore`, {});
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
        date: m.meetingDate ? (() => {
          const meetingDate = new Date(m.meetingDate);
          return Number.isNaN(meetingDate.getTime()) ? '' : `${meetingDate.getFullYear()}-${String(meetingDate.getMonth() + 1).padStart(2, '0')}-${String(meetingDate.getDate()).padStart(2, '0')}`;
        })() : '',
        meetingDateTime: m.meetingDate ?? null,
        time: m.meetingDate ? new Date(m.meetingDate).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : null,
        description: m.description ?? null,
        location: m.location ?? null,
        type: m.type ?? null,
        status: status as any,
        quorumAchieved: m.quorumAchieved ?? null,
        quorumPercentage: m.quorumPercentage ?? null,
        agendaItems: (m.votes || []).map((v: any) => {
          const isFinalized = ['CLOSED', 'FINALIZED'].includes((v.status ?? '').toUpperCase());
          return {
            id: v.id,
            topic: v.title,
            requiresVote: true,
            voteStatus: v.status,
            startDate: v.startDate,
            endDate: v.endDate,
            userVote: v.userVote === 'FOR' || v.userVote === 'AGAINST' || v.userVote === 'ABSTAIN' ? v.userVote : null,
            votesFor: isFinalized ? (v.responses || []).filter((r: any) => r.choice === 'FOR').length : 0,
            votesAgainst: isFinalized ? (v.responses || []).filter((r: any) => r.choice === 'AGAINST').length : 0,
            votesAbstain: isFinalized ? (v.responses || []).filter((r: any) => r.choice === 'ABSTAIN').length : 0,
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

  async updateVote(
    workspaceId: string,
    voteId: string,
    dto: { status?: 'SCHEDULED' | 'OPEN' | 'CLOSED'; title?: string; description?: string; startDate?: string; endDate?: string }
  ): Promise<any> {
    const res = await apiClient.patch<{ vote: any }>(`/buildings/${workspaceId}/votes/${voteId}`, dto);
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

  async getVoteParticipation(workspaceId: string, voteId: string): Promise<import('../types').VoteParticipation> {
    return apiClient.get(`/buildings/${workspaceId}/votes/${voteId}/participation`);
  },

  async getFinancialReport(workspaceId: string, filters?: { startDate?: string; endDate?: string }): Promise<any> {
    const query = new URLSearchParams();
    if (filters?.startDate) query.set('startDate', filters.startDate);
    if (filters?.endDate) query.set('endDate', filters.endDate);
    const suffix = query.size ? `?${query.toString()}` : '';
    const res = await apiClient.get<{ report: any }>(`/buildings/${workspaceId}/reports/financial${suffix}`);
    return res.report;
  },
};
