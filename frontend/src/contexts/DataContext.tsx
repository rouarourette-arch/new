
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useLayoutEffect,
} from 'react';

import { useAuth } from './AuthContext';

import {
  User,
  Workspace,
  WorkspaceMember,
  Expense,
  InternalSettlement,
  ChoreTask,
  ShoppingItem,
  BillReminder,
  LivingRule,
  LivingMaintenanceRequest,
  RoommateOnboardingItem,
  SharedFacility,
  Building,
  Unit,
  CommonContribution,
  BuildingMaintenanceTicket,
  ServiceProvider,
  BuildingDocument,
  Announcement,
  AssemblyMeeting,
  MasterCalendarEvent,
  ProposedAction,
  CopilotMessage,
  PlatformTenant,
  PlatformUser,
  AuditLogEntry,
  SystemNotification,
  UserRole,
  WorkspaceType,
  BuildingExpense,
  BuildingPayment,
  Intervention,
  GuestEntry,
  FacilityReservation,
} from '../types';

import { storage } from '../services/storage';
import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import type { CreateWorkspaceDTO } from '../services/workspaceService';
import { livingService } from '../services/livingService';
import { buildingsService } from '../services/buildingsService';
import { adminService } from '../services/adminService';
import { intelligenceService } from '../services/intelligenceService';
import { RequestSequence } from '../services/requestSequence';
import { loadScopedResource, resolveWorkspaceSelection } from '../services/workspaceDataLoading';
import { createAndActivateWorkspace } from '../services/workspaceCreationFlow';
import { canViewInterventions } from '../services/workspaceNavigation';
import type { WorkspaceResourceState } from '../services/workspaceDataLoading';
export type { WorkspaceResourceState } from '../services/workspaceDataLoading';

// ======================================================
// CONTEXT TYPES
// ======================================================

interface DataContextType {
  currentUser: User | null;
  activeWorkspaceId: string | null;
  updateCurrentUser: (updates: Partial<User>) => Promise<void>;

  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (ws: CreateWorkspaceDTO) => Promise<Workspace>;
  updateWorkspace: (id: string, updates: Partial<Workspace>) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  transferOwnership: (workspaceId: string, newOwnerId: string) => Promise<void>;
  refreshWorkspaces: () => Promise<Workspace[]>;
  isWorkspaceListLoading: boolean;
  isWorkspaceDataLoading: boolean;
  workspaceDataErrors: string[];
  workspaceResourceStates: Record<string, WorkspaceResourceState>;

  members: WorkspaceMember[];
  inviteMember: (invitation: { email: string; role?: string }) => Promise<{ token: string; email: string }>;
  updateMemberRole: (memberId: string, roleId: string) => Promise<void>;
  updateMemberStatus: (memberId: string, status: 'ACTIVE' | 'SUSPENDED') => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  refreshWorkspaceMembers: () => Promise<WorkspaceMember[]>;

  // Living
  expenses: Expense[];
  addExpense: (expense: Omit<Expense, 'id'>) => Promise<void>;
  updateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;

  settlements: InternalSettlement[];
  recordSettlement: (
    settlement: Omit<InternalSettlement, 'id' | 'date'>
  ) => Promise<void>;
  confirmSettlement: (id: string) => Promise<void>;

  tasks: ChoreTask[];
  addTask: (task: Omit<ChoreTask, 'id'>) => Promise<void>;
  updateTask: (id: string, updates: Partial<ChoreTask>) => Promise<void>;
  updateTaskStatus: (
    id: string,
    status: ChoreTask['status']
  ) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  shoppingList: ShoppingItem[];
  addShoppingItem: (
    item: Omit<
      ShoppingItem,
      'id' | 'addedById' | 'addedByName' | 'purchased'
    >
  ) => Promise<void>;
  toggleShoppingItem: (id: string) => Promise<void>;
  deleteShoppingItem: (id: string) => Promise<void>;

  bills: BillReminder[];
  addBill: (bill: Omit<BillReminder, 'id'>) => Promise<void>;
  updateBill: (id: string, updates: Partial<BillReminder>) => Promise<void>;
  markBillPaid: (id: string) => Promise<void>;
  deleteBill: (id: string) => Promise<void>;

  livingRules: LivingRule[];
  addLivingRule: (
    rule: Omit<LivingRule, 'id' | 'updatedDate' | 'agreedByCount'>
  ) => Promise<void>;
  agreeToRule: (ruleId: string) => Promise<void>;
  deleteLivingRule?: (ruleId: string) => Promise<void>;

  livingMaintenance: LivingMaintenanceRequest[];
  submitLivingMaintenance: (
    req: Omit<
      LivingMaintenanceRequest,
      'id' | 'dateSubmitted' | 'status'
    >
  ) => Promise<void>;
  updateLivingMaintenanceStatus?: (
    id: string,
    status: string
  ) => Promise<void>;
  deleteLivingMaintenance?: (id: string) => Promise<void>;

  onboardingItems: RoommateOnboardingItem[];
  addOnboardingItem: (
    item: Omit<RoommateOnboardingItem, 'id' | 'checklistStatus'>
  ) => Promise<void>;
  toggleOnboardingStatus: (id: string) => Promise<void>;
  deleteOnboardingItem?: (id: string) => Promise<void>;

  guests: GuestEntry[];
  addGuest?: (guest: Omit<GuestEntry, 'id'>) => Promise<void>;
  updateGuest?: (id: string, updates: Partial<GuestEntry>) => Promise<void>;
  deleteGuest?: (id: string) => Promise<void>;

  facilities: SharedFacility[];
  reservations: FacilityReservation[];
  addFacility?: (fac: any) => Promise<void>;
  updateFacility?: (
    id: string,
    updates: Partial<SharedFacility>
  ) => Promise<void>;
  deleteFacility?: (id: string) => Promise<void>;
  recordInspection?: (
    facilityId: string,
    data: { status: string; notes?: string }
  ) => Promise<void>;
  reportFacilityIssue?: (
    facilityId: string,
    data: { title: string; description: string }
  ) => Promise<void>;
  createReservation?: (
    facilityId: string,
    data: {
      title: string;
      startTime: string;
      endTime: string;
      notes?: string;
    }
  ) => Promise<void>;
  cancelReservation?: (
    facilityId: string,
    reservationId: string
  ) => Promise<void>;
  addCalendarEvent?: (data: {
    title: string;
    startDate: string;
    endDate: string;
    description?: string;
    location?: string;
  }) => Promise<void>;
  deleteCalendarEvent?: (id: string) => Promise<void>;

  // Buildings
  buildings: Building[];
  units: Unit[];
  addUnit: (unit: Omit<Unit, 'id'>) => Promise<void>;
  updateUnit: (unitId: string, updates: Partial<Unit>) => Promise<void>;
  deleteUnit: (unitId: string) => Promise<void>;
  assignOwnership: (
    unitId: string,
    data: {
      ownerId: string;
      ownershipShare: number;
      startDate?: string;
    }
  ) => Promise<void>;
  assignResidency: (
    unitId: string,
    data: {
      residentId: string;
      startDate?: string;
      isPrimary?: boolean;
    }
  ) => Promise<void>;

  buildingExpenses: BuildingExpense[];
  addBuildingExpense: (
    expense: Omit<BuildingExpense, 'id' | 'createdAt'> & {
      allocationMethod?: 'AREA_PRORATA' | 'EQUAL';
      dueDate?: string;
    }
  ) => Promise<void>;
  updateBuildingExpense: (
    id: string,
    updates: Partial<BuildingExpense>
  ) => Promise<void>;
  deleteBuildingExpense: (id: string) => Promise<void>;

  contributions: CommonContribution[];
  recordContributionPaid: (id: string) => Promise<void>;

  payments: BuildingPayment[];
  recordPayment: (
    contributionId: string,
    paymentData: {
      amount: number;
      paymentMethod: string;
      paidDate?: string;
      referenceNumber?: string;
      notes?: string;
    }
  ) => Promise<void>;

  tickets: BuildingMaintenanceTicket[];
  addTicket: (
    tkt: Omit<
      BuildingMaintenanceTicket,
      'id' | 'ticketNumber' | 'createdAt'
    > & { category: string; apartmentId?: string }
  ) => Promise<void>;
  updateTicketStatus: (
    id: string,
    status: BuildingMaintenanceTicket['status']
  ) => Promise<void>;
  reviewMaintenanceRequest: (
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ) => Promise<void>;

  providers: ServiceProvider[];
  createServiceProvider: (provider: {
    name: string;
    contactPerson: string;
    phone: string;
    email: string;
    category?: string;
    hourlyRate?: number;
  }) => Promise<void>;
  updateServiceProvider: (
    id: string,
    updates: Partial<{
      name: string;
      contactPerson: string;
      phone: string;
      email: string;
      category?: string;
      hourlyRate?: number;
    }>
  ) => Promise<void>;
  deleteServiceProvider: (id: string) => Promise<void>;

  interventions: Intervention[];
  createIntervention: (data: {
    maintenanceRequestId: string;
    serviceProviderId: string;
    instructions: string;
    plannedDate?: string;
  }) => Promise<void>;
  updateIntervention: (
    id: string,
    updates: Partial<Intervention>
  ) => Promise<void>;

  documents: BuildingDocument[];
  uploadDocument: (
    doc: Omit<BuildingDocument, 'id' | 'uploadDate'> & {
      _file?: File;
    }
  ) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;

  announcements: Announcement[];
  addAnnouncement: (
    anc: Omit<Announcement, 'id' | 'date' | 'acknowledgedCount'>
  ) => Promise<void>;
  updateAnnouncement: (
    id: string,
    updates: Partial<Announcement>
  ) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  acknowledgeAnnouncement: (id: string) => Promise<void>;

  meetings: AssemblyMeeting[];
  castVote: (
    meetingId: string,
    agendaItemId: string,
    vote: 'FOR' | 'AGAINST' | 'ABSTAIN'
  ) => Promise<void>;

  calendarEvents: MasterCalendarEvent[];
  updateCalendarEvent?: (
    id: string,
    updates: any
  ) => Promise<void>;
  refreshBuildingData: () => Promise<void>;

  // Intelligence
  proposedActions: ProposedAction[];
  approveAction: (actionId: string) => Promise<void>;
  executeAction: (actionId: string) => Promise<void>;
  rejectAction: (actionId: string, reason?: string) => Promise<void>;
  failAction: (actionId: string, reason?: string) => Promise<void>;

  copilotMessages: CopilotMessage[];
  sendCopilotMessage: (text: string) => Promise<void>;

  // Admin & System
  tenants: PlatformTenant[];
  adminWorkspaces: Array<{ id: string; name: string; type: 'BUILDING' | 'HOUSEHOLD' | 'LIVING'; status?: string; membersCount?: number; createdAt?: string }>;
  addTenant: (
    tenant: Omit<PlatformTenant, 'id' | 'createdDate'>
  ) => Promise<void>;
  platformUsers: PlatformUser[];
  addPlatformUser: (
    user: Omit<PlatformUser, 'id'>
  ) => Promise<{ success: boolean; error?: string }>;

  auditLogs: AuditLogEntry[];
  notifications: SystemNotification[];
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  addAuditLog: (
    action: string,
    category: AuditLogEntry['category'],
    details: string
  ) => void;

}


// ======================================================
// CONTEXT
// ======================================================

const DataContext = createContext<DataContextType | undefined>(undefined);

// ======================================================
// PROVIDER
// ======================================================

export function DataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, isInitializing, currentUser: authUser } = useAuth();

  // --------------------------------------------------
  // AUTHENTICATION & WORKSPACES
  // --------------------------------------------------

  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const activeWorkspaceIdRef = useRef('');
  const activeWorkspaceTypeRef = useRef<WorkspaceType | null>(null);
  const workspacesRef = useRef<Workspace[]>([]);
  const workspaceRefreshRequest = useRef(new RequestSequence());
  const workspaceSwitchRequest = useRef(new RequestSequence());
  const workspaceOperationRequest = useRef(new RequestSequence());
  const workspaceResourceRequest = useRef(new RequestSequence());
  const workspaceSwitchPending = useRef(false);
  const notificationRequest = useRef(new RequestSequence());
  const adminDataRequest = useRef(new RequestSequence());
  const sessionGeneration = useRef(new RequestSequence());
  const sessionIdentity = useRef<{ authenticated: boolean; userId: string | null }>({ authenticated: false, userId: null });
  const lastAuthUserId = useRef<string | null>(null);

  const activeWorkspace =
    workspaces.find((workspace) => workspace.id === activeWorkspaceId) ??
    null;
  const hasInterventionReadAccess = canViewInterventions(activeWorkspace, currentUser?.isPlatformAdmin === true);

  // --------------------------------------------------
  // LIVING STATES
  // --------------------------------------------------

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<InternalSettlement[]>([]);
  const [tasks, setTasks] = useState<ChoreTask[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);
  const [bills, setBills] = useState<BillReminder[]>([]);
  const [livingRules, setLivingRules] = useState<LivingRule[]>([]);
  const [livingMaintenance, setLivingMaintenance] =
    useState<LivingMaintenanceRequest[]>([]);
  const [onboardingItems, setOnboardingItems] =
    useState<RoommateOnboardingItem[]>([]);

  const [guests, setGuests] = useState<GuestEntry[]>([]);
  const [facilities, setFacilities] = useState<SharedFacility[]>([]);
  const [reservations, setReservations] = useState<FacilityReservation[]>([]);

  // --------------------------------------------------
  // BUILDING STATES
  // --------------------------------------------------

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [contributions, setContributions] =
    useState<CommonContribution[]>([]);
  const [tickets, setTickets] = useState<BuildingMaintenanceTicket[]>([]);
  const [providers, setProviders] = useState<ServiceProvider[]>([]);
  const [buildingExpenses, setBuildingExpenses] =
    useState<BuildingExpense[]>([]);
  const [payments, setPayments] = useState<BuildingPayment[]>([]);
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [documents, setDocuments] = useState<BuildingDocument[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [meetings, setMeetings] = useState<AssemblyMeeting[]>([]);
  const [calendarEvents, setCalendarEvents] =
    useState<MasterCalendarEvent[]>([]);

  // --------------------------------------------------
  // INTELLIGENCE STATES
  // --------------------------------------------------

  const [proposedActions, setProposedActions] =
    useState<ProposedAction[]>([]);
  const [copilotMessages, setCopilotMessages] =
    useState<CopilotMessage[]>([]);

  // --------------------------------------------------
  // ADMIN & SYSTEM STATES
  // --------------------------------------------------

  const [tenants, setTenants] = useState<PlatformTenant[]>([]);
  const [adminWorkspaces, setAdminWorkspaces] = useState<Array<{ id: string; name: string; type: 'BUILDING' | 'HOUSEHOLD' | 'LIVING'; status?: string; membersCount?: number; createdAt?: string }>>([]);
  const [platformUsers, setPlatformUsers] = useState<PlatformUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [notifications, setNotifications] =
    useState<SystemNotification[]>([]);
  const [isWorkspaceDataLoading, setIsWorkspaceDataLoading] = useState(false);
  const [isWorkspaceListLoading, setIsWorkspaceListLoading] = useState(false);
  const [workspaceDataErrors, setWorkspaceDataErrors] = useState<string[]>([]);
  const [workspaceResourceStates, setWorkspaceResourceStates] = useState<Record<string, WorkspaceResourceState>>({});

  const commitWorkspaceList = useCallback((next: Workspace[]) => {
    workspacesRef.current = next;
    setWorkspaces(next);
  }, []);

  const commitActiveWorkspaceId = useCallback((id: string) => {
    activeWorkspaceIdRef.current = id;
    activeWorkspaceTypeRef.current = workspacesRef.current.find((workspace) => workspace.id === id)?.type ?? null;
    setActiveWorkspaceId(id);
    apiClient.setActiveWorkspaceId(id || null);
  }, []);

  useLayoutEffect(() => {
    const nextIdentity = {
      authenticated: isAuthenticated,
      userId: isAuthenticated ? authUser?.id ?? null : null,
    };
    const previous = sessionIdentity.current;
    if (previous.authenticated !== nextIdentity.authenticated || previous.userId !== nextIdentity.userId) {
      sessionGeneration.current.next();
      workspaceOperationRequest.current.invalidate();
      workspaceRefreshRequest.current.invalidate();
      workspaceSwitchRequest.current.invalidate();
      workspaceResourceRequest.current.invalidate();
      workspaceSwitchPending.current = false;
      setIsWorkspaceListLoading(false);
      notificationRequest.current.invalidate();
      adminDataRequest.current.invalidate();
      if (!nextIdentity.authenticated || (previous.userId && nextIdentity.userId !== previous.userId)) {
        activeWorkspaceIdRef.current = '';
        activeWorkspaceTypeRef.current = null;
        workspacesRef.current = [];
        apiClient.setActiveWorkspaceId(null);
      }
    }
    sessionIdentity.current = nextIdentity;
  }, [isAuthenticated, authUser?.id]);

  // --------------------------------------------------
  // AUDIT LOG
  // Backend is responsible for creating audit records.
  // --------------------------------------------------

  const addAuditLog = useCallback(
    (
      _action: string,
      _category: AuditLogEntry['category'],
      _details: string
    ) => {
      // Intentionally do not create local audit records.
    },
    []
  );

  // --------------------------------------------------
  // CLEAR WORKSPACE DATA
  // --------------------------------------------------

  const clearWorkspaceData = useCallback(() => {
    setWorkspaceDataErrors([]);
    setWorkspaceResourceStates({});
    setIsWorkspaceDataLoading(false);
    setMembers([]);

    setExpenses([]);
    setSettlements([]);
    setTasks([]);
    setShoppingList([]);
    setBills([]);
    setLivingRules([]);
    setLivingMaintenance([]);
    setOnboardingItems([]);
    setGuests([]);
    setFacilities([]);
    setReservations([]);

    setBuildings([]);
    setUnits([]);
    setContributions([]);
    setTickets([]);
    setProviders([]);
    setBuildingExpenses([]);
    setPayments([]);
    setInterventions([]);
    setDocuments([]);
    setAnnouncements([]);
    setMeetings([]);
    setCalendarEvents([]);

    setProposedActions([]);
    setCopilotMessages([]);
  }, []);

  const clearedSessionGeneration = useRef(sessionGeneration.current.current);
  useLayoutEffect(() => {
    const generation = sessionGeneration.current.current;
    if (generation === clearedSessionGeneration.current) return;
    clearedSessionGeneration.current = generation;
    setCurrentUser(null);
    commitWorkspaceList([]);
    commitActiveWorkspaceId('');
    setNotifications([]);
    setTenants([]);
    setAdminWorkspaces([]);
    setPlatformUsers([]);
    setAuditLogs([]);
    clearWorkspaceData();
    if (!isAuthenticated && !isInitializing) storage.set('active_workspace_id', '');
  }, [isAuthenticated, isInitializing, authUser?.id, clearWorkspaceData, commitWorkspaceList, commitActiveWorkspaceId]);

  // --------------------------------------------------
  // REFRESH WORKSPACES
  // --------------------------------------------------

  const refreshWorkspaces = useCallback(async (): Promise<Workspace[]> => {
    const requestId = workspaceRefreshRequest.current.next();
    const operationId = workspaceOperationRequest.current.next();
    workspaceSwitchRequest.current.invalidate();
    workspaceResourceRequest.current.invalidate();
    workspaceSwitchPending.current = false;
    setIsWorkspaceDataLoading(false);
    setIsWorkspaceListLoading(false);
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    const isLatest = () =>
      workspaceRefreshRequest.current.isCurrent(requestId) &&
      workspaceOperationRequest.current.isCurrent(operationId) &&
      sessionGeneration.current.isCurrent(generation) &&
      isAuthenticated &&
      Boolean(userId) &&
      sessionIdentity.current.authenticated &&
      sessionIdentity.current.userId === userId;

    if (!isAuthenticated) {
      commitWorkspaceList([]);
      commitActiveWorkspaceId('');
      if (!isInitializing) storage.set('active_workspace_id', '');
      return [];
    }

    setIsWorkspaceListLoading(true);
    try {
    setWorkspaceDataErrors((previous) => previous.filter((message) => message !== 'Workspace memberships or active access could not be loaded.'));
    const workspaceList = await workspaceService.getWorkspaces();

    if (!isLatest()) return workspacesRef.current;

    const savedWorkspaceId = storage.get<string>(
      'active_workspace_id',
      ''
    );
    const selection = resolveWorkspaceSelection(workspaceList, savedWorkspaceId, activeWorkspaceIdRef.current);
    const selectedWorkspace = selection.workspaceId
      ? workspaceList.find((workspace) => workspace.id === selection.workspaceId) ?? null
      : null;

    if (selection.invalidPreferredId) {
      commitWorkspaceList(workspaceList);
      commitActiveWorkspaceId('');
      storage.set('active_workspace_id', '');
      clearWorkspaceData();
      return workspaceList;
    }

    const nextWorkspaceId = selectedWorkspace?.id ?? '';

    // Load the verified membership context (role/permissions) before making a
    // workspace active. The cached selection is only a preference hint.
    const selectedContext = selectedWorkspace
      ? await workspaceService.selectWorkspace(selectedWorkspace.id)
      : null;
    if (!isLatest()) return workspacesRef.current;

    if (selectedContext && selectedContext.id !== selectedWorkspace?.id) {
      commitWorkspaceList(workspaceList);
      commitActiveWorkspaceId('');
      storage.set('active_workspace_id', '');
      clearWorkspaceData();
      throw new Error('Workspace selection returned a different workspace than requested.');
    }

    const authoritativeWorkspaces = selectedContext
      ? workspaceList.map((workspace) => workspace.id === selectedContext.id
          ? { ...workspace, ...selectedContext }
          : workspace)
      : workspaceList;

    commitWorkspaceList(authoritativeWorkspaces);
    commitActiveWorkspaceId(nextWorkspaceId);
    storage.set('active_workspace_id', nextWorkspaceId);

    return authoritativeWorkspaces;
    } finally {
      if (isLatest()) setIsWorkspaceListLoading(false);
    }
  }, [isAuthenticated, authUser?.id, commitWorkspaceList, commitActiveWorkspaceId, clearWorkspaceData]);

  // --------------------------------------------------
  // INITIALIZE AUTHENTICATED USER
  // --------------------------------------------------

  useEffect(() => {
    if (!isAuthenticated) {
      lastAuthUserId.current = null;
      setCurrentUser(null);
      commitWorkspaceList([]);
      commitActiveWorkspaceId('');
      setNotifications([]);
      setTenants([]);
      setAdminWorkspaces([]);
      setPlatformUsers([]);
      setAuditLogs([]);
      clearWorkspaceData();

      if (!isInitializing) storage.set('active_workspace_id', '');

      return;
    }

    if (authUser) {
      if (lastAuthUserId.current !== authUser.id) {
        lastAuthUserId.current = authUser.id;
        commitWorkspaceList([]);
        commitActiveWorkspaceId('');
        clearWorkspaceData();
        setNotifications([]);
        setTenants([]);
        setAdminWorkspaces([]);
        setPlatformUsers([]);
        setAuditLogs([]);
      }
      // Global identity comes from /auth/me; role reflects the selected
      // backend membership only and never drives platform-admin access.
      setCurrentUser({
        ...(authUser as User),
        role: activeWorkspace?.role,
        isPlatformAdmin: authUser.isPlatformAdmin === true,
      });
    }
  }, [isAuthenticated, isInitializing, authUser, activeWorkspace?.role, clearWorkspaceData, commitWorkspaceList, commitActiveWorkspaceId]);

  // Account-scoped in-app notifications load independently of workspace access.
  useEffect(() => {
    let cancelled = false;
    const requestId = notificationRequest.current.next();
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    const isCurrent = () => !cancelled && notificationRequest.current.isCurrent(requestId) && sessionGeneration.current.isCurrent(generation) && sessionIdentity.current.authenticated && sessionIdentity.current.userId === userId;
    if (!isAuthenticated) {
      setNotifications([]);
      return () => { cancelled = true; };
    }
    const loadNotifications = async () => {
      try {
        const response = await apiClient.get<{ items: Array<Record<string, unknown>>; total: number }>('/notifications');
        if (!response || !Array.isArray(response.items) || typeof response.total !== 'number') {
          throw new Error('The notifications response is invalid.');
        }
        const mapped = response.items.map((item) => {
          const category = typeof item.type === 'string' ? item.type.toUpperCase() : '';
          const timestamp = typeof item.createdAt === 'string' ? new Date(item.createdAt) : null;
          if (
            typeof item.id !== 'string' || typeof item.title !== 'string' ||
            typeof item.message !== 'string' || typeof item.isRead !== 'boolean' ||
            !timestamp || Number.isNaN(timestamp.getTime()) || !category
          ) {
            throw new Error('The notifications response contains an invalid notification record.');
          }
          return {
            id: item.id,
            title: item.title,
            message: item.message,
            category,
            timestamp: timestamp.toISOString(),
            read: item.isRead,
            ...(typeof item.linkUrl === 'string' ? { linkUrl: item.linkUrl } : {}),
          } satisfies SystemNotification;
        });
        if (isCurrent()) setNotifications(mapped);
      } catch (error) {
        if (isCurrent()) {
          setNotifications([]);
          setWorkspaceDataErrors((previous) => [...previous, 'Notifications could not be loaded.']);
        }
        console.error('[DataContext] Failed to load notifications:', error);
      }
    };
    void loadNotifications();
    return () => {
      cancelled = true;
      if (notificationRequest.current.isCurrent(requestId)) notificationRequest.current.invalidate();
    };
  }, [isAuthenticated, authUser?.id]);

  // Platform-admin data is account scoped and must work without a selected workspace.
  useEffect(() => {
    let cancelled = false;
    const requestId = adminDataRequest.current.next();
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    const isCurrent = () => !cancelled && adminDataRequest.current.isCurrent(requestId) && sessionGeneration.current.isCurrent(generation) && sessionIdentity.current.authenticated && sessionIdentity.current.userId === userId;
    if (!isAuthenticated || authUser?.isPlatformAdmin !== true) {
      setTenants([]);
      setAdminWorkspaces([]);
      setPlatformUsers([]);
      setAuditLogs([]);
      return () => { cancelled = true; };
    }
    const loadAdminData = async () => {
      const results = await Promise.allSettled([
        adminService.getTenants(),
        adminService.getUsers(),
        adminService.getAuditLogs(),
        adminService.getWorkspaces(),
      ]);
      const labels = ['Platform workspace data', 'Platform user data', 'Platform audit records', 'Platform workspaces'];
      results.forEach((result, index) => {
        if (!isCurrent()) return;
        if (result.status === 'rejected') {
          setWorkspaceDataErrors((previous) => [...previous, `${labels[index]} could not be loaded.`]);
          console.error(`[DataContext] ${labels[index]} could not be loaded:`, result.reason);
        } else if (index === 0) setTenants(result.value as PlatformTenant[]);
        else if (index === 1) setPlatformUsers(result.value as PlatformUser[]);
        else if (index === 2) setAuditLogs(result.value as AuditLogEntry[]);
        else setAdminWorkspaces(result.value as Awaited<ReturnType<typeof adminService.getWorkspaces>>);
      });
    };
    void loadAdminData();
    return () => {
      cancelled = true;
      if (adminDataRequest.current.isCurrent(requestId)) adminDataRequest.current.invalidate();
    };
  }, [isAuthenticated, authUser?.isPlatformAdmin, authUser?.id]);

  // --------------------------------------------------
  // LOAD WORKSPACES AFTER AUTHENTICATION
  // --------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!isAuthenticated) return;

      try {
        const workspaceList = await refreshWorkspaces();

        if (cancelled) return;

      } catch (error) {
        if (!cancelled) {
          setWorkspaceDataErrors((previous) => [...previous, 'Workspace memberships or active access could not be loaded.']);
          console.error(
            '[DataContext] Failed to load workspaces:',
            error
          );
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, refreshWorkspaces]);

  // --------------------------------------------------
  // LOAD WORKSPACE-SCOPED RESOURCES
  // --------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated || !activeWorkspaceId || !activeWorkspace) {
      clearWorkspaceData();
      if (isAuthenticated && workspaceSwitchPending.current) setIsWorkspaceDataLoading(true);
      return () => { cancelled = true; };
    }

    const workspaceId = activeWorkspaceId;
    const workspaceType = activeWorkspace.type;
    const requestId = workspaceResourceRequest.current.next();
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    const isCurrentScope = () =>
      !cancelled &&
      workspaceResourceRequest.current.isCurrent(requestId) &&
      sessionGeneration.current.isCurrent(generation) &&
      sessionIdentity.current.authenticated &&
      sessionIdentity.current.userId === userId &&
      activeWorkspaceIdRef.current === workspaceId &&
      activeWorkspaceTypeRef.current === workspaceType;

    setWorkspaceDataErrors([]);
    clearWorkspaceData();
    setIsWorkspaceDataLoading(true);

    const loadResource = async <T,>(
      resourceName: string,
      loader: () => Promise<T[]>,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
    ) => {
      await loadScopedResource({
        name: resourceName,
        workspaceId,
        workspaceType,
        load: loader,
        isCurrent: isCurrentScope,
        onData: setter,
        onState: (state) => setWorkspaceResourceStates((previous) => ({ ...previous, [resourceName]: state })),
        onError: (error) => {
          const message = `${resourceName} could not be loaded.`;
          setWorkspaceDataErrors((previous) => previous.includes(message) ? previous : [...previous, message]);
          console.error(`[DataContext] Failed to load ${resourceName}:`, error);
        },
      });
    };

    const resources: Promise<void>[] = [
      loadResource('members', () => workspaceService.getMembers(workspaceId), setMembers),
    ];

    if (workspaceType === 'LIVING') {
      resources.push(
        loadResource('expenses', () => livingService.getExpenses(workspaceId), setExpenses),
        loadResource('tasks', () => livingService.getTasks(workspaceId), setTasks),
        loadResource('shoppingItems', () => livingService.getShoppingItems(workspaceId), setShoppingList),
        loadResource('bills', () => livingService.getBills(workspaceId), setBills),
        loadResource('settlements', () => livingService.getSettlements(workspaceId), setSettlements),
        loadResource('rules', () => livingService.getRules(workspaceId), setLivingRules),
        loadResource('onboardingItems', () => livingService.getOnboardingItems(workspaceId), setOnboardingItems),
        loadResource('guests', () => livingService.getGuests(workspaceId), setGuests),
        loadResource('facilities', () => livingService.getFacilities(workspaceId), setFacilities),
        loadResource('reservations', () => livingService.getReservations(workspaceId), setReservations),
        loadResource('maintenanceRequests', () => livingService.getMaintenanceRequests(workspaceId), setLivingMaintenance),
        loadResource<MasterCalendarEvent>('calendarEvents', async () => (await livingService.getCalendarEvents(workspaceId)).map((event: any) => ({
          id: event.id,
          title: event.title,
          date: event.startDate ? event.startDate.slice(0, 10) : '',
          time: event.startDate ? event.startDate.slice(11, 16) : '',
          type: 'COMMUNITY' as const,
          location: event.location || '',
          organizer: event.creator?.fullName || '',
          description: event.description || '',
        })), setCalendarEvents),
      );
    } else {
      resources.push(
        loadResource('units', () => buildingsService.getUnits(workspaceId), setUnits),
        loadResource('contributions', () => buildingsService.getContributions(workspaceId), setContributions),
        loadResource('maintenanceTickets', () => buildingsService.getTickets(workspaceId), setTickets),
        loadResource('serviceProviders', () => buildingsService.getProviders(workspaceId), setProviders),
        loadResource('documents', () => buildingsService.getDocuments(workspaceId), setDocuments),
        loadResource('announcements', () => buildingsService.getAnnouncements(workspaceId), setAnnouncements),
        loadResource('meetings', () => buildingsService.getMeetings(workspaceId), setMeetings),
        loadResource('buildingExpenses', () => buildingsService.getExpenses(workspaceId), setBuildingExpenses),
        loadResource('payments', () => buildingsService.getPayments(workspaceId), setPayments),
      );
      if (hasInterventionReadAccess) {
        resources.push(loadResource('interventions', () => buildingsService.getInterventions(workspaceId), setInterventions));
      } else {
        setInterventions([]);
      }
    }

    void Promise.all(resources).finally(() => {
      if (isCurrentScope()) setIsWorkspaceDataLoading(false);
    });

    return () => {
      cancelled = true;
      if (workspaceResourceRequest.current.isCurrent(requestId)) workspaceResourceRequest.current.invalidate();
    };
  }, [isAuthenticated, activeWorkspaceId, activeWorkspace?.type, authUser?.id, hasInterventionReadAccess, clearWorkspaceData, workspaceService, livingService, buildingsService]);

  // ==================================================
  // MUTATION ACTIONS
  // ==================================================

  // --------------------------------------------------
  // CURRENT USER
  // --------------------------------------------------

  const updateCurrentUser = async (updates: Partial<User>) => {
    if (!currentUser) {
      throw new Error('No authenticated user.');
    }

    const payload: Record<string, unknown> = {};

    if (updates.name !== undefined) {
      payload.fullName = updates.name;
    }

    if (updates.email !== undefined) {
      payload.email = updates.email;
    }

    if (updates.phone !== undefined) {
      payload.phone = updates.phone;
    }

    if (updates.avatarUrl !== undefined) {
      payload.avatar = updates.avatarUrl;
    }

    const response = await apiClient.patch<{
      profile?: any;
      user?: any;
    }>('/users/me', payload);

    const profile = response?.profile || response?.user;

    if (profile) {
      setCurrentUser((previous) => {
        if (!previous) return previous;

        return {
          ...previous,
          id: profile.id || previous.id,
          name: profile.fullName || previous.name,
          email: profile.email || previous.email,
          phone: profile.phone ?? previous.phone,
          avatarUrl: profile.avatar ?? previous.avatarUrl,
        };
      });
    }

    if (updates.notificationPreferences) {
      await apiClient.patch('/users/me/settings', {
        emailNotifications:
          updates.notificationPreferences.email,
        pushNotifications:
          updates.notificationPreferences.push,
      });
    }
  };

  // --------------------------------------------------
  // WORKSPACE SWITCHING
  // --------------------------------------------------

  const switchWorkspace = async (workspaceId: string) => {
    const requestId = workspaceSwitchRequest.current.next();
    const operationId = workspaceOperationRequest.current.next();
    workspaceRefreshRequest.current.invalidate();
    setIsWorkspaceListLoading(false);
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    const targetWorkspace = workspacesRef.current.find(
      (workspace) => workspace.id === workspaceId
    );

    if (!isAuthenticated || !userId) {
      throw new Error('An authenticated user is required to select a workspace.');
    }
    if (!targetWorkspace) {
      throw new Error('Workspace not found.');
    }

    const isLatest = () =>
      workspaceSwitchRequest.current.isCurrent(requestId) &&
      workspaceOperationRequest.current.isCurrent(operationId) &&
      sessionGeneration.current.isCurrent(generation) &&
      sessionIdentity.current.authenticated &&
      sessionIdentity.current.userId === userId;

    workspaceResourceRequest.current.invalidate();
    workspaceSwitchPending.current = true;
    clearWorkspaceData();
    commitActiveWorkspaceId('');
    storage.set('active_workspace_id', '');
    setIsWorkspaceDataLoading(true);
    try {
      const selected = await workspaceService.selectWorkspace(workspaceId);
      if (!isLatest()) throw new Error('Workspace selection was superseded by a newer selection or session.');
      if (selected.id !== workspaceId) {
        throw new Error('Workspace selection returned a different workspace than requested.');
      }
      if (selected.type !== targetWorkspace.type) {
        throw new Error('Workspace selection returned a different workspace type than requested.');
      }

      const nextWorkspaces = workspacesRef.current.map((workspace) =>
        workspace.id === workspaceId ? { ...workspace, ...selected } : workspace
      );
      commitWorkspaceList(nextWorkspaces);
      workspaceSwitchPending.current = false;
      commitActiveWorkspaceId(workspaceId);
      storage.set('active_workspace_id', workspaceId);
    } catch (error) {
      // Reject stale calls so their callers do not navigate to a workspace
      // that did not become the confirmed active selection.
      if (!isLatest()) throw error;
      workspaceSwitchPending.current = false;
      clearWorkspaceData();
      commitActiveWorkspaceId('');
      storage.set('active_workspace_id', '');
      setIsWorkspaceDataLoading(false);
      const message = 'The selected workspace could not be opened.';
      setWorkspaceDataErrors([message]);
      setWorkspaceResourceStates({
        workspaceSelection: { workspaceId, workspaceType: targetWorkspace.type, status: 'error', message },
      });
      throw error;
    }
  };

  // --------------------------------------------------
  // CREATE WORKSPACE
  // --------------------------------------------------

  const createWorkspace = async (wsData: CreateWorkspaceDTO): Promise<Workspace> => {
    const operationId = workspaceOperationRequest.current.next();
    workspaceRefreshRequest.current.invalidate();
    workspaceSwitchRequest.current.invalidate();
    workspaceResourceRequest.current.invalidate();
    workspaceSwitchPending.current = false;
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    if (!isAuthenticated || !userId) throw new Error('An authenticated user is required to create a workspace.');
    clearWorkspaceData();
    commitActiveWorkspaceId('');
    storage.set('active_workspace_id', '');

    const isCurrentSession = () =>
      sessionGeneration.current.isCurrent(generation) &&
      sessionIdentity.current.authenticated &&
      sessionIdentity.current.userId === userId;
    const create = async () => {
      const created = await workspaceService.createWorkspace(wsData);
      if (!workspaceOperationRequest.current.isCurrent(operationId) || !isCurrentSession()) {
        throw new Error('Your session changed while the workspace was being created. Refresh and try again.');
      }
      return created;
    };

    try {
      const verified = await createAndActivateWorkspace(wsData, {
        create,
        refresh: refreshWorkspaces,
        select: switchWorkspace,
      });
      return verified;
    } catch (error) {
      if (isCurrentSession()) {
        workspaceResourceRequest.current.invalidate();
        clearWorkspaceData();
        commitActiveWorkspaceId('');
        storage.set('active_workspace_id', '');
      }
      // refreshWorkspaces can select a saved workspace automatically. If any
      // step in this flow fails, clear that context so the UI cannot claim the
      // newly created workspace is active without verified selection.
      throw error;
    }
  };

  // --------------------------------------------------
  // UPDATE WORKSPACE
  // --------------------------------------------------

  const updateWorkspace = async (
    id: string,
    updates: Partial<Workspace>
  ) => {
    const updated = await workspaceService.updateWorkspace(id, {
      name: updates.name,
      description: updates.description,
      address: updates.address,
      city: updates.city,
      numberOfFloors: updates.numberOfFloors,
    });

    commitWorkspaceList(workspacesRef.current.map((workspace) =>
        workspace.id === id
          ? { ...workspace, ...updated }
          : workspace
      ));
  };

  // --------------------------------------------------
  // ARCHIVE WORKSPACE
  // --------------------------------------------------

  const deleteWorkspace = async (id: string) => {
    // Backend DELETE endpoint archives the workspace.
    await workspaceService.deleteWorkspace(id);

    const remainingWorkspaces = workspacesRef.current.filter(
      (workspace) => workspace.id !== id
    );

    commitWorkspaceList(remainingWorkspaces);

    if (activeWorkspaceId === id) {
      const nextWorkspace = remainingWorkspaces[0] ?? null;

      if (nextWorkspace) {
        await switchWorkspace(nextWorkspace.id);
      } else {
        commitActiveWorkspaceId('');
        storage.set('active_workspace_id', '');
        clearWorkspaceData();
      }
    }
  };

  // --------------------------------------------------
  // TRANSFER OWNERSHIP
  // --------------------------------------------------

  const transferOwnership = async (
    workspaceId: string,
    newOwnerId: string
  ) => {
    await workspaceService.transferOwnership(
      workspaceId,
      newOwnerId
    );

    await refreshWorkspaces();

    const updatedMembers =
      await workspaceService.getMembers(workspaceId);

    setMembers(updatedMembers);
  };

  // --------------------------------------------------
  // MEMBERS
  // --------------------------------------------------

  const loadMembersForWorkspace = async (workspaceId: string): Promise<WorkspaceMember[]> => {
    const generation = sessionGeneration.current.current;
    const userId = authUser?.id ?? null;
    const isCurrent = () =>
      sessionGeneration.current.isCurrent(generation) &&
      sessionIdentity.current.authenticated &&
      sessionIdentity.current.userId === userId &&
      activeWorkspaceIdRef.current === workspaceId;
    const workspace = workspacesRef.current.find((item) => item.id === workspaceId);
    if (!workspace) throw new Error('The selected workspace is no longer available.');
    setWorkspaceResourceStates((previous) => ({
      ...previous,
      members: { workspaceId, workspaceType: workspace.type, status: 'loading' },
    }));
    try {
      const updatedMembers = await workspaceService.getMembers(workspaceId);
      if (!isCurrent()) throw new Error('Workspace changed while member data was refreshing. Retry the current workspace.');
      setMembers(updatedMembers);
      setWorkspaceResourceStates((previous) => ({
        ...previous,
        members: {
          workspaceId,
          workspaceType: workspace.type,
          status: updatedMembers.length === 0 ? 'empty' : 'success',
        },
      }));
      setWorkspaceDataErrors((previous) => previous.filter((message) => message !== 'members could not be loaded.'));
      return updatedMembers;
    } catch (error) {
      if (isCurrent()) {
        const message = 'members could not be loaded.';
        setWorkspaceResourceStates((previous) => ({
          ...previous,
          members: { workspaceId, workspaceType: workspace.type, status: 'error', message },
        }));
        setWorkspaceDataErrors((previous) => previous.includes(message) ? previous : [...previous, message]);
      }
      throw error;
    }
  };

  const refreshWorkspaceMembers = async (): Promise<WorkspaceMember[]> => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (!workspaceId) throw new Error('No active workspace selected.');
    return loadMembersForWorkspace(workspaceId);
  };

  const inviteMember = async (invitation: { email: string; role?: string }): Promise<{ token: string; email: string }> => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }
    const workspaceId = activeWorkspaceId;
    const created = await workspaceService.inviteMember(workspaceId, invitation);
    return { token: created.token, email: created.member.email };
  };

  const updateMemberRole = async (
    memberId: string,
    roleId: string,
  ) => {
    const workspaceId = activeWorkspaceId;
    if (!workspaceId) {
      throw new Error('No active workspace selected.');
    }

    await workspaceService.updateMemberRole(workspaceId, memberId, roleId);
    await refreshWorkspaces();
    await loadMembersForWorkspace(workspaceId);
  };

  const updateMemberStatus = async (
    memberId: string,
    status: 'ACTIVE' | 'SUSPENDED',
  ) => {
    const workspaceId = activeWorkspaceId;
    if (!workspaceId) throw new Error('No active workspace selected.');
    await workspaceService.updateMemberStatus(workspaceId, memberId, status);
    await refreshWorkspaces();
    await loadMembersForWorkspace(workspaceId);
  };

  const removeMember = async (memberId: string) => {
    const workspaceId = activeWorkspaceId;
    if (!workspaceId) {
      throw new Error('No active workspace selected.');
    }
    await workspaceService.removeMember(workspaceId, memberId);
    await refreshWorkspaces();
    await loadMembersForWorkspace(workspaceId);
  };

  // ==================================================
  // LIVING: EXPENSES
  // ==================================================

  const addExpense = async (
    expenseData: Omit<Expense, 'id'>
  ) => {
    if (!activeWorkspaceId || !currentUser) {
      throw new Error('An authenticated workspace is required.');
    }

    const created = await livingService.createExpense(
      activeWorkspaceId,
      {
        title: expenseData.title,
        amount: expenseData.amount,
        category: expenseData.category,
        payerUserId: expenseData.paidById,
        splitMethod: expenseData.splitType || 'EQUAL',
        participants: expenseData.splitWith.map((participant) => ({
          userId: participant.memberId,
          ...(expenseData.splitType === 'PERCENTAGE'
            ? { percentage: expenseData.amount > 0 ? (participant.shareAmount / expenseData.amount) * 100 : 0 }
            : { amount: participant.shareAmount }),
        })),
        date: expenseData.date,
        description: expenseData.notes,
      }
    );

    setExpenses((previous) => [created, ...previous]);
  };

  const deleteExpense = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteExpense(activeWorkspaceId, id);

    setExpenses((previous) =>
      previous.filter((expense) => expense.id !== id)
    );
  };

  const updateExpense = async (
    id: string,
    updates: Partial<Expense>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const payload: Record<string, unknown> = {};

    if (updates.title !== undefined) {
      payload.title = updates.title;
    }

    if (updates.amount !== undefined) {
      payload.amount = updates.amount;
    }

    if (updates.category !== undefined) {
      payload.category = updates.category;
    }

    if (updates.notes !== undefined) {
      payload.description = updates.notes;
    }

    if (updates.paidById !== undefined) {
      payload.payerUserId = updates.paidById;
    }

    if (
      updates.splitType !== undefined &&
      updates.splitWith !== undefined
    ) {
      payload.splitMethod = updates.splitType;
      payload.participants = updates.splitWith.map((participant) => ({
        userId: participant.memberId,
        ...(updates.splitType === 'PERCENTAGE' && updates.amount
          ? { percentage: (participant.shareAmount / updates.amount) * 100 }
          : { amount: participant.shareAmount }),
      }));
    }

    const updated = await livingService.updateExpense(
      activeWorkspaceId,
      id,
      payload
    );

    setExpenses((previous) =>
      previous.map((expense) =>
        expense.id === id
          ? { ...expense, ...updated }
          : expense
      )
    );
  };

  // ==================================================
  // LIVING: SETTLEMENTS
  // ==================================================

  const recordSettlement = async (
    settlementData: Omit<InternalSettlement, 'id' | 'date'>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.recordSettlement(
      activeWorkspaceId,
      settlementData.fromMemberId,
      {
        amount: settlementData.amount,
        method: 'CASH',
        note: settlementData.note,
      }
    );

    const updatedSettlements =
      await livingService.getSettlements(activeWorkspaceId);

    setSettlements(updatedSettlements);
  };

  const confirmSettlement = async (id: string) => {
    // No confirmation endpoint has been verified yet.
    // Do not change local status without backend confirmation.
    throw new Error(
      `Settlement confirmation is not connected to the backend yet. Settlement ID: ${id}`
    );
  };

  // ==================================================
  // LIVING: TASKS
  // ==================================================

  const addTask = async (
    taskData: Omit<ChoreTask, 'id'>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createTask(
      activeWorkspaceId,
      {
        title: taskData.title,
        priority: taskData.priority,
        description: taskData.description,
        dueDate: taskData.dueDate,
        assigneeIds: taskData.assignedToId
          ? [taskData.assignedToId]
          : undefined,
      }
    );

    setTasks((previous) => [...previous, created]);
  };

  const updateTask = async (
    id: string,
    updates: Partial<ChoreTask>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const payload: Record<string, unknown> = {};

    if (updates.title !== undefined) {
      payload.title = updates.title;
    }

    if (updates.priority !== undefined) {
      payload.priority = updates.priority;
    }

    if (updates.description !== undefined) {
      payload.description = updates.description;
    }

    if (updates.dueDate !== undefined) {
      payload.dueDate = updates.dueDate;
    }

    if (updates.assignedToId !== undefined) {
      payload.assignedUserIds = [updates.assignedToId];
    }

    const updated = await livingService.updateTask(
      activeWorkspaceId,
      id,
      payload
    );

    setTasks((previous) =>
      previous.map((task) =>
        task.id === id ? { ...task, ...updated } : task
      )
    );
  };

  const updateTaskStatus = async (
    id: string,
    status: ChoreTask['status']
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.updateTaskStatus(
      activeWorkspaceId,
      id,
      status
    );

    const updatedTasks =
      await livingService.getTasks(activeWorkspaceId);

    setTasks(updatedTasks);
  };

  const deleteTask = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteTask(activeWorkspaceId, id);

    setTasks((previous) =>
      previous.filter((task) => task.id !== id)
    );
  };

  // ==================================================
  // LIVING: SHOPPING
  // ==================================================

  const addShoppingItem = async (
    itemData: Omit<
      ShoppingItem,
      'id' | 'addedById' | 'addedByName' | 'purchased'
    >
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const lists =
      await livingService.getShoppingLists(activeWorkspaceId);

    if (!lists.length) {
      throw new Error(
        'No shopping list exists for this workspace.'
      );
    }

    await livingService.addShoppingItem(
      activeWorkspaceId,
      lists[0].id,
      itemData.name,
      1
    );

    const updatedItems =
      await livingService.getShoppingItems(activeWorkspaceId);

    setShoppingList(updatedItems);
  };

  const toggleShoppingItem = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const target = shoppingList.find((item) => item.id === id);

    if (!target) {
      throw new Error('Shopping item not found.');
    }

    const lists =
      await livingService.getShoppingLists(activeWorkspaceId);

    if (!lists.length) {
      throw new Error('Shopping list not found.');
    }

    await livingService.toggleShoppingItem(
      activeWorkspaceId,
      lists[0].id,
      id,
      !target.purchased
    );

    const updatedItems =
      await livingService.getShoppingItems(activeWorkspaceId);

    setShoppingList(updatedItems);
  };

  const deleteShoppingItem = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const lists =
      await livingService.getShoppingLists(activeWorkspaceId);

    if (!lists.length) {
      throw new Error('Shopping list not found.');
    }

    await livingService.deleteShoppingItem(
      activeWorkspaceId,
      lists[0].id,
      id
    );

    setShoppingList((previous) =>
      previous.filter((item) => item.id !== id)
    );
  };

  // ==================================================
  // LIVING: BILLS
  // ==================================================

  const addBill = async (
    billData: Omit<BillReminder, 'id'>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createBill(
      activeWorkspaceId,
      {
        name: billData.title,
        amount: billData.amount,
        dueDate: billData.dueDate,
        isRecurring: billData.frequency === 'Monthly',
      }
    );

    setBills((previous) => [...previous, created]);
  };

  const updateBill = async (
    id: string,
    updates: Partial<BillReminder>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const payload: Record<string, unknown> = {};

    if (updates.title !== undefined) {
      payload.name = updates.title;
    }

    if (updates.amount !== undefined) {
      payload.amount = updates.amount;
    }

    if (updates.dueDate !== undefined) {
      payload.dueDate = updates.dueDate;
    }

    if (updates.status !== undefined) {
      payload.status = updates.status;
    }

    const updated = await livingService.updateBill(
      activeWorkspaceId,
      id,
      payload
    );

    setBills((previous) =>
      previous.map((bill) =>
        bill.id === id ? { ...bill, ...updated } : bill
      )
    );
  };

  const markBillPaid = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.updateBillStatus(
      activeWorkspaceId,
      id,
      'PAID'
    );

    const updatedBills =
      await livingService.getBills(activeWorkspaceId);

    setBills(updatedBills);
  };

  const deleteBill = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteBill(activeWorkspaceId, id);

    setBills((previous) =>
      previous.filter((bill) => bill.id !== id)
    );
  };

  // ==================================================
  // LIVING: RULES
  // ==================================================

  const addLivingRule = async (
    ruleData: Omit<
      LivingRule,
      'id' | 'updatedDate' | 'agreedByCount'
    >
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createRule(
      activeWorkspaceId,
      {
        title: ruleData.title,
        description: ruleData.description,
        category: ruleData.category,
      }
    );

    setLivingRules((previous) => [created, ...previous]);
  };

  const agreeToRule = async (ruleId: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const updated = await livingService.acknowledgeRule(
      activeWorkspaceId,
      ruleId
    );

    setLivingRules((previous) =>
      previous.map((rule) =>
        rule.id === ruleId ? updated : rule
      )
    );
  };

  const deleteLivingRule = async (ruleId: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteRule(activeWorkspaceId, ruleId);

    setLivingRules((previous) =>
      previous.filter((rule) => rule.id !== ruleId)
    );
  };

  // ==================================================
  // LIVING: MAINTENANCE REQUESTS
  // ==================================================

  const submitLivingMaintenance = async (
    requestData: Omit<
      LivingMaintenanceRequest,
      'id' | 'dateSubmitted' | 'status'
    >
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created =
      await livingService.createMaintenanceRequest(
        activeWorkspaceId,
        {
          title: requestData.title,
          category: requestData.category,
          urgency: requestData.urgency,
          room: requestData.room,
          description: requestData.description,
        }
      );

    setLivingMaintenance((previous) => [created, ...previous]);
  };

  const updateLivingMaintenanceStatus = async (
    id: string,
    status: string
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const updated =
      await livingService.updateMaintenanceRequest(
        activeWorkspaceId,
        id,
        { status }
      );

    setLivingMaintenance((previous) =>
      previous.map((request) =>
        request.id === id ? updated : request
      )
    );
  };

  const deleteLivingMaintenance = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteMaintenanceRequest(
      activeWorkspaceId,
      id
    );

    setLivingMaintenance((previous) =>
      previous.filter((request) => request.id !== id)
    );
  };

  // ==================================================
  // LIVING: ONBOARDING
  // ==================================================

  const addOnboardingItem = async (
    itemData: Omit<
      RoommateOnboardingItem,
      'id' | 'checklistStatus'
    >
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createOnboardingItem(
      activeWorkspaceId,
      {
        roommateName: itemData.roommateName,
        email: itemData.email,
        roomOrUnit: itemData.roomOrUnit,
        moveInDate: itemData.moveInDate,
        assignedKeys: itemData.assignedKeys,
        notes: itemData.notes,
      }
    );

    setOnboardingItems((previous) => [created, ...previous]);
  };

  const toggleOnboardingStatus = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const updated = await livingService.toggleOnboardingItem(
      activeWorkspaceId,
      id
    );

    setOnboardingItems((previous) =>
      previous.map((item) =>
        item.id === id ? updated : item
      )
    );
  };

  const deleteOnboardingItem = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteOnboardingItem(
      activeWorkspaceId,
      id
    );

    setOnboardingItems((previous) =>
      previous.filter((item) => item.id !== id)
    );
  };

  // ==================================================
  // LIVING: GUESTS
  // ==================================================

  const addGuest = async (
    guestData: Omit<GuestEntry, 'id'>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createGuest(
      activeWorkspaceId,
      guestData
    );

    setGuests((previous) => [created, ...previous]);
  };

  const updateGuest = async (
    id: string,
    updates: Partial<GuestEntry>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const updated = await livingService.updateGuest(
      activeWorkspaceId,
      id,
      updates
    );

    setGuests((previous) =>
      previous.map((guest) =>
        guest.id === id ? updated : guest
      )
    );
  };

  const deleteGuest = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteGuest(activeWorkspaceId, id);

    setGuests((previous) =>
      previous.filter((guest) => guest.id !== id)
    );
  };

  // ==================================================
  // LIVING: FACILITIES
  // ==================================================

  const addFacility = async (facilityData: any) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createFacility(
      activeWorkspaceId,
      facilityData
    );

    setFacilities((previous) => [...previous, created]);
  };

  const updateFacility = async (
    id: string,
    updates: Partial<SharedFacility>
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const updated = await livingService.updateFacility(
      activeWorkspaceId,
      id,
      updates
    );

    setFacilities((previous) =>
      previous.map((facility) =>
        facility.id === id ? updated : facility
      )
    );
  };

  const deleteFacility = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteFacility(activeWorkspaceId, id);

    setFacilities((previous) =>
      previous.filter((facility) => facility.id !== id)
    );
  };

  const recordInspection = async (
    facilityId: string,
    data: { status: string; notes?: string }
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.recordInspection(
      activeWorkspaceId,
      facilityId,
      data
    );

    const updatedFacilities =
      await livingService.getFacilities(activeWorkspaceId);

    setFacilities(updatedFacilities);
  };

  const reportFacilityIssue = async (
    facilityId: string,
    data: { title: string; description: string }
  ) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.reportFacilityIssue(
      activeWorkspaceId,
      facilityId,
      data
    );

    const updatedFacilities =
      await livingService.getFacilities(activeWorkspaceId);

    setFacilities(updatedFacilities);
  };
  // ======================================================
  // LIVING — FACILITY RESERVATIONS
  // ======================================================

  const createReservation = async (
    facilityId: string,
    data: {
      title: string;
      startTime: string;
      endTime: string;
      notes?: string;
    }
  ): Promise<void> => {
    const created = await livingService.createReservation(
      activeWorkspaceId,
      facilityId,
      data
    );

    setReservations((prev) => [created, ...prev]);

    const updatedFacilities = await livingService.getFacilities(
      activeWorkspaceId
    );
    setFacilities(updatedFacilities);
  };

  const cancelReservation = async (
    facilityId: string,
    reservationId: string
  ): Promise<void> => {
    await livingService.deleteReservation(
      activeWorkspaceId,
      facilityId,
      reservationId
    );

    setReservations((prev) =>
      prev.filter((reservation) => reservation.id !== reservationId)
    );
  };

  // ======================================================
  // LIVING — CALENDAR
  // ======================================================

  const addCalendarEvent = async (data: {
    title: string;
    startDate: string;
    endDate: string;
    description?: string;
    location?: string;
  }): Promise<void> => {
    const created = await livingService.createCalendarEvent(
      activeWorkspaceId,
      data
    );

    if (!created.startDate) {
      throw new Error('The created calendar event has no start date.');
    }

    setCalendarEvents((prev) => [
      {
        id: created.id,
        title: created.title,
        date: created.startDate.slice(0, 10),
        time: created.startDate.slice(11, 16),
        type: 'COMMUNITY',
        location: created.location ?? '',
        organizer: created.creator?.fullName ?? '',
        description: created.description ?? '',
        requiredAttendance: false,
      },
      ...prev,
    ]);
  };

  const deleteCalendarEvent = async (id: string): Promise<void> => {
    await livingService.deleteCalendarEvent(activeWorkspaceId, id);

    setCalendarEvents((prev) =>
      prev.filter((event) => event.id !== id)
    );
  };

  const updateCalendarEvent = async (
    id: string,
    updates: any
  ): Promise<void> => {
    await livingService.updateCalendarEvent(
      activeWorkspaceId,
      id,
      updates
    );

    setCalendarEvents((prev) =>
      prev.map((event) =>
        event.id === id ? { ...event, ...updates } : event
      )
    );
  };

  // ======================================================
  // BUILDINGS — UNITS
  // ======================================================

  const addUnit = async (unitData: Omit<Unit, 'id'>): Promise<void> => {
    const created = await buildingsService.createUnit(activeWorkspaceId, {
      unitNumber: unitData.unitNumber,
      floor: unitData.floor,
      squareMeters: Number(unitData.areaSqFt),
    });

    setUnits((prev) => [...prev, created]);
  };

  const updateUnit = async (
    unitId: string,
    updates: Partial<Unit>
  ): Promise<void> => {
    await buildingsService.updateUnit(
      activeWorkspaceId,
      unitId,
      {
        number: updates.unitNumber,
        floor: updates.floor,
        area: updates.areaSqFt,
      }
    );

    setUnits(await buildingsService.getUnits(activeWorkspaceId));
  };

  const deleteUnit = async (unitId: string): Promise<void> => {
    await buildingsService.deleteUnit(activeWorkspaceId, unitId);

    setUnits((prev) =>
      prev.filter((unit) => unit.id !== unitId)
    );
  };

  const assignOwnership = async (
    unitId: string,
    data: {
      ownerId: string;
      ownershipShare: number;
      startDate?: string;
    }
  ): Promise<void> => {
    await buildingsService.assignOwnership(activeWorkspaceId, unitId, {
      userId: data.ownerId,
      ownershipPercentage: data.ownershipShare,
      startDate: data.startDate,
    });

    const updatedUnits = await buildingsService.getUnits(
      activeWorkspaceId
    );

    setUnits(updatedUnits);
  };

  const assignResidency = async (
    unitId: string,
    data: {
      residentId: string;
      startDate?: string;
      isPrimary?: boolean;
    }
  ): Promise<void> => {
    await buildingsService.assignResidency(activeWorkspaceId, unitId, {
      userId: data.residentId,
      startDate: data.startDate,
      isPrimary: data.isPrimary,
    });

    const updatedUnits = await buildingsService.getUnits(
      activeWorkspaceId
    );

    setUnits(updatedUnits);
  };

  // ======================================================
  // BUILDINGS — EXPENSES
  // ======================================================

  const addBuildingExpense = async (
    expense: Omit<BuildingExpense, 'id' | 'createdAt'> & {
      allocationMethod?: 'AREA_PRORATA' | 'EQUAL';
      dueDate?: string;
    }
  ): Promise<void> => {
    const created = await buildingsService.createExpense(
      activeWorkspaceId,
      {
        title: expense.title,
        amount: expense.amount,
        category: expense.category,
        description: expense.description,
        expenseDate: expense.expenseDate,
        allocationMethod: expense.allocationMethod,
        dueDate: expense.dueDate,
      }
    );

    setBuildingExpenses((prev) => [created, ...prev]);

    const updatedContributions =
      await buildingsService.getContributions(activeWorkspaceId);

    setContributions(updatedContributions);
  };

  const updateBuildingExpense = async (
    id: string,
    updates: Partial<BuildingExpense>
  ): Promise<void> => {
    await buildingsService.updateExpense(
      activeWorkspaceId,
      id,
      updates
    );

    setBuildingExpenses(await buildingsService.getExpenses(activeWorkspaceId));
  };

  const deleteBuildingExpense = async (id: string): Promise<void> => {
    await buildingsService.deleteExpense(activeWorkspaceId, id);

    setBuildingExpenses((prev) =>
      prev.filter((expense) => expense.id !== id)
    );

    const updatedContributions =
      await buildingsService.getContributions(activeWorkspaceId);

    setContributions(updatedContributions);
  };

  // ======================================================
  // BUILDINGS — CONTRIBUTIONS & PAYMENTS
  // ======================================================

  const recordPayment = async (
    contributionId: string,
    paymentData: {
      amount: number;
      paymentMethod: string;
      paidDate?: string;
      referenceNumber?: string;
      notes?: string;
    }
  ): Promise<void> => {
    const createdPayment = await buildingsService.recordPayment(
      activeWorkspaceId,
      contributionId,
      {
        amount: paymentData.amount,
        method: paymentData.paymentMethod,
        paymentDate: paymentData.paidDate,
      }
    );

    setPayments((prev) => [createdPayment, ...prev]);

    const [updatedContributions, updatedExpenses] = await Promise.all([
      buildingsService.getContributions(activeWorkspaceId),
      buildingsService.getExpenses(activeWorkspaceId),
    ]);

    setContributions(updatedContributions);
    setBuildingExpenses(updatedExpenses);
  };

  const recordContributionPaid = async (id: string): Promise<void> => {
    throw new Error(`Recording a payment requires amount, date, and method. Use the payment form for contribution ${id}.`);
  };

  // ======================================================
  // BUILDINGS — MAINTENANCE TICKETS
  // ======================================================

  const addTicket = async (
    ticketData: Omit<
      BuildingMaintenanceTicket,
      'id' | 'ticketNumber' | 'createdAt'
    > & { category: string; apartmentId?: string }
  ): Promise<void> => {
    const created = await buildingsService.createTicket(
      activeWorkspaceId,
      {
        title: ticketData.title,
        description: ticketData.description,
        priority: ticketData.priority,
        category: ticketData.category,
        apartmentId: ticketData.apartmentId,
      }
    );

    setTickets((prev) => [created, ...prev]);
  };

  const updateTicketStatus = async (
    id: string,
    status: BuildingMaintenanceTicket['status']
  ): Promise<void> => {
    await buildingsService.updateTicketStatus(
      activeWorkspaceId,
      id,
      status
    );

    const updatedTickets =
      await buildingsService.getTickets(activeWorkspaceId);

    setTickets(updatedTickets);
  };

  const reviewMaintenanceRequest = async (
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ): Promise<void> => {
    await buildingsService.reviewRequest(activeWorkspaceId, id, {
      status: decision === 'APPROVED' ? 'ACCEPTED' : 'REJECTED',
      rejectionReason: notes,
    });

    const updatedTickets =
      await buildingsService.getTickets(activeWorkspaceId);

    setTickets(updatedTickets);
  };

  // ======================================================
  // BUILDINGS — SERVICE PROVIDERS
  // ======================================================

  const createServiceProvider = async (providerData: {
    name: string;
    contactPerson: string;
    phone: string;
    email: string;
    category?: string;
    hourlyRate?: number;
  }): Promise<void> => {
    await buildingsService.createServiceProvider(
      activeWorkspaceId,
      {
        companyName: providerData.name,
        contactName: providerData.contactPerson,
        phone: providerData.phone,
        email: providerData.email,
        category: providerData.category,
      }
    );

    const updatedProviders =
      await buildingsService.getProviders(activeWorkspaceId);

    setProviders(updatedProviders);
  };

  const updateServiceProvider = async (
    id: string,
    updates: Partial<{
      name: string;
      contactPerson: string;
      phone: string;
      email: string;
      category?: string;
      hourlyRate?: number;
    }>
  ): Promise<void> => {
    await buildingsService.updateServiceProvider(
      activeWorkspaceId,
      id,
      {
        companyName: updates.name,
        contactName: updates.contactPerson,
        phone: updates.phone,
        email: updates.email,
        category: updates.category,
      }
    );

    const updatedProviders =
      await buildingsService.getProviders(activeWorkspaceId);

    setProviders(updatedProviders);
  };

  const deleteServiceProvider = async (id: string): Promise<void> => {
    await buildingsService.deleteServiceProvider(
      activeWorkspaceId,
      id
    );

    setProviders((prev) =>
      prev.filter((provider) => provider.id !== id)
    );
  };

  // ======================================================
  // BUILDINGS — INTERVENTIONS
  // ======================================================

  const createIntervention = async (data: {
    maintenanceRequestId: string;
    serviceProviderId: string;
    instructions: string;
    plannedDate?: string;
  }): Promise<void> => {
    await buildingsService.createIntervention(
      activeWorkspaceId,
      {
        maintenanceRequestId: data.maintenanceRequestId,
        serviceProviderId: data.serviceProviderId,
        instructions: data.instructions,
        plannedDate: data.plannedDate,
      }
    );

    if (hasInterventionReadAccess) {
      const updatedInterventions = await buildingsService.getInterventions(activeWorkspaceId);
      setInterventions(updatedInterventions);
    }
  };

  const updateIntervention = async (
    id: string,
    updates: Partial<Intervention>
  ): Promise<void> => {
    await buildingsService.updateIntervention(
      activeWorkspaceId,
      id,
      updates
    );

    if (hasInterventionReadAccess) {
      const updatedInterventions = await buildingsService.getInterventions(activeWorkspaceId);
      setInterventions(updatedInterventions);
    }
  };

  // ======================================================
  // BUILDINGS — DOCUMENTS
  // ======================================================

  const uploadDocument = async (
    docData: Omit<BuildingDocument, 'id' | 'uploadDate'> & {
      _file?: File;
    }
  ): Promise<void> => {
    const created = await buildingsService.uploadDocumentFile(
      activeWorkspaceId,
      {
        file: docData._file,
        name: docData.name,
        category: docData.category,
      }
    );

    setDocuments((prev) => [created, ...prev]);
  };

  const deleteDocument = async (id: string): Promise<void> => {
    await buildingsService.deleteDocument(activeWorkspaceId, id);

    setDocuments((prev) =>
      prev.filter((document) => document.id !== id)
    );
  };

  // ======================================================
  // BUILDINGS — ANNOUNCEMENTS
  // ======================================================

  const addAnnouncement = async (
    announcementData: Omit<
      Announcement,
      'id' | 'date' | 'acknowledgedCount'
    >
  ): Promise<void> => {
    const created = await buildingsService.addAnnouncement(
      activeWorkspaceId,
      {
        title: announcementData.title,
        content: announcementData.content,
        category: announcementData.category ?? undefined,
        targetAudience: announcementData.targetAudience ?? undefined,
        pinned: announcementData.pinned ?? undefined,
      }
    );

    setAnnouncements((prev) => [created, ...prev]);
  };

  const updateAnnouncement = async (
    id: string,
    updates: Partial<Announcement>
  ): Promise<void> => {
    await buildingsService.updateAnnouncement(
      activeWorkspaceId,
      id,
      updates
    );

    const updatedAnnouncements =
      await buildingsService.getAnnouncements(activeWorkspaceId);

    setAnnouncements(updatedAnnouncements);
  };

  const deleteAnnouncement = async (id: string): Promise<void> => {
    await buildingsService.deleteAnnouncement(
      activeWorkspaceId,
      id
    );

    setAnnouncements((prev) =>
      prev.filter((announcement) => announcement.id !== id)
    );
  };

  // Requires a backend acknowledgement endpoint.
  const acknowledgeAnnouncement = (_id: string): never => {
    throw new Error(
      'Announcement acknowledgement is not connected to a backend endpoint yet.'
    );
  };

  // ======================================================
  // BUILDINGS — MEETINGS & VOTING
  // ======================================================

  const castVote = async (
    meetingId: string,
    agendaItemId: string,
    vote: 'FOR' | 'AGAINST' | 'ABSTAIN'
  ): Promise<void> => {
    await buildingsService.castVote(
      activeWorkspaceId,
      agendaItemId,
      vote
    );

    const updatedMeetings = await buildingsService.getMeetings(
      activeWorkspaceId,
      currentUser?.id
    );

    setMeetings(updatedMeetings);
  };

  // ======================================================
  // INTELLIGENCE — APPROVAL WORKFLOW
  // ======================================================

  // These operations must be implemented by the backend.
  // Do not change proposal status locally without server confirmation.

  const approveAction = (_actionId: string): never => {
    throw new Error(
      'Action approval is not connected to a backend endpoint yet.'
    );
  };

  const executeAction = async (actionId: string): Promise<void> => {
    const action = proposedActions.find(
      (item) => item.id === actionId
    );

    if (!action || action.status !== 'APPROVED') {
      throw new Error(
        'Only an approved action can be executed.'
      );
    }

    const result = await intelligenceService.executeApprovedAction(
      action,
      activeWorkspaceId
    );

    if (!result.success) {
      throw new Error(result.error || 'Action execution failed.');
    }

    // Refresh proposals from the backend after execution.
    // Add the matching service method before enabling this refresh.
  };

  const rejectAction = (
    _actionId: string,
    _reason?: string
  ): never => {
    throw new Error(
      'Action rejection is not connected to a backend endpoint yet.'
    );
  };

  const failAction = (
    _actionId: string,
    _reason?: string
  ): never => {
    throw new Error(
      'Action failure reporting is not connected to a backend endpoint yet.'
    );
  };

  // ======================================================
  // INTELLIGENCE — COPILOT
  // ======================================================

  const sendCopilotMessage = (_message: string): never => {
    throw new Error(
      'Copilot messaging is not connected to an AI backend endpoint yet.'
    );
  };

  // ======================================================
  // PLATFORM ADMINISTRATION
  // ======================================================

  const addPlatformUser = async (
    _userData: Omit<PlatformUser, 'id'>
  ): Promise<{ success: boolean; error?: string }> => {
    return {
      success: false,
      error: 'Platform user creation is not connected to the backend yet.',
    };
  };

  const addTenant = (
    _tenantData: Omit<PlatformTenant, 'id' | 'createdDate'>
  ): never => {
    throw new Error(
      'Tenant creation is not connected to a backend endpoint yet.'
    );
  };

  // ======================================================
  // NOTIFICATIONS
  // ======================================================

  const markNotificationRead = async (id: string): Promise<void> => {
    await apiClient.patch(`/notifications/${id}/read`);

    setNotifications((prev) =>
      prev.map((notification) =>
        notification.id === id
          ? { ...notification, read: true }
          : notification
      )
    );
  };

  const markAllNotificationsRead = async (): Promise<void> => {
    await apiClient.post('/notifications/read-all');

    setNotifications((prev) =>
      prev.map((notification) => ({
        ...notification,
        read: true,
      }))
    );
  };

  // ======================================================
  // BUILDINGS — REFRESH DATA
  // ======================================================

  const refreshBuildingData = useCallback(async (): Promise<void> => {
    if (!activeWorkspaceId) {
      setUnits([]);
      setContributions([]);
      setBuildingExpenses([]);
      setPayments([]);
      setTickets([]);
      setProviders([]);
      setDocuments([]);
      setAnnouncements([]);
      setMeetings([]);
      setInterventions([]);
      return;
    }

    const [
      unitsResult,
      contributionsResult,
      expensesResult,
      paymentsResult,
      ticketsResult,
      providersResult,
      documentsResult,
      announcementsResult,
      meetingsResult,
      interventionsResult,
    ] = await Promise.all([
      buildingsService.getUnits(activeWorkspaceId),
      buildingsService.getContributions(activeWorkspaceId),
      buildingsService.getExpenses(activeWorkspaceId),
      buildingsService.getPayments(activeWorkspaceId),
      buildingsService.getTickets(activeWorkspaceId),
      buildingsService.getProviders(activeWorkspaceId),
      buildingsService.getDocuments(activeWorkspaceId),
      buildingsService.getAnnouncements(activeWorkspaceId),
      buildingsService.getMeetings(activeWorkspaceId, currentUser?.id),
      canViewInterventions(activeWorkspace, currentUser?.isPlatformAdmin === true)
        ? buildingsService.getInterventions(activeWorkspaceId)
        : Promise.resolve([] as Intervention[]),
    ]);

    // Assign even empty arrays to avoid displaying stale workspace data.
    setUnits(unitsResult);
    setContributions(contributionsResult);
    setBuildingExpenses(expensesResult);
    setPayments(paymentsResult);
    setTickets(ticketsResult);
    setProviders(providersResult);
    setDocuments(documentsResult);
    setAnnouncements(announcementsResult);
    setMeetings(meetingsResult);
    setInterventions(interventionsResult);
  }, [activeWorkspaceId, activeWorkspace, currentUser?.id, currentUser?.isPlatformAdmin]);

  // ======================================================
  // CONTEXT PROVIDER
  // ======================================================

  return (
    <DataContext.Provider
      value={{
        currentUser,
        activeWorkspaceId,
        updateCurrentUser,

        workspaces,
        activeWorkspace,
        switchWorkspace,
        createWorkspace,
        updateWorkspace,
        deleteWorkspace,
        transferOwnership,
        refreshWorkspaces,
        isWorkspaceListLoading,
        isWorkspaceDataLoading,
        workspaceDataErrors,
        workspaceResourceStates,

        members,
        inviteMember,
        updateMemberRole,
        updateMemberStatus,
        removeMember,
        refreshWorkspaceMembers,

        expenses,
        addExpense,
        updateExpense,
        deleteExpense,

        settlements,
        recordSettlement,
        confirmSettlement,

        tasks,
        addTask,
        updateTask,
        updateTaskStatus,
        deleteTask,

        shoppingList,
        addShoppingItem,
        toggleShoppingItem,
        deleteShoppingItem,

        bills,
        addBill,
        updateBill,
        markBillPaid,
        deleteBill,

        livingRules,
        addLivingRule,
        agreeToRule,
        deleteLivingRule,

        livingMaintenance,
        submitLivingMaintenance,
        updateLivingMaintenanceStatus,
        deleteLivingMaintenance,

        onboardingItems,
        addOnboardingItem,
        toggleOnboardingStatus,
        deleteOnboardingItem,

        guests,
        addGuest,
        updateGuest,
        deleteGuest,

        facilities,
        reservations,
        addFacility,
        updateFacility,
        deleteFacility,
        recordInspection,
        reportFacilityIssue,
        createReservation,
        cancelReservation,

        addCalendarEvent,
        updateCalendarEvent,
        deleteCalendarEvent,

        buildings,
        units,
        addUnit,
        updateUnit,
        deleteUnit,
        assignOwnership,
        assignResidency,

        buildingExpenses,
        addBuildingExpense,
        updateBuildingExpense,
        deleteBuildingExpense,

        contributions,
        recordContributionPaid,
        payments,
        recordPayment,

        tickets,
        addTicket,
        updateTicketStatus,
        reviewMaintenanceRequest,

        providers,
        createServiceProvider,
        updateServiceProvider,
        deleteServiceProvider,

        interventions,
        createIntervention,
        updateIntervention,

        documents,
        uploadDocument,
        deleteDocument,

        announcements,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        acknowledgeAnnouncement,

        meetings,
        castVote,

        calendarEvents,
        refreshBuildingData,

        proposedActions,
        approveAction,
        executeAction,
        rejectAction,
        failAction,

        copilotMessages,
        sendCopilotMessage,

        tenants,
        adminWorkspaces,
        addTenant,

        platformUsers,
        addPlatformUser,

        auditLogs,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,

        addAuditLog,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);

  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }

  return context;
}
