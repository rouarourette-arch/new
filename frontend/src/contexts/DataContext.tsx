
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
import { isTaskMutationWorkspaceCurrent } from '../services/taskReliability';
import { getWorkspaceResourceKind, loadScopedResource, resolveWorkspaceSelection } from '../services/workspaceDataLoading';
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
  refreshLivingExpenses: () => Promise<void>;
  addExpense: (expense: Omit<Expense, 'id'> & { creationRequestId?: string }) => Promise<void>;
  updateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;

  settlements: InternalSettlement[];
  recordSettlement: (
    settlement: Omit<InternalSettlement, 'id' | 'date'>
  ) => Promise<void>;
  confirmSettlement: (id: string) => Promise<void>;

  tasks: ChoreTask[];
  refreshTasks: () => Promise<void>;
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
  refreshBills: () => Promise<void>;
  addBill: (bill: Omit<BillReminder, 'id'>) => Promise<void>;
  updateBill: (id: string, updates: Partial<BillReminder>) => Promise<void>;
  markBillPaid: (id: string) => Promise<void>;
  deleteBill: (id: string) => Promise<void>;

  livingRules: LivingRule[];
  refreshLivingRules: () => Promise<void>;
  addLivingRule: (
    rule: Omit<LivingRule, 'id' | 'updatedDate' | 'agreedByCount'>
  ) => Promise<void>;
  updateLivingRule: (ruleId: string, updates: Partial<Pick<LivingRule, 'title' | 'description' | 'category'>>) => Promise<void>;
  agreeToRule: (ruleId: string) => Promise<void>;
  deleteLivingRule?: (ruleId: string) => Promise<void>;

  livingMaintenance: LivingMaintenanceRequest[];
  submitLivingMaintenance: (
    req: Omit<
      LivingMaintenanceRequest,
      'id' | 'dateSubmitted' | 'status'
    >
  ) => Promise<void>;
  confirmLivingMaintenance?: (id: string) => Promise<void>;
  assignLivingMaintenanceProvider?: (requestId: string, assignmentId: string) => Promise<void>;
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
      dueDate?: string;
      apartmentIds?: string[];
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
    > & { category: string; apartmentId?: string; locationLabel?: string }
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
  rateIntervention: (interventionId: string, payload: { rating: number; review?: string }) => Promise<void>;

  documents: BuildingDocument[];
  replaceDocumentFile: (id: string, file: File) => Promise<void>;
  uploadDocument: (
    doc: Omit<BuildingDocument, 'id' | 'uploadDate'> & {
      _file?: File;
    }
  ) => Promise<void>;
  updateDocument: (id: string, updates: Partial<BuildingDocument>) => Promise<void>;
  archiveDocument: (id: string) => Promise<BuildingDocument>;
  restoreDocument: (id: string) => Promise<BuildingDocument>;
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
  refreshMeetings?: () => Promise<void>;

  calendarEvents: MasterCalendarEvent[];
  updateCalendarEvent?: (
    id: string,
    updates: any
  ) => Promise<void>;
  refreshBuildingData: () => Promise<string[]>;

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
  const taskRefreshRequest = useRef(new RequestSequence());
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
          const notificationType = typeof item.type === 'string' ? item.type.toUpperCase() : '';
          const category = /BILL|EXPENSE|DEBT|SETTLEMENT|PAYMENT|CONTRIBUTION/.test(notificationType)
            ? 'FINANCIAL'
            : /TASK|CHORE/.test(notificationType)
              ? 'TASK'
              : /MAINTENANCE|INTERVENTION|PROVIDER_ASSIGNMENT|SERVICE_REQUEST|FACILITY/.test(notificationType)
                ? 'MAINTENANCE'
                : /DISCUSSION|COMMUNITY|ANNOUNCEMENT|ASSEMBLY|VOTE|DOCUMENT|INVITATION|RULE/.test(notificationType)
                  ? 'COMMUNITY'
                  : /INTELLIGENCE|AI/.test(notificationType) ? 'INTELLIGENCE' : 'GENERAL';
          const notificationWorkspace = item.workspace as Record<string, unknown> | null | undefined;
          const timestamp = typeof item.createdAt === 'string' ? new Date(item.createdAt) : null;
          if (
            typeof item.id !== 'string' || typeof item.title !== 'string' ||
            typeof item.message !== 'string' || typeof item.isRead !== 'boolean' ||
            !timestamp || Number.isNaN(timestamp.getTime()) || !notificationType
          ) {
            throw new Error('The notifications response contains an invalid notification record.');
          }
          return {
            id: item.id,
            title: item.title,
            message: item.message,
            category,
            type: notificationType,
            ...(typeof item.dedupeKey === 'string' ? { dedupeKey: item.dedupeKey } : {}),
            timestamp: timestamp.toISOString(),
            read: item.isRead,
            ...(typeof item.workspaceId === 'string' ? { workspaceId: item.workspaceId } : {}),
            ...(notificationWorkspace?.building ? { workspaceType: 'BUILDING' as const } : notificationWorkspace?.household ? { workspaceType: 'LIVING' as const } : {}),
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
    const refreshVisibleNotifications = () => {
      if (document.visibilityState === 'visible') void loadNotifications();
    };
    const refreshTimer = window.setInterval(refreshVisibleNotifications, 60_000);
    window.addEventListener('focus', refreshVisibleNotifications);
    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
      window.removeEventListener('focus', refreshVisibleNotifications);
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
    taskRefreshRequest.current.invalidate();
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

    const resourceKind = getWorkspaceResourceKind(activeWorkspace);
    const resources: Promise<void>[] = resourceKind === 'NONE' ? [] : [
      loadResource('members', () => workspaceService.getMembers(workspaceId), setMembers),
    ];

    if (resourceKind === 'LIVING') {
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
          startDate: event.startDate || null,
          endDate: event.endDate || null,
          type: 'COMMUNITY' as const,
          location: event.location || '',
          organizer: event.creator?.fullName || '',
          description: event.description || '',
        })), setCalendarEvents),
      );
    } else if (resourceKind === 'BUILDING') {
      const workspaceRole = activeWorkspace.role?.toUpperCase() ?? '';
      const isBuildingManagerOrOwner = ['OWNER', 'WORKSPACE_OWNER', 'MANAGER', 'WORKSPACE_MANAGER'].includes(workspaceRole);
      resources.push(
        loadResource('contributions', () => buildingsService.getContributions(workspaceId), setContributions),
        loadResource('documents', () => buildingsService.getDocuments(workspaceId), setDocuments),
        loadResource('announcements', () => buildingsService.getAnnouncements(workspaceId), setAnnouncements),
        loadResource('meetings', () => buildingsService.getMeetings(workspaceId, currentUser?.id), setMeetings),
        loadResource('payments', () => buildingsService.getPayments(workspaceId), setPayments),
      );
      if (isBuildingManagerOrOwner) {
        resources.push(loadResource('units', () => buildingsService.getUnits(workspaceId), setUnits));
        resources.push(loadResource('buildingExpenses', () => buildingsService.getExpenses(workspaceId), setBuildingExpenses));
        resources.push(loadResource('maintenanceTickets', () => buildingsService.getTickets(workspaceId), setTickets));
        resources.push(loadResource('serviceProviders', () => buildingsService.getProviders(workspaceId), setProviders));
      } else if (workspaceRole === 'RESIDENT') {
        setUnits([]);
        resources.push(loadResource('maintenanceTickets', () => buildingsService.getTickets(workspaceId), setTickets));
        setProviders([]);
      } else {
        setUnits([]);
        setBuildingExpenses([]);
        setTickets([]);
        setProviders([]);
      }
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
  }, [isAuthenticated, activeWorkspaceId, activeWorkspace?.type, activeWorkspace?.role, authUser?.id, hasInterventionReadAccess, clearWorkspaceData, workspaceService, livingService, buildingsService]);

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
    if (updates.emergencyContact !== undefined) {
      payload.emergencyContactName = updates.emergencyContact?.name ?? '';
      payload.emergencyContactRelation = updates.emergencyContact?.relation ?? '';
      payload.emergencyContactPhone = updates.emergencyContact?.phone ?? '';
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
          emergencyContact: profile.emergencyContact ?? previous.emergencyContact,
        };
      });
    }

    if (updates.notificationPreferences) {
      await apiClient.patch('/users/me/settings', {
        emailNotifications:
          updates.notificationPreferences.email,
        pushNotifications:
          updates.notificationPreferences.push,
        billReminders:
          updates.notificationPreferences.billsReminders,
        reminderNotifications:
          updates.notificationPreferences.reminders,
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
      isDiscoverable: updates.isDiscoverable,
      allowJoinRequests: updates.allowJoinRequests,
      allowProviderAssignments: updates.allowProviderAssignments,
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
    expenseData: Omit<Expense, 'id'> & { creationRequestId?: string }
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
        creationRequestId: expenseData.creationRequestId,
      }
    );

    setExpenses((previous) => [created, ...previous]);
  };

  const refreshLivingExpenses = async () => {
    if (!activeWorkspaceId) return;
    const refreshed = await livingService.getExpenses(activeWorkspaceId);
    setExpenses(refreshed);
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
          ? {
              ...expense,
              ...updated,
            }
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
    await refreshWorkspaceMembers().catch((): void => undefined);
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

  const refreshTasks = useCallback(async () => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (!workspaceId || activeWorkspaceTypeRef.current !== 'LIVING') {
      throw new Error('No active Living workspace selected.');
    }

    const workspaceType = activeWorkspaceTypeRef.current;
    const userId = sessionIdentity.current.userId;
    const generation = sessionGeneration.current.current;
    const requestId = taskRefreshRequest.current.next();
    const isCurrentScope = () =>
      taskRefreshRequest.current.isCurrent(requestId) &&
      sessionGeneration.current.isCurrent(generation) &&
      sessionIdentity.current.authenticated &&
      sessionIdentity.current.userId === userId &&
      activeWorkspaceIdRef.current === workspaceId &&
      activeWorkspaceTypeRef.current === workspaceType;

    await loadScopedResource({
      name: 'tasks',
      workspaceId,
      workspaceType,
      load: () => livingService.getTasks(workspaceId),
      isCurrent: isCurrentScope,
      onData: setTasks,
      onState: (state) => setWorkspaceResourceStates((previous) => ({ ...previous, tasks: state })),
      onError: (error) => {
        const message = 'tasks could not be loaded.';
        setWorkspaceDataErrors((previous) => previous.includes(message) ? previous : [...previous, message]);
        console.error('[DataContext] Failed to load tasks:', error);
      },
    });
  }, []);

  const addTask = async (
    taskData: Omit<ChoreTask, 'id'>
  ) => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (!workspaceId) {
      throw new Error('No active workspace selected.');
    }

    const created = await livingService.createTask(
      workspaceId,
      {
        title: taskData.title,
        priority: taskData.priority,
        description: taskData.description,
        dueDate: taskData.dueDate,
        assignedUserIds: taskData.assignedUserIds ?? (
          taskData.assignedToId ? [taskData.assignedToId] : undefined
        ),
      }
    );

    if (isTaskMutationWorkspaceCurrent(workspaceId, activeWorkspaceIdRef.current)) {
      setTasks((previous) => [...previous, created]);
    }
  };

  const updateTask = async (
    id: string,
    updates: Partial<ChoreTask>
  ) => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (!workspaceId) {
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

    if (updates.assignedUserIds !== undefined) {
      payload.assignedUserIds = updates.assignedUserIds;
    } else if (updates.assignedToId !== undefined) {
      payload.assignedUserIds = updates.assignedToId ? [updates.assignedToId] : [];
    }

    const updated = await livingService.updateTask(
      workspaceId,
      id,
      payload
    );

    if (isTaskMutationWorkspaceCurrent(workspaceId, activeWorkspaceIdRef.current)) {
      setTasks((previous) =>
        previous.map((task) =>
          task.id === id ? { ...task, ...updated } : task
        )
      );
      if (updates.status === 'COMPLETED') {
        await refreshWorkspaceMembers().catch((): void => undefined);
      }
    }
  };

  const updateTaskStatus = async (
    id: string,
    status: ChoreTask['status']
  ) => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (!workspaceId) {
      throw new Error('No active workspace selected.');
    }

    const updated = await livingService.updateTaskStatus(
      workspaceId,
      id,
      status
    );

    if (isTaskMutationWorkspaceCurrent(workspaceId, activeWorkspaceIdRef.current)) {
      setTasks((previous) => previous.map((task) => task.id === id ? { ...task, ...updated } : task));
      if (status === 'COMPLETED') {
        await refreshWorkspaceMembers().catch((): void => undefined);
      }
    }
  };

  const deleteTask = async (id: string) => {
    const workspaceId = activeWorkspaceIdRef.current;
    if (!workspaceId) {
      throw new Error('No active workspace selected.');
    }

    await livingService.deleteTask(workspaceId, id);

    if (isTaskMutationWorkspaceCurrent(workspaceId, activeWorkspaceIdRef.current)) {
      setTasks((previous) =>
        previous.filter((task) => task.id !== id)
      );
    }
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
    if (!target.purchased) {
      await refreshWorkspaceMembers().catch((): void => undefined);
    }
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
        provider: billData.provider ?? undefined,
        category: billData.category,
        amount: billData.amount,
        billingPeriod: billData.billingPeriod ?? undefined,
        issueDate: billData.issueDate ?? undefined,
        dueDate: billData.dueDate,
        isRecurring: billData.frequency !== 'One-Time',
        frequency: billData.frequency ?? undefined,
        reminderDaysBefore: billData.autoRemindDays ?? 3,
        assignedMemberId: billData.assignedMemberId ?? null,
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

    if (updates.provider !== undefined) payload.provider = updates.provider;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.billingPeriod !== undefined) payload.billingPeriod = updates.billingPeriod;
    if (updates.issueDate !== undefined) payload.issueDate = updates.issueDate || null;
    if (updates.frequency !== undefined) {
      payload.frequency = updates.frequency;
      payload.isRecurring = updates.frequency !== 'One-Time';
    }
    if (updates.autoRemindDays !== undefined) payload.reminderDaysBefore = updates.autoRemindDays;
    if (updates.assignedMemberId !== undefined) payload.assignedMemberId = updates.assignedMemberId;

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
        bill.id === id ? updated : bill
      )
    );
  };

  const refreshBills = async () => {
    if (!activeWorkspaceId) throw new Error('No active workspace selected.');
    setWorkspaceResourceStates((previous) => ({ ...previous, bills: { status: 'loading', workspaceId: activeWorkspaceId, workspaceType: 'LIVING' } }));
    try {
      const fresh = await livingService.getBills(activeWorkspaceId);
      setBills(fresh);
      setWorkspaceResourceStates((previous) => ({ ...previous, bills: { status: fresh.length ? 'success' : 'empty', workspaceId: activeWorkspaceId, workspaceType: 'LIVING' } }));
    } catch (error) {
      setWorkspaceResourceStates((previous) => ({ ...previous, bills: { status: 'error', workspaceId: activeWorkspaceId, workspaceType: 'LIVING', message: 'Bills could not be loaded.' } }));
      throw error;
    }
  };

  const markBillPaid = async (id: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const bill = bills.find((item) => item.id === id);
    if (!bill) throw new Error('Bill not found.');
    const paidAlready = (bill.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0);
    const remaining = Math.max(0, bill.amount - paidAlready);
    if (remaining <= 0) throw new Error('This bill is already fully paid.');
    const updated = await livingService.recordBillPayment(activeWorkspaceId, id, remaining);
    setBills((previous) => previous.map((item) => item.id === id ? updated : item));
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

    const workspaceId = activeWorkspaceId;
    const created = await livingService.createRule(
      workspaceId,
      {
        title: ruleData.title,
        description: ruleData.description,
        category: ruleData.category,
      }
    );

    if (activeWorkspaceIdRef.current !== workspaceId) return;
    setLivingRules((previous) => [created, ...previous]);
  };

  const refreshLivingRules = async () => {
    if (!activeWorkspaceId) return;
    const workspaceId = activeWorkspaceId;
    setWorkspaceResourceStates((previous) => ({ ...previous, rules: { status: 'loading', workspaceId, workspaceType: 'LIVING' } }));
    try {
      const refreshed = await livingService.getRules(workspaceId);
      if (activeWorkspaceIdRef.current !== workspaceId) return;
      setLivingRules(refreshed);
      setWorkspaceResourceStates((previous) => ({ ...previous, rules: { status: refreshed.length ? 'success' : 'empty', workspaceId, workspaceType: 'LIVING' } }));
    } catch (error) {
      if (activeWorkspaceIdRef.current !== workspaceId) return;
      setWorkspaceResourceStates((previous) => ({ ...previous, rules: { status: 'error', workspaceId, workspaceType: 'LIVING', message: 'House rules could not be loaded.' } }));
      throw error;
    }
  };

  const updateLivingRule = async (ruleId: string, updates: Partial<Pick<LivingRule, 'title' | 'description' | 'category'>>) => {
    if (!activeWorkspaceId) throw new Error('No active workspace selected.');
    const workspaceId = activeWorkspaceId;
    const updated = await livingService.updateRule(workspaceId, ruleId, updates);
    if (activeWorkspaceIdRef.current !== workspaceId) return;
    setLivingRules((previous) => previous.map((rule) => rule.id === ruleId ? updated : rule));
  };

  const agreeToRule = async (ruleId: string) => {
    if (!activeWorkspaceId) {
      throw new Error('No active workspace selected.');
    }

    const workspaceId = activeWorkspaceId;
    const updated = await livingService.acknowledgeRule(
      workspaceId,
      ruleId
    );
    if (activeWorkspaceIdRef.current !== workspaceId) return;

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

    const workspaceId = activeWorkspaceId;
    await livingService.deleteRule(workspaceId, ruleId);
    if (activeWorkspaceIdRef.current !== workspaceId) return;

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

  const assignLivingMaintenanceProvider = async (requestId: string, assignmentId: string) => {
    if (!activeWorkspaceId) throw new Error('No active workspace selected.');
    const updated = await livingService.assignMaintenanceProvider(activeWorkspaceId, requestId, assignmentId);
    setLivingMaintenance(previous => previous.map(request => request.id === requestId ? updated : request));
  };

  const confirmLivingMaintenance = async (id: string) => {
    if (!activeWorkspaceId) throw new Error('No active workspace selected.');
    const updated = await livingService.confirmMaintenanceRequest(activeWorkspaceId, id);
    setLivingMaintenance(previous => previous.map(request => request.id === id ? updated : request));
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
    const cancelled = await livingService.updateReservation(
      activeWorkspaceId,
      facilityId,
      reservationId,
      { status: 'CANCELLED' },
    );

    setReservations((prev) => prev.map((reservation) => reservation.id === reservationId ? cancelled : reservation));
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
    const workspaceId = activeWorkspaceId;
    const created = await livingService.createCalendarEvent(
      workspaceId,
      data
    );

    if (activeWorkspaceIdRef.current !== workspaceId) return;

    if (!created.startDate) {
      throw new Error('The created calendar event has no start date.');
    }

    setCalendarEvents((prev) => [
      {
        id: created.id,
        title: created.title,
        date: created.startDate.slice(0, 10),
        time: created.startDate.slice(11, 16),
        startDate: created.startDate,
        endDate: created.endDate || null,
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
    const workspaceId = activeWorkspaceId;
    await livingService.deleteCalendarEvent(workspaceId, id);
    if (activeWorkspaceIdRef.current !== workspaceId) return;

    setCalendarEvents((prev) =>
      prev.filter((event) => event.id !== id)
    );
  };

  const updateCalendarEvent = async (
    id: string,
    updates: any
  ): Promise<void> => {
    const workspaceId = activeWorkspaceId;
    const updated = await livingService.updateCalendarEvent(
      workspaceId,
      id,
      updates
    );
    if (activeWorkspaceIdRef.current !== workspaceId) return;

    setCalendarEvents((prev) =>
      prev.map((event) =>
        event.id === id ? {
          ...event,
          title: updated.title ?? event.title,
          date: updated.startDate ? updated.startDate.slice(0, 10) : event.date,
          time: updated.startDate ? updated.startDate.slice(11, 16) : event.time,
          startDate: updated.startDate || event.startDate,
          endDate: updated.endDate || event.endDate,
          location: updated.location ?? event.location,
          description: updated.description ?? '',
        } : event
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
      ...(unitData.description ? { description: unitData.description } : {}),
      ...(unitData.monthlyRent != null ? { monthlyRent: unitData.monthlyRent } : {}),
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
        ...(updates.monthlyRent !== undefined ? { monthlyRent: updates.monthlyRent } : {}),
        ...(updates.description !== undefined ? { description: updates.description ?? '' } : {}),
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
      startDate?: string;
    }
  ): Promise<void> => {
    await buildingsService.assignOwnership(activeWorkspaceId, unitId, {
      userId: data.ownerId,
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
      dueDate?: string;
      apartmentIds?: string[];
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
        dueDate: expense.dueDate,
        apartmentIds: expense.apartmentIds,
      }
    );

    setBuildingExpenses((previous) => [created, ...previous.filter((item) => item.id !== created.id)]);
    const allocated = created.contributions ?? [];
    const allocatedIds = new Set(allocated.map((item) => item.id));
    setContributions((previous) => [
      ...allocated,
      ...previous.filter((item) => !allocatedIds.has(item.id)),
    ]);
  };

  const updateBuildingExpense = async (
    id: string,
    updates: Partial<BuildingExpense>
  ): Promise<void> => {
    const updated = await buildingsService.updateExpense(
      activeWorkspaceId,
      id,
      updates
    );
    setBuildingExpenses((previous) => previous.map((expense) => expense.id === id ? updated : expense));
    if (updated.contributions) {
      const updatedIds = new Set(updated.contributions.map((item) => item.id));
      setContributions((previous) => [
        ...updated.contributions!,
        ...previous.filter((item) => !updatedIds.has(item.id)),
      ]);
    }
  };

  const deleteBuildingExpense = async (id: string): Promise<void> => {
    await buildingsService.deleteExpense(activeWorkspaceId, id);

    setBuildingExpenses((previous) => previous.filter((expense) => expense.id !== id));
    setContributions((previous) => previous.filter((contribution) => contribution.expenseId !== id));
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
    const result = await buildingsService.recordPayment(
      activeWorkspaceId,
      contributionId,
      {
        amount: paymentData.amount,
        method: paymentData.paymentMethod,
        paymentDate: paymentData.paidDate,
        proofUrl: paymentData.referenceNumber,
      }
    );
    const savedContribution = result?.contribution;
    const savedPayment = result?.payment;
    if (!savedContribution?.id || !savedPayment?.id) {
      throw new Error('The payment API response did not include the saved payment and updated balance. Reload the page before retrying.');
    }
    const currentContribution = contributions.find((item) => item.id === contributionId);
    const amountPaid = Number(savedContribution.paidAmount);
    const remainingBalance = Number(savedContribution.remainingAmount);
    const updatedContribution: CommonContribution = {
      ...(currentContribution ?? { id: savedContribution.id, totalDue: Number(savedContribution.amount) }),
      id: savedContribution.id,
      apartmentId: savedContribution.apartmentId ?? currentContribution?.apartmentId,
      expenseId: savedContribution.expenseId ?? currentContribution?.expenseId,
      totalDue: Number(savedContribution.amount),
      amountPaid,
      remainingBalance,
      dueDate: savedContribution.dueDate ? new Date(savedContribution.dueDate).toISOString().split('T')[0] : currentContribution?.dueDate,
      status: savedContribution.status === 'PAID' ? 'RECORDED_PAID' : savedContribution.status,
      recordedDate: savedPayment.paymentDate ? new Date(savedPayment.paymentDate).toISOString().split('T')[0] : undefined,
    };
    setContributions((previous) => previous.some((item) => item.id === contributionId)
      ? previous.map((item) => item.id === contributionId ? updatedContribution : item)
      : [updatedContribution, ...previous]);

    const addedPayment: BuildingPayment = {
      id: savedPayment.id,
      amount: Number(savedPayment.amount),
      paymentDate: savedPayment.paymentDate ? new Date(savedPayment.paymentDate).toISOString().split('T')[0] : null,
      method: savedPayment.method,
      proofUrl: savedPayment.proofUrl ?? null,
      contributionId,
      apartmentNumber: currentContribution?.unitNumber ?? undefined,
      expenseTitle: currentContribution?.purpose ?? undefined,
      category: currentContribution?.category ?? null,
      payerName: currentUser?.name ?? currentUser?.email ?? null,
    };
    setPayments((previous) => [addedPayment, ...previous.filter((payment) => payment.id !== addedPayment.id)]);
    const expenseId = updatedContribution.expenseId;
    if (expenseId) {
      setBuildingExpenses((previous) => previous.map((expense) => expense.id === expenseId
        ? { ...expense, totalCollected: Number(expense.totalCollected ?? 0) + addedPayment.amount }
        : expense));
    }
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
        locationLabel: ticketData.locationLabel,
      }
    );

    setTickets((prev) => [created, ...prev]);
  };

  const updateTicketStatus = async (
    id: string,
    status: BuildingMaintenanceTicket['status']
  ): Promise<void> => {
    const updated = await buildingsService.updateTicketStatus(
      activeWorkspaceId,
      id,
      status
    );
    setTickets((previous) => previous.map((ticket) => ticket.id === id ? { ...ticket, ...updated, history: updated.history?.length ? updated.history : ticket.history } : ticket));
  };

  const reviewMaintenanceRequest = async (
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ): Promise<void> => {
    const updated = await buildingsService.reviewRequest(activeWorkspaceId, id, {
      status: decision === 'APPROVED' ? 'ACCEPTED' : 'REJECTED',
      rejectionReason: notes,
    });
    setTickets((previous) => previous.map((ticket) => ticket.id === id ? { ...ticket, ...updated, history: updated.history?.length ? updated.history : ticket.history } : ticket));
  };

  // ======================================================
  // BUILDINGS — SERVICE PROVIDERS
  // ======================================================

  // ======================================================
  // BUILDINGS — INTERVENTIONS
  // ======================================================

  const createIntervention = async (data: {
    maintenanceRequestId: string;
    serviceProviderId: string;
    instructions: string;
    plannedDate?: string;
  }): Promise<void> => {
    const created = await buildingsService.createIntervention(
      activeWorkspaceId,
      {
        maintenanceRequestId: data.maintenanceRequestId,
        serviceProviderId: data.serviceProviderId,
        instructions: data.instructions,
        plannedDate: data.plannedDate,
      }
    );

    setInterventions((previous) => [created, ...previous.filter((item) => item.id !== created.id)]);
    setTickets((previous) => previous.map((ticket) => ticket.id === data.maintenanceRequestId
      ? { ...ticket, status: 'ACCEPTED', assignedProviderId: data.serviceProviderId, assignedProviderName: providers.find((provider) => provider.id === data.serviceProviderId)?.name ?? null }
      : ticket));
  };

  const updateIntervention = async (
    id: string,
    updates: Partial<Intervention>
  ): Promise<void> => {
    const updated = await buildingsService.updateIntervention(
      activeWorkspaceId,
      id,
      updates
    );

    setInterventions((previous) => previous.map((item) => item.id === id ? updated : item));
    if (updated.status === 'COMPLETED') {
      setTickets((previous) => previous.map((ticket) => ticket.id === updated.maintenanceRequestId
        ? { ...ticket, status: 'IN_PROGRESS', completionPending: true }
        : ticket));
    }
  };

  const rateIntervention = async (interventionId: string, payload: { rating: number; review?: string }): Promise<void> => {
    await buildingsService.rateIntervention(activeWorkspaceId, interventionId, payload);
    const [updatedTickets, updatedProviders] = await Promise.all([
      buildingsService.getTickets(activeWorkspaceId),
      ['OWNER', 'MANAGER'].includes(activeWorkspace?.role?.toUpperCase() ?? '')
        ? buildingsService.getProviders(activeWorkspaceId)
        : Promise.resolve(providers),
    ]);
    setTickets(updatedTickets);
    setProviders(updatedProviders);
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
        file: docData._file as File,
        name: docData.name,
        category: docData.category,
        description: docData.description ?? undefined,
        documentDate: docData.documentDate ?? undefined,
        accessLevel: docData.accessLevel ?? 'ALL_RESIDENTS',
      }
    );

    setDocuments((prev) => [created, ...prev]);
  };

  const updateDocument = async (id: string, updates: Partial<BuildingDocument>): Promise<void> => {
    const updated = await buildingsService.updateDocument(activeWorkspaceId, id, updates);
    setDocuments((current) => current.map((document) => document.id === id ? updated : document));
  };

  const replaceDocumentFile = async (id: string, file: File): Promise<void> => {
    const replacement = await buildingsService.replaceDocumentFile(activeWorkspaceId, id, file);
    setDocuments((current) => current.map((document) => document.id === id ? replacement : document));
  };

  const archiveDocument = async (id: string): Promise<BuildingDocument> => {
    const archived = await buildingsService.archiveDocument(activeWorkspaceId, id);
    setDocuments((current) => current.filter((document) => document.id !== id));
    return archived;
  };

  const restoreDocument = async (id: string): Promise<BuildingDocument> => {
    const restored = await buildingsService.restoreDocument(activeWorkspaceId, id);
    setDocuments((current) => [restored, ...current.filter((document) => document.id !== id)]);
    return restored;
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

    const refreshed = await buildingsService.getAnnouncements(activeWorkspaceId);
    setAnnouncements(refreshed.length ? refreshed : (prev) => [created, ...prev]);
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

  const acknowledgeAnnouncement = async (id: string): Promise<void> => {
    await buildingsService.acknowledgeAnnouncement(activeWorkspaceId, id);
    setAnnouncements(await buildingsService.getAnnouncements(activeWorkspaceId));
  };

  // ======================================================
  // BUILDINGS — MEETINGS & VOTING
  // ======================================================

  const refreshMeetings = useCallback(async (): Promise<void> => {
    const workspaceId = activeWorkspaceIdRef.current || activeWorkspaceId;
    if (!workspaceId) return;
    const updatedMeetings = await buildingsService.getMeetings(
      workspaceId,
      currentUser?.id
    );
    setMeetings(updatedMeetings);
  }, [activeWorkspaceId, currentUser?.id]);

  const castVote = async (
    meetingId: string,
    agendaItemId: string,
    vote: 'FOR' | 'AGAINST' | 'ABSTAIN'
  ): Promise<void> => {
    const workspaceId = activeWorkspaceIdRef.current || activeWorkspaceId;
    if (!workspaceId) {
      throw new Error('No active workspace selected.');
    }
    await buildingsService.castVote(
      workspaceId,
      agendaItemId,
      vote
    );

    await refreshMeetings();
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

  const refreshBuildingData = useCallback(async (): Promise<string[]> => {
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
      return [];
    }

    const buildingJobs: Array<{ name: string; load: () => Promise<unknown>; apply: (value: any) => void }> = [
      { name: 'contributions', load: () => buildingsService.getContributions(activeWorkspaceId), apply: setContributions },
      { name: 'payments', load: () => buildingsService.getPayments(activeWorkspaceId), apply: setPayments },
      { name: 'documents', load: () => activeWorkspace?.role?.toUpperCase() === 'PROVIDER'
        ? Promise.resolve([] as BuildingDocument[])
        : buildingsService.getDocuments(activeWorkspaceId), apply: setDocuments },
      { name: 'announcements', load: () => buildingsService.getAnnouncements(activeWorkspaceId), apply: setAnnouncements },
      { name: 'meetings', load: () => buildingsService.getMeetings(activeWorkspaceId, currentUser?.id), apply: setMeetings },
      {
        name: 'interventions',
        load: () => canViewInterventions(activeWorkspace, currentUser?.isPlatformAdmin === true)
          ? buildingsService.getInterventions(activeWorkspaceId)
          : Promise.resolve([] as Intervention[]),
        apply: setInterventions,
      },
    ];
    const workspaceRole = activeWorkspace?.role?.toUpperCase() ?? '';
    const isBuildingManagerOrOwner = ['OWNER', 'WORKSPACE_OWNER', 'MANAGER', 'WORKSPACE_MANAGER'].includes(workspaceRole);
    if (isBuildingManagerOrOwner) {
      buildingJobs.unshift({ name: 'units', load: () => buildingsService.getUnits(activeWorkspaceId), apply: setUnits });
      buildingJobs.splice(3, 0, { name: 'buildingExpenses', load: () => buildingsService.getExpenses(activeWorkspaceId), apply: setBuildingExpenses });
    } else {
      setUnits([]);
    }
    if (isBuildingManagerOrOwner || workspaceRole === 'RESIDENT') {
      buildingJobs.push({ name: 'maintenanceTickets', load: () => buildingsService.getTickets(activeWorkspaceId), apply: setTickets });
    }
    if (isBuildingManagerOrOwner) {
      buildingJobs.push({ name: 'serviceProviders', load: () => buildingsService.getProviders(activeWorkspaceId), apply: setProviders });
    }

    const outcomes = await Promise.allSettled(buildingJobs.map((job) => job.load()));
    const failedResources: string[] = [];
    outcomes.forEach((outcome, index) => {
      const job = buildingJobs[index];
      if (outcome.status === 'fulfilled') {
        job.apply(outcome.value);
      } else {
        failedResources.push(job.name);
        console.error(`[DataContext] Failed to refresh ${job.name}:`, outcome.reason);
      }
    });
    const buildingResourceNames = new Set(buildingJobs.map((job) => job.name));
    setWorkspaceDataErrors((previous) => [
      ...previous.filter((message) => !Array.from(buildingResourceNames).some((name) => message === `${name} could not be loaded.`)),
      ...failedResources.map((name) => `${name} could not be loaded.`),
    ]);
    return failedResources;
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
        refreshLivingExpenses,
        addExpense,
        updateExpense,
        deleteExpense,

        settlements,
        recordSettlement,
        confirmSettlement,

        tasks,
        refreshTasks,
        addTask,
        updateTask,
        updateTaskStatus,
        deleteTask,

        shoppingList,
        addShoppingItem,
        toggleShoppingItem,
        deleteShoppingItem,

        bills,
        refreshBills,
        addBill,
        updateBill,
        markBillPaid,
        deleteBill,

        livingRules,
        refreshLivingRules,
        addLivingRule,
        updateLivingRule,
        agreeToRule,
        deleteLivingRule,

        livingMaintenance,
        submitLivingMaintenance,
        confirmLivingMaintenance,
        assignLivingMaintenanceProvider,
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

        interventions,
        createIntervention,
        updateIntervention,
        rateIntervention,

        documents,
        replaceDocumentFile,
        uploadDocument,
        updateDocument,
        archiveDocument,
        restoreDocument,
        deleteDocument,

        announcements,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        acknowledgeAnnouncement,

        meetings,
        castVote,
        refreshMeetings,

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
