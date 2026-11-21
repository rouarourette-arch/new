import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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
  BuildingExpense,
  BuildingPayment,
  Intervention,
} from '../types';
import {
  CURRENT_USER,
  INITIAL_WORKSPACES,
  INITIAL_MEMBERS,
  INITIAL_EXPENSES,
  INITIAL_SETTLEMENTS,
  INITIAL_TASKS,
  INITIAL_SHOPPING,
  INITIAL_BILLS,
  INITIAL_LIVING_RULES,
  INITIAL_LIVING_MAINTENANCE,
  INITIAL_ONBOARDING_ITEMS,
  INITIAL_FACILITIES,
  INITIAL_BUILDINGS,
  INITIAL_UNITS,
  INITIAL_COMMON_CONTRIBUTIONS,
  INITIAL_BUILDING_TICKETS,
  INITIAL_PROVIDERS,
  INITIAL_DOCUMENTS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_MEETINGS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_PROPOSED_ACTIONS,
  INITIAL_COPILOT_MESSAGES,
  INITIAL_PLATFORM_TENANTS,
  INITIAL_PLATFORM_USERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATIONS,
} from '../data/mockData';
import { storage } from '../services/storage';
import { apiClient } from '../services/apiClient';
import { workspaceService } from '../services/workspaceService';
import { livingService } from '../services/livingService';
import { buildingsService } from '../services/buildingsService';
import { adminService } from '../services/adminService';
import { intelligenceService } from '../services/intelligenceService';

interface DataContextType {
  currentUser: User;
  updateCurrentUser: (updates: Partial<User>) => void;

  workspaces: Workspace[];
  activeWorkspace: Workspace;
  switchWorkspace: (workspaceId: string) => void;
  createWorkspace: (ws: Omit<Workspace, 'id' | 'membersCount' | 'activeSince'>) => void;
  updateWorkspace: (id: string, updates: Partial<Workspace>) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  transferOwnership: (workspaceId: string, newOwnerId: string) => Promise<void>;
  refreshWorkspaces: () => Promise<Workspace[]>;

  members: WorkspaceMember[];
  inviteMember: (member: Omit<WorkspaceMember, 'id' | 'joinedDate' | 'status'>) => void;
  updateMemberRole: (memberId: string, role: UserRole) => void;
  removeMember: (memberId: string) => Promise<void>;

  // Living
  expenses: Expense[];
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  deleteExpense: (id: string) => void;

  settlements: InternalSettlement[];
  recordSettlement: (settlement: Omit<InternalSettlement, 'id' | 'date'>) => void;
  confirmSettlement: (id: string) => void;

  tasks: ChoreTask[];
  addTask: (task: Omit<ChoreTask, 'id'>) => void;
  updateTask: (id: string, updates: Partial<ChoreTask>) => Promise<void>;
  updateTaskStatus: (id: string, status: ChoreTask['status']) => void;
  deleteTask: (id: string) => void;

  shoppingList: ShoppingItem[];
  addShoppingItem: (item: Omit<ShoppingItem, 'id' | 'addedById' | 'addedByName' | 'purchased'>) => void;
  toggleShoppingItem: (id: string) => void;
  deleteShoppingItem: (id: string) => void;

  bills: BillReminder[];
  addBill: (bill: Omit<BillReminder, 'id'>) => void;
  updateBill: (id: string, updates: Partial<BillReminder>) => Promise<void>;
  markBillPaid: (id: string) => void;
  deleteBill: (id: string) => void;

  livingRules: LivingRule[];
  addLivingRule: (rule: Omit<LivingRule, 'id' | 'updatedDate' | 'agreedByCount'>) => Promise<void>;
  agreeToRule: (ruleId: string) => Promise<void>;
  deleteLivingRule?: (ruleId: string) => Promise<void>;

  livingMaintenance: LivingMaintenanceRequest[];
  submitLivingMaintenance: (req: Omit<LivingMaintenanceRequest, 'id' | 'dateSubmitted' | 'status'>) => Promise<void>;
  updateLivingMaintenanceStatus?: (id: string, status: string) => Promise<void>;
  deleteLivingMaintenance?: (id: string) => Promise<void>;

  onboardingItems: RoommateOnboardingItem[];
  addOnboardingItem: (item: Omit<RoommateOnboardingItem, 'id' | 'checklistStatus'>) => Promise<void>;
  toggleOnboardingStatus: (id: string) => Promise<void>;
  deleteOnboardingItem?: (id: string) => Promise<void>;

  guests: GuestEntry[];
  addGuest?: (guest: Omit<GuestEntry, 'id'>) => Promise<void>;
  updateGuest?: (id: string, updates: Partial<GuestEntry>) => Promise<void>;
  deleteGuest?: (id: string) => Promise<void>;

  facilities: SharedFacility[];
  reservations: FacilityReservation[];
  addFacility?: (fac: any) => Promise<void>;
  updateFacility?: (id: string, updates: Partial<SharedFacility>) => Promise<void>;
  deleteFacility?: (id: string) => Promise<void>;
  recordInspection?: (facilityId: string, data: { status: string; notes?: string }) => Promise<void>;
  reportFacilityIssue?: (facilityId: string, data: { title: string; description: string }) => Promise<void>;
  createReservation?: (facilityId: string, data: { title: string; startTime: string; endTime: string; notes?: string }) => Promise<void>;
  cancelReservation?: (facilityId: string, reservationId: string) => Promise<void>;
  addCalendarEvent?: (data: { title: string; startDate: string; endDate: string; description?: string; location?: string }) => Promise<void>;
  deleteCalendarEvent?: (id: string) => Promise<void>;

  // Buildings
  buildings: Building[];
  units: Unit[];
  addUnit: (unit: Omit<Unit, 'id'>) => void;
  updateUnit: (unitId: string, updates: Partial<Unit>) => Promise<void>;
  deleteUnit: (unitId: string) => Promise<void>;
  assignOwnership: (unitId: string, data: { ownerId: string; ownershipShare: number; startDate?: string }) => Promise<void>;
  assignResidency: (unitId: string, data: { residentId: string; startDate?: string; isPrimary?: boolean }) => Promise<void>;

  buildingExpenses: BuildingExpense[];
  addBuildingExpense: (expense: Omit<BuildingExpense, 'id' | 'createdAt'> & { allocationMethod?: 'AREA_PRORATA' | 'EQUAL'; dueDate?: string }) => Promise<void>;
  updateBuildingExpense: (id: string, updates: Partial<BuildingExpense>) => Promise<void>;
  deleteBuildingExpense: (id: string) => Promise<void>;

  contributions: CommonContribution[];
  recordContributionPaid: (id: string) => void;

  payments: BuildingPayment[];
  recordPayment: (contributionId: string, paymentData: { amount: number; paymentMethod: string; paidDate?: string; referenceNumber?: string; notes?: string }) => Promise<void>;

  tickets: BuildingMaintenanceTicket[];
  addTicket: (tkt: Omit<BuildingMaintenanceTicket, 'id' | 'ticketNumber' | 'createdAt'>) => void;
  updateTicketStatus: (id: string, status: BuildingMaintenanceTicket['status']) => void;
  reviewMaintenanceRequest: (id: string, decision: 'APPROVED' | 'REJECTED', notes?: string) => Promise<void>;

  providers: ServiceProvider[];
  createServiceProvider: (provider: { name: string; contactPerson: string; phone: string; email: string; category?: string; hourlyRate?: number }) => Promise<void>;
  updateServiceProvider: (id: string, updates: Partial<{ name: string; contactPerson: string; phone: string; email: string; category?: string; hourlyRate?: number }>) => Promise<void>;
  deleteServiceProvider: (id: string) => Promise<void>;
  interventions: Intervention[];
  createIntervention: (data: { maintenanceRequestId: string; serviceProviderId: string; instructions: string; plannedDate?: string }) => Promise<void>;
  updateIntervention: (id: string, updates: Partial<Intervention>) => Promise<void>;

  documents: BuildingDocument[];
  uploadDocument: (doc: Omit<BuildingDocument, 'id' | 'uploadDate'> & { _file?: File }) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;

  announcements: Announcement[];
  addAnnouncement: (anc: Omit<Announcement, 'id' | 'date' | 'acknowledgedCount'>) => void;
  updateAnnouncement: (id: string, updates: Partial<Announcement>) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  acknowledgeAnnouncement: (id: string) => void;

  meetings: AssemblyMeeting[];
  castVote: (meetingId: string, agendaItemId: string, vote: 'FOR' | 'AGAINST' | 'ABSTAIN') => void;

  calendarEvents: MasterCalendarEvent[];
  updateCalendarEvent?: (id: string, updates: any) => Promise<void>;
  refreshBuildingData: () => Promise<void>;

  // Intelligence
  proposedActions: ProposedAction[];
  approveAction: (actionId: string) => void;
  executeAction: (actionId: string) => void;
  rejectAction: (actionId: string, reason?: string) => void;
  failAction: (actionId: string, reason?: string) => void;
  copilotMessages: CopilotMessage[];
  sendCopilotMessage: (text: string) => void;

  // Admin & System
  tenants: PlatformTenant[];
  addTenant: (tenant: Omit<PlatformTenant, 'id' | 'createdDate'>) => void;
  platformUsers: PlatformUser[];
  addPlatformUser: (user: Omit<PlatformUser, 'id'>) => { success: boolean; error?: string };
  auditLogs: AuditLogEntry[];
  notifications: SystemNotification[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  addAuditLog: (action: string, category: AuditLogEntry['category'], details: string) => void;

  // Global Reset
  resetDemoData: () => void;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();

  const [currentUser, setCurrentUser] = useState<User>(() =>
    storage.get('current_user', CURRENT_USER)
  );
  const [workspaces, setWorkspaces] = useState<Workspace[]>(() =>
    storage.get('workspaces', INITIAL_WORKSPACES)
  );
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() =>
    storage.get('active_workspace_id', 'ws_oakwood')
  );

  const [members, setMembers] = useState<WorkspaceMember[]>(() =>
    storage.get('members', INITIAL_MEMBERS)
  );
  const [expenses, setExpenses] = useState<Expense[]>(() =>
    storage.get('expenses', INITIAL_EXPENSES)
  );
  const [settlements, setSettlements] = useState<InternalSettlement[]>(() =>
    storage.get('settlements', INITIAL_SETTLEMENTS)
  );
  const [tasks, setTasks] = useState<ChoreTask[]>(() =>
    storage.get('tasks', INITIAL_TASKS)
  );
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() =>
    storage.get('shopping_list', INITIAL_SHOPPING)
  );
  const [bills, setBills] = useState<BillReminder[]>(() =>
    storage.get('bills', INITIAL_BILLS)
  );
  const [livingRules, setLivingRules] = useState<LivingRule[]>(() =>
    storage.get('living_rules', INITIAL_LIVING_RULES)
  );
  const [livingMaintenance, setLivingMaintenance] = useState<LivingMaintenanceRequest[]>(() =>
    storage.get('living_maintenance', INITIAL_LIVING_MAINTENANCE)
  );
  const [onboardingItems, setOnboardingItems] = useState<RoommateOnboardingItem[]>(() =>
    storage.get('onboarding_items', INITIAL_ONBOARDING_ITEMS)
  );
  const [guests, setGuests] = useState<GuestEntry[]>([]);
  const [facilities, setFacilities] = useState<SharedFacility[]>(INITIAL_FACILITIES);
  const [reservations, setReservations] = useState<FacilityReservation[]>([]);

  const [buildings, setBuildings] = useState<Building[]>(INITIAL_BUILDINGS);
  const [units, setUnits] = useState<Unit[]>(() =>
    storage.get('units', INITIAL_UNITS)
  );
  const [contributions, setContributions] = useState<CommonContribution[]>(() =>
    storage.get('contributions', INITIAL_COMMON_CONTRIBUTIONS)
  );
  const [tickets, setTickets] = useState<BuildingMaintenanceTicket[]>(() =>
    storage.get('tickets', INITIAL_BUILDING_TICKETS)
  );
  const [providers, setProviders] = useState<ServiceProvider[]>(INITIAL_PROVIDERS);
  const [buildingExpenses, setBuildingExpenses] = useState<BuildingExpense[]>([]);
  const [payments, setPayments] = useState<BuildingPayment[]>([]);
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [documents, setDocuments] = useState<BuildingDocument[]>(() =>
    storage.get('documents', INITIAL_DOCUMENTS)
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(() =>
    storage.get('announcements', INITIAL_ANNOUNCEMENTS)
  );
  const [meetings, setMeetings] = useState<AssemblyMeeting[]>(() =>
    storage.get('meetings', INITIAL_MEETINGS)
  );
  const [calendarEvents, setCalendarEvents] = useState<MasterCalendarEvent[]>(INITIAL_CALENDAR_EVENTS);

  const [proposedActions, setProposedActions] = useState<ProposedAction[]>(() =>
    storage.get('proposed_actions', INITIAL_PROPOSED_ACTIONS)
  );
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>(() =>
    storage.get('copilot_messages', INITIAL_COPILOT_MESSAGES)
  );

  const [tenants, setTenants] = useState<PlatformTenant[]>(() =>
    storage.get('tenants', INITIAL_PLATFORM_TENANTS)
  );
  const [platformUsers, setPlatformUsers] = useState<PlatformUser[]>(() =>
    storage.get('platform_users', INITIAL_PLATFORM_USERS)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    storage.get('audit_logs', INITIAL_AUDIT_LOGS)
  );
  const [notifications, setNotifications] = useState<SystemNotification[]>(() =>
    storage.get('notifications', INITIAL_NOTIFICATIONS)
  );

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];

  // ----------------- AUDIT LOG HELPER -----------------
  const addAuditLog = useCallback((action: string, category: AuditLogEntry['category'], details: string) => {
    const newEntry: AuditLogEntry = {
      id: `aud_${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      actorName: currentUser.name,
      actorEmail: currentUser.email,
      actorRole: currentUser.role,
      action,
      category,
      details,
      ipAddress: '127.0.0.1',
      status: 'SUCCESS',
    };
    setAuditLogs((prev) => [newEntry, ...prev]);
  }, [currentUser]);

  // ----------------- REFRESH WORKSPACES & USER FROM BACKEND -----------------
  const refreshWorkspaces = useCallback(async (): Promise<Workspace[]> => {
    try {
      // Fetch current user from /api/users/me
      const userRes = await apiClient.get<{ user?: any; profile?: any }>('/users/me').catch(() => null);
      const u = userRes?.user || userRes?.profile;
      if (u) {
        setCurrentUser((prev) => ({
          ...prev,
          id: u.id,
          name: u.fullName || u.email,
          email: u.email,
          phone: u.phone,
          avatarUrl: u.avatar || prev.avatarUrl,
          role: (u.platformAdmin ? 'PLATFORM_ADMIN' : prev.role) as UserRole,
        }));
      }

      // Fetch user workspaces from /api/workspaces
      const wsList = await workspaceService.getWorkspaces().catch(() => null);
      if (wsList && wsList.length > 0) {
        setWorkspaces(wsList);
        storage.set('workspaces', wsList);
        setActiveWorkspaceId((prevId) => {
          const valid = wsList.some((w) => w.id === prevId);
          const nextId = valid ? prevId : wsList[0].id;
          storage.set('active_workspace_id', nextId);
          apiClient.setActiveWorkspaceId(nextId);

          // Sync currentUser.role from the actual backend membership role
          const activeWs = wsList.find((w) => w.id === nextId) || wsList[0];
          if (activeWs?.role) {
            setCurrentUser((prev) => ({
              ...prev,
              role: activeWs.role,
              currentWorkspaceId: nextId,
            }));
          }

          return nextId;
        });
        return wsList;
      } else if (wsList && wsList.length === 0) {
        setWorkspaces([]);
        storage.set('workspaces', []);
        setActiveWorkspaceId('');
        apiClient.setActiveWorkspaceId(null);
        return [];
      }
      return [];
    } catch (err) {
      console.warn('[DataContext] Backend initialization warning:', err);
      return [];
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    if (isAuthenticated) {
      refreshWorkspaces().then((list) => {
        if (!isMounted) return;
        if (list && list.length > 0) {
          const savedActive = storage.get<string | null>('active_workspace_id', null);
          const valid = list.some((w) => w.id === savedActive);
          const chosenId = valid && savedActive ? savedActive : list[0].id;
          setActiveWorkspaceId(chosenId);
          apiClient.setActiveWorkspaceId(chosenId);
        }
      });
    } else {
      apiClient.setActiveWorkspaceId(null);
    }
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, refreshWorkspaces]);

  // ----------------- LOAD WORKSPACE-SCOPED RESOURCES -----------------
  useEffect(() => {
    let isMounted = true;
    if (!activeWorkspaceId) return;

    async function loadWorkspaceData() {
      const isBuilding = activeWorkspace.type === 'BUILDING';

      // 1. Members
      try {
        const mems = await workspaceService.getMembers(activeWorkspaceId).catch(() => null);
        if (isMounted && Array.isArray(mems)) {
          setMembers(mems);
        }
      } catch {
        // Safe fallback
      }

      // 2. Living resources
      if (!isBuilding) {
        try {
          const exps = await livingService.getExpenses(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(exps)) setExpenses(exps);
        } catch { }

        try {
          const tsks = await livingService.getTasks(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(tsks)) setTasks(tsks);
        } catch { }

        try {
          const shp = await livingService.getShoppingItems(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(shp)) setShoppingList(shp);
        } catch { }

        try {
          const bls = await livingService.getBills(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(bls)) setBills(bls);
        } catch { }

        try {
          const sets = await livingService.getSettlements(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(sets)) setSettlements(sets);
        } catch { }

        try {
          const rls = await livingService.getRules(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(rls)) setLivingRules(rls);
        } catch { }

        try {
          const onb = await livingService.getOnboardingItems(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(onb)) setOnboardingItems(onb);
        } catch { }

        try {
          const gst = await livingService.getGuests(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(gst)) setGuests(gst);
        } catch { }

        try {
          const fac = await livingService.getFacilities(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(fac)) setFacilities(fac);
        } catch { }

        try {
          const resv = await livingService.getReservations(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(resv)) setReservations(resv);
        } catch { }

        try {
          const mtn = await livingService.getMaintenanceRequests(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(mtn)) setLivingMaintenance(mtn);
        } catch { }

        try {
          const evts = await livingService.getCalendarEvents(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(evts)) {
            setCalendarEvents(evts.map((e: any) => ({
              id: e.id,
              title: e.title,
              date: e.startDate ? e.startDate.slice(0, 10) : '2026-11-20',
              time: e.startDate ? e.startDate.slice(11, 16) : '10:00',
              type: 'COMMUNITY',
              location: e.location || 'Household',
              organizer: e.creator?.fullName || 'Roommate',
              description: e.description || '',
              requiredAttendance: false,
            })));
          }
        } catch { }
      }

      // 3. Building resources
      if (isBuilding) {
        try {
          const unts = await buildingsService.getUnits(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(unts)) setUnits(unts);
        } catch { }

        try {
          const conts = await buildingsService.getContributions(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(conts)) setContributions(conts);
        } catch { }

        try {
          const tkts = await buildingsService.getTickets(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(tkts)) setTickets(tkts);
        } catch { }

        try {
          const provs = await buildingsService.getProviders(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(provs)) setProviders(provs);
        } catch { }

        try {
          const docs = await buildingsService.getDocuments(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(docs)) setDocuments(docs);
        } catch { }

        try {
          const ancs = await buildingsService.getAnnouncements(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(ancs)) setAnnouncements(ancs);
        } catch { }

        try {
          const meets = await buildingsService.getMeetings(activeWorkspaceId).catch(() => null);
          if (isMounted && Array.isArray(meets)) setMeetings(meets);
        } catch { }

        try {
          const exps = await buildingsService.getExpenses(activeWorkspaceId).catch(() => null);
          if (isMounted && exps) setBuildingExpenses(exps);
        } catch { }

        try {
          const pays = await buildingsService.getPayments(activeWorkspaceId).catch(() => null);
          if (isMounted && pays) setPayments(pays);
        } catch { }

        try {
          const ints = await buildingsService.getInterventions(activeWorkspaceId).catch(() => null);
          if (isMounted && ints) setInterventions(ints);
        } catch { }
      }

      // 4. Notifications & Audit Logs
      try {
        const notifRes = await apiClient.get<{ notifications: any[] }>('/notifications').catch(() => null);
        if (isMounted && Array.isArray(notifRes?.notifications)) {
          setNotifications(
            notifRes.notifications.map((n: any) => ({
              id: n.id,
              title: n.title,
              message: n.message,
              category: (n.type?.toUpperCase() || 'COMMUNITY') as any,
              timestamp: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
              read: !!n.isRead,
            }))
          );
        }
      } catch { }

      try {
        const auditRes = await apiClient.get<any>(`/workspaces/${activeWorkspaceId}/audit-logs`).catch(() => null);
        const logItems = auditRes?.items || auditRes?.auditLogs;
        if (isMounted && Array.isArray(logItems)) {
          setAuditLogs(
            logItems.map((log: any) => ({
              id: log.id,
              timestamp: log.createdAt ? new Date(log.createdAt).toISOString() : new Date().toISOString(),
              actorName: log.user?.fullName || 'System',
              actorEmail: log.user?.email || 'system@nestora.app',
              actorRole: 'RESIDENT',
              action: log.action,
              category: 'SYSTEM',
              details: `${log.entityType} ID: ${log.entityId}`,
              ipAddress: '127.0.0.1',
              status: 'SUCCESS',
            }))
          );
        }
      } catch { }

      // 5. Admin data if current user is platform admin
      if (currentUser.role === 'PLATFORM_ADMIN') {
        try {
          const tnts = await adminService.getTenants().catch(() => null);
          if (isMounted && tnts && tnts.length > 0) setTenants(tnts);
        } catch { }

        try {
          const usrs = await adminService.getUsers().catch(() => null);
          if (isMounted && usrs && usrs.length > 0) setPlatformUsers(usrs);
        } catch { }
      }
    }

    loadWorkspaceData();
    return () => {
      isMounted = false;
    };
  }, [activeWorkspaceId, activeWorkspace.type, currentUser.role]);

  // Sync active workspace ID for quick session restore
  useEffect(() => {
    storage.set('active_workspace_id', activeWorkspaceId);
  }, [activeWorkspaceId]);

  // ----------------- MUTATION ACTIONS -----------------

  const updateCurrentUser = async (updates: Partial<User>) => {
    let nextUser: User = { ...currentUser, ...updates };
    setCurrentUser(nextUser);
    storage.set('current_user', nextUser);
    try {
      const res = await apiClient.patch<{ profile?: any; user?: any }>('/users/me', {
        fullName: updates.name,
        email: updates.email,
        phone: updates.phone,
        avatar: updates.avatarUrl,
      });
      const p = res?.profile || res?.user;
      if (p) {
        nextUser = {
          ...nextUser,
          id: p.id || nextUser.id,
          name: p.fullName || nextUser.name,
          email: p.email || nextUser.email,
          phone: p.phone ?? nextUser.phone,
          avatarUrl: p.avatar || nextUser.avatarUrl,
        };
        setCurrentUser(nextUser);
        storage.set('current_user', nextUser);
      }
      if (updates.notificationPreferences) {
        await apiClient.patch('/users/me/settings', {
          emailNotifications: updates.notificationPreferences.email,
          pushNotifications: updates.notificationPreferences.push,
        });
      }
    } catch (err) {
      console.warn('Profile sync note:', err);
      throw err;
    }
    addAuditLog('USER_PROFILE_UPDATED', 'AUTH', 'Updated user profile attributes and settings.');
  };

  const switchWorkspace = async (workspaceId: string) => {
    setActiveWorkspaceId(workspaceId);
    storage.set('active_workspace_id', workspaceId);
    apiClient.setActiveWorkspaceId(workspaceId);
    try {
      const selected = await workspaceService.selectWorkspace(workspaceId);
      setCurrentUser((prev) => ({
        ...prev,
        currentWorkspaceId: workspaceId,
        role: selected.role,
      }));
    } catch {
      const local = workspaces.find((w) => w.id === workspaceId);
      if (local) {
        setCurrentUser((prev) => ({
          ...prev,
          currentWorkspaceId: workspaceId,
          role: local.role,
        }));
      }
    }
    addAuditLog('WORKSPACE_SWITCHED', 'ACCESS', `Switched active workspace context to ${workspaceId}`);
  };

  const createWorkspace = async (wsData: Omit<Workspace, 'id' | 'membersCount' | 'activeSince'>) => {
    try {
      const created = await workspaceService.createWorkspace({
        name: wsData.name,
        type: wsData.type,
        address: wsData.address,
      });
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(created.id);
      addAuditLog('WORKSPACE_CREATED', 'SYSTEM', `Created new workspace "${created.name}" of type ${created.type}`);
    } catch {
      const fallback: Workspace = {
        ...wsData,
        id: `ws_${Date.now()}`,
        membersCount: 1,
        activeSince: 'Just now',
      };
      setWorkspaces((prev) => [...prev, fallback]);
      setActiveWorkspaceId(fallback.id);
    }
  };

  const updateWorkspace = async (id: string, updates: Partial<Workspace>) => {
    try {
      const updated = await workspaceService.updateWorkspace(id, {
        name: updates.name,
        description: updates.description,
        address: updates.address,
        city: updates.city,
        numberOfFloors: updates.numberOfFloors,
      });
      setWorkspaces((prev) => prev.map((w) => (w.id === id ? { ...w, ...updated } : w)));
    } catch (err) {
      console.warn('Update workspace note:', err);
      setWorkspaces((prev) => prev.map((w) => (w.id === id ? { ...w, ...updates } : w)));
    }
    addAuditLog('WORKSPACE_UPDATED', 'SYSTEM', `Updated workspace #${id}`);
  };

  const deleteWorkspace = async (id: string) => {
    try {
      await workspaceService.deleteWorkspace(id);
    } catch (err) {
      console.warn('Delete workspace note:', err);
    }
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    if (activeWorkspaceId === id) {
      const remaining = workspaces.filter((w) => w.id !== id);
      if (remaining.length > 0) {
        switchWorkspace(remaining[0].id);
      }
    }
    addAuditLog('WORKSPACE_DELETED', 'SYSTEM', `Deleted / archived workspace #${id}`);
  };

  const transferOwnership = async (workspaceId: string, newOwnerId: string) => {
    await workspaceService.transferOwnership(workspaceId, newOwnerId);
    await refreshWorkspaces();
    const mems = await workspaceService.getMembers(workspaceId).catch(() => []);
    if (mems.length) setMembers(mems);
    addAuditLog('WORKSPACE_OWNERSHIP_TRANSFERRED', 'ACCESS', `Transferred ownership of workspace #${workspaceId} to user #${newOwnerId}`);
  };

  const inviteMember = async (memberData: Omit<WorkspaceMember, 'id' | 'joinedDate' | 'status'>) => {
    try {
      const invited = await workspaceService.inviteMember(activeWorkspaceId, {
        name: memberData.name,
        email: memberData.email,
        role: memberData.role,
        unitOrRoom: memberData.unitOrRoom,
      });
      setMembers((prev) => [...prev, invited]);
      addAuditLog('MEMBER_INVITED', 'ACCESS', `Invited ${memberData.name} (${memberData.email}) as ${memberData.role}`);
    } catch {
      const fallback: WorkspaceMember = {
        ...memberData,
        id: `mem_${Date.now()}`,
        joinedDate: 'Invited just now',
        status: 'INVITED',
      };
      setMembers((prev) => [...prev, fallback]);
    }
  };

  const updateMemberRole = async (memberId: string, role: UserRole) => {
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role } : m)));
    try {
      await workspaceService.updateMemberRole(activeWorkspaceId, memberId, role);
    } catch (err) {
      console.warn('Update member role note:', err);
    }
    addAuditLog('MEMBER_ROLE_UPDATED', 'ACCESS', `Modified role for member #${memberId} to ${role}`);
  };

  const removeMember = async (memberId: string) => {
    try {
      await workspaceService.removeMember(activeWorkspaceId, memberId);
    } catch (err) {
      console.warn('Remove member note:', err);
    }
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    addAuditLog('MEMBER_REMOVED', 'ACCESS', `Removed member #${memberId} from workspace #${activeWorkspaceId}`);
  };

  // Living Expense mutations
  const addExpense = async (expData: Omit<Expense, 'id'>) => {
    const tempId = `exp_${Date.now()}`;
    const newExp: Expense = { ...expData, id: tempId };
    setExpenses((prev) => [newExp, ...prev]);

    try {
      const created = await livingService.createExpense(activeWorkspaceId, {
        title: expData.title,
        amount: expData.amount,
        category: expData.category,
        splitMethod: expData.splitType || 'EQUAL',
        participants: expData.splitWith.map((sw) => ({
          userId: sw.memberId.startsWith('usr_') || sw.memberId.includes('-') ? sw.memberId : currentUser.id,
          amount: sw.shareAmount,
        })),
        date: expData.date,
        description: expData.notes,
      });
      setExpenses((prev) => prev.map((e) => (e.id === tempId ? created : e)));
    } catch (err) {
      console.warn('Backend expense recording note:', err);
    }
    addAuditLog('EXPENSE_RECORDED', 'FINANCIAL_RECORD', `Recorded shared expense "${newExp.title}" for $${newExp.amount.toFixed(2)}`);
  };

  const deleteExpense = async (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    try {
      await livingService.deleteExpense(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete expense note:', err);
    }
    addAuditLog('EXPENSE_DELETED', 'FINANCIAL_RECORD', `Deleted expense record #${id}`);
  };

  const updateExpense = async (id: string, updates: Partial<Expense>) => {
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    try {
      const payload: any = {};
      if (updates.title) payload.title = updates.title;
      if (updates.amount !== undefined) payload.amount = updates.amount;
      if (updates.category) payload.category = updates.category;
      if (updates.notes !== undefined) payload.description = updates.notes;
      if (updates.splitType && updates.splitWith) {
        payload.splitMethod = updates.splitType;
        payload.participants = updates.splitWith.map((sw) => ({
          userId: sw.memberId.startsWith('usr_') || sw.memberId.includes('-') ? sw.memberId : currentUser.id,
          amount: sw.shareAmount,
        }));
      }
      await livingService.updateExpense(activeWorkspaceId, id, payload);
    } catch (err) {
      console.warn('Update expense note:', err);
    }
    addAuditLog('EXPENSE_UPDATED', 'FINANCIAL_RECORD', `Updated shared expense #${id}`);
  };

  // Debts & settlements
  const recordSettlement = async (settlementData: Omit<InternalSettlement, 'id' | 'date'>) => {
    const newSet: InternalSettlement = {
      ...settlementData,
      id: `set_${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
    };
    setSettlements((prev) => [newSet, ...prev]);

    try {
      await livingService.recordSettlement(activeWorkspaceId, settlementData.fromMemberId, {
        amount: settlementData.amount,
        method: 'CASH',
        note: settlementData.note,
      });
    } catch (err) {
      console.warn('Record settlement note:', err);
    }
    addAuditLog('SETTLEMENT_RECORDED', 'FINANCIAL_RECORD', `Recorded internal debt settlement of $${newSet.amount.toFixed(2)}`);
  };

  const confirmSettlement = (id: string) => {
    setSettlements((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'CONFIRMED' } : s)));
    addAuditLog('SETTLEMENT_CONFIRMED', 'FINANCIAL_RECORD', `Confirmed internal mutual settlement record #${id}`);
  };

  // Tasks
  const addTask = async (taskData: Omit<ChoreTask, 'id'>) => {
    const tempId = `tsk_${Date.now()}`;
    const newTask: ChoreTask = { ...taskData, id: tempId };
    setTasks((prev) => [...prev, newTask]);

    try {
      const created = await livingService.createTask(activeWorkspaceId, {
        title: taskData.title,
        priority: 'MEDIUM',
        description: taskData.description,
        dueDate: taskData.dueDate,
        assigneeIds: taskData.assignedToId ? [taskData.assignedToId] : undefined,
      });
      setTasks((prev) => prev.map((t) => (t.id === tempId ? created : t)));
    } catch (err) {
      console.warn('Create task note:', err);
    }
    addAuditLog('CHORE_CREATED', 'TASK', `Added chore task "${newTask.title}" assigned to ${newTask.assignedToName}`);
  };

  const updateTask = async (id: string, updates: Partial<ChoreTask>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
    try {
      const payload: any = {};
      if (updates.title) payload.title = updates.title;
      if (updates.description !== undefined) payload.description = updates.description;
      if (updates.dueDate) payload.dueDate = updates.dueDate;
      if (updates.assignedToId) {
        payload.assignedUserIds = [updates.assignedToId];
      }
      await livingService.updateTask(activeWorkspaceId, id, payload);
    } catch (err) {
      console.warn('Update task note:', err);
    }
    addAuditLog('CHORE_UPDATED', 'TASK', `Updated task #${id}`);
  };

  const updateTaskStatus = async (id: string, status: ChoreTask['status']) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
            ...t,
            status,
            lastCompletedDate: status === 'COMPLETED' ? new Date().toISOString().slice(0, 10) : t.lastCompletedDate,
          }
          : t
      )
    );
    try {
      await livingService.updateTaskStatus(activeWorkspaceId, id, status);
    } catch (err) {
      console.warn('Update task status note:', err);
    }
    addAuditLog('CHORE_STATUS_UPDATED', 'TASK', `Updated task #${id} status to ${status}`);
  };

  const deleteTask = async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      await livingService.deleteTask(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete task note:', err);
    }
    addAuditLog('CHORE_DELETED', 'TASK', `Deleted chore task #${id}`);
  };

  // Shopping
  const addShoppingItem = async (itemData: Omit<ShoppingItem, 'id' | 'addedById' | 'addedByName' | 'purchased'>) => {
    const newItem: ShoppingItem = {
      ...itemData,
      id: `shp_${Date.now()}`,
      addedById: currentUser.id,
      addedByName: currentUser.name,
      purchased: false,
    };
    setShoppingList((prev) => [...prev, newItem]);

    try {
      const lists = await livingService.getShoppingLists(activeWorkspaceId);
      if (lists && lists.length > 0) {
        await livingService.addShoppingItem(activeWorkspaceId, lists[0].id, itemData.name, 1);
      }
    } catch (err) {
      console.warn('Add shopping item note:', err);
    }
    addAuditLog('SHOPPING_ITEM_ADDED', 'TASK', `Added "${newItem.name}" to shared shopping list`);
  };

  const toggleShoppingItem = async (id: string) => {
    const target = shoppingList.find((i) => i.id === id);
    if (!target) return;
    const newStatus = !target.purchased;
    setShoppingList((prev) => prev.map((item) => (item.id === id ? { ...item, purchased: newStatus } : item)));

    try {
      const lists = await livingService.getShoppingLists(activeWorkspaceId);
      if (lists && lists.length > 0) {
        await livingService.toggleShoppingItem(activeWorkspaceId, lists[0].id, id, newStatus);
      }
    } catch (err) {
      console.warn('Toggle shopping item note:', err);
    }
  };

  const deleteShoppingItem = async (id: string) => {
    setShoppingList((prev) => prev.filter((i) => i.id !== id));
    try {
      const lists = await livingService.getShoppingLists(activeWorkspaceId);
      if (lists && lists.length > 0) {
        await livingService.deleteShoppingItem(activeWorkspaceId, lists[0].id, id);
      }
    } catch (err) {
      console.warn('Delete shopping item note:', err);
    }
  };

  // Bills
  const addBill = async (billData: Omit<BillReminder, 'id'>) => {
    const newBill: BillReminder = { ...billData, id: `bil_${Date.now()}` };
    setBills((prev) => [...prev, newBill]);

    try {
      const created = await livingService.createBill(activeWorkspaceId, {
        name: billData.title,
        amount: billData.amount,
        dueDate: billData.dueDate,
        isRecurring: billData.frequency === 'Monthly',
      });
      setBills((prev) => prev.map((b) => (b.id === newBill.id ? created : b)));
    } catch (err) {
      console.warn('Create bill note:', err);
    }
    addAuditLog('BILL_REMINDER_ADDED', 'FINANCIAL_RECORD', `Scheduled recurring bill "${newBill.title}"`);
  };

  const updateBill = async (id: string, updates: Partial<BillReminder>) => {
    setBills((prev) => prev.map((b) => (b.id === id ? { ...b, ...updates } : b)));
    try {
      const payload: any = {};
      if (updates.title) payload.name = updates.title;
      if (updates.amount !== undefined) payload.amount = updates.amount;
      if (updates.dueDate) payload.dueDate = updates.dueDate;
      if (updates.status) payload.status = updates.status;
      await livingService.updateBill(activeWorkspaceId, id, payload);
    } catch (err) {
      console.warn('Update bill note:', err);
    }
    addAuditLog('BILL_UPDATED', 'FINANCIAL_RECORD', `Updated bill #${id}`);
  };

  const markBillPaid = async (id: string) => {
    setBills((prev) => prev.map((b) => (b.id === id ? { ...b, status: 'PAID' } : b)));
    try {
      await livingService.updateBillStatus(activeWorkspaceId, id, 'PAID');
    } catch (err) {
      console.warn('Update bill status note:', err);
    }
    addAuditLog('BILL_MARKED_PAID', 'FINANCIAL_RECORD', `Marked bill #${id} as paid`);
  };

  const deleteBill = async (id: string) => {
    setBills((prev) => prev.filter((b) => b.id !== id));
    try {
      await livingService.deleteBill(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete bill note:', err);
    }
    addAuditLog('BILL_DELETED', 'FINANCIAL_RECORD', `Deleted bill #${id}`);
  };

  // Rules & Living Maintenance
  const addLivingRule = async (ruleData: Omit<LivingRule, 'id' | 'updatedDate' | 'agreedByCount'>) => {
    try {
      const created = await livingService.createRule(activeWorkspaceId, {
        title: ruleData.title,
        description: ruleData.description,
        category: ruleData.category,
      });
      setLivingRules((prev) => [created, ...prev]);
      addAuditLog('COMMUNITY_RULE_CREATED', 'COMMUNITY', `Added new house guideline: "${created.title}"`);
    } catch (err) {
      console.warn('Create rule error, fallback:', err);
      const newRule: LivingRule = {
        ...ruleData,
        id: `rul_${Date.now()}`,
        updatedDate: new Date().toISOString().slice(0, 10),
        agreedByCount: 1,
      };
      setLivingRules((prev) => [newRule, ...prev]);
    }
  };

  const agreeToRule = async (ruleId: string) => {
    try {
      const updated = await livingService.acknowledgeRule(activeWorkspaceId, ruleId);
      setLivingRules((prev) => prev.map((r) => (r.id === ruleId ? updated : r)));
    } catch (err) {
      console.warn('Agree to rule error, fallback:', err);
      setLivingRules((prev) =>
        prev.map((r) =>
          r.id === ruleId ? { ...r, agreedByCount: Math.min(r.totalMembers, r.agreedByCount + 1), hasUserAgreed: true } : r
        )
      );
    }
  };

  const deleteLivingRule = async (ruleId: string) => {
    try {
      await livingService.deleteRule(activeWorkspaceId, ruleId);
    } catch (err) {
      console.warn('Delete rule error:', err);
    }
    setLivingRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  const submitLivingMaintenance = async (reqData: Omit<LivingMaintenanceRequest, 'id' | 'dateSubmitted' | 'status'>) => {
    try {
      const created = await livingService.createMaintenanceRequest(activeWorkspaceId, {
        title: reqData.title,
        category: reqData.category,
        urgency: reqData.urgency,
        room: reqData.room,
        description: reqData.description,
      });
      setLivingMaintenance((prev) => [created, ...prev]);
      addAuditLog('MAINTENANCE_REQUEST_SUBMITTED', 'MAINTENANCE', `Submitted co-living maintenance ticket: "${created.title}"`);
    } catch (err) {
      console.warn('Submit maintenance request error, fallback:', err);
      const newReq: LivingMaintenanceRequest = {
        ...reqData,
        id: `lm_${Date.now()}`,
        dateSubmitted: new Date().toISOString().slice(0, 10),
        status: 'SUBMITTED',
      };
      setLivingMaintenance((prev) => [newReq, ...prev]);
    }
  };

  const updateLivingMaintenanceStatus = async (id: string, status: string) => {
    try {
      const updated = await livingService.updateMaintenanceRequest(activeWorkspaceId, id, { status });
      setLivingMaintenance((prev) => prev.map((m) => (m.id === id ? updated : m)));
    } catch (err) {
      console.warn('Update maintenance status error:', err);
      setLivingMaintenance((prev) => prev.map((m) => (m.id === id ? { ...m, status: status as any } : m)));
    }
  };

  const deleteLivingMaintenance = async (id: string) => {
    try {
      await livingService.deleteMaintenanceRequest(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete maintenance error:', err);
    }
    setLivingMaintenance((prev) => prev.filter((m) => m.id !== id));
  };

  const addOnboardingItem = async (itemData: Omit<RoommateOnboardingItem, 'id' | 'checklistStatus'>) => {
    try {
      const created = await livingService.createOnboardingItem(activeWorkspaceId, {
        roommateName: itemData.roommateName,
        email: itemData.email,
        roomOrUnit: itemData.roomOrUnit,
        moveInDate: itemData.moveInDate,
        assignedKeys: itemData.assignedKeys,
        notes: itemData.notes,
      });
      setOnboardingItems((prev) => [created, ...prev]);
      addAuditLog('ROOMMATE_ONBOARDED', 'ACCESS', `Initiated onboarding profile for ${created.roommateName}`);
    } catch (err) {
      console.warn('Create onboarding item error, fallback:', err);
      const newItem: RoommateOnboardingItem = {
        ...itemData,
        id: `onb_${Date.now()}`,
        checklistStatus: 'IN_PROGRESS',
      };
      setOnboardingItems((prev) => [newItem, ...prev]);
    }
  };

  const toggleOnboardingStatus = async (id: string) => {
    try {
      const updated = await livingService.toggleOnboardingItem(activeWorkspaceId, id);
      setOnboardingItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      console.warn('Toggle onboarding error, fallback:', err);
      setOnboardingItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const newStatus = item.checklistStatus === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';
          return { ...item, checklistStatus: newStatus };
        })
      );
    }
  };

  const deleteOnboardingItem = async (id: string) => {
    try {
      await livingService.deleteOnboardingItem(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete onboarding item error:', err);
    }
    setOnboardingItems((prev) => prev.filter((i) => i.id !== id));
  };

  const addGuest = async (guestData: Omit<GuestEntry, 'id'>) => {
    try {
      const created = await livingService.createGuest(activeWorkspaceId, guestData);
      setGuests((prev) => [created, ...prev]);
    } catch (err) {
      console.warn('Create guest error:', err);
      const localGuest: GuestEntry = { ...guestData, id: `gst_${Date.now()}` };
      setGuests((prev) => [localGuest, ...prev]);
    }
  };

  const updateGuest = async (id: string, updates: Partial<GuestEntry>) => {
    try {
      const updated = await livingService.updateGuest(activeWorkspaceId, id, updates);
      setGuests((prev) => prev.map((g) => (g.id === id ? updated : g)));
    } catch (err) {
      console.warn('Update guest error:', err);
      setGuests((prev) => prev.map((g) => (g.id === id ? { ...g, ...updates } : g)));
    }
  };

  const deleteGuest = async (id: string) => {
    try {
      await livingService.deleteGuest(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete guest error:', err);
    }
    setGuests((prev) => prev.filter((g) => g.id !== id));
  };

  const addFacility = async (facData: any) => {
    try {
      const created = await livingService.createFacility(activeWorkspaceId, facData);
      setFacilities((prev) => [...prev, created]);
    } catch (err) {
      console.warn('Create facility error:', err);
    }
  };

  const updateFacility = async (id: string, updates: Partial<SharedFacility>) => {
    try {
      const updated = await livingService.updateFacility(activeWorkspaceId, id, updates);
      setFacilities((prev) => prev.map((f) => (f.id === id ? updated : f)));
    } catch (err) {
      console.warn('Update facility error:', err);
    }
  };

  const deleteFacility = async (id: string) => {
    try {
      await livingService.deleteFacility(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete facility error:', err);
    }
    setFacilities((prev) => prev.filter((f) => f.id !== id));
  };

  const recordInspection = async (facilityId: string, data: { status: string; notes?: string }) => {
    try {
      await livingService.recordInspection(activeWorkspaceId, facilityId, data);
      const facs = await livingService.getFacilities(activeWorkspaceId);
      setFacilities(facs);
    } catch (err) {
      console.warn('Record inspection error:', err);
    }
  };

  const reportFacilityIssue = async (facilityId: string, data: { title: string; description: string }) => {
    try {
      await livingService.reportFacilityIssue(activeWorkspaceId, facilityId, data);
      const facs = await livingService.getFacilities(activeWorkspaceId);
      setFacilities(facs);
    } catch (err) {
      console.warn('Report issue error:', err);
    }
  };

  const createReservation = async (facilityId: string, data: { title: string; startTime: string; endTime: string; notes?: string }) => {
    const created = await livingService.createReservation(activeWorkspaceId, facilityId, data);
    setReservations((prev) => [created, ...prev]);
    const facs = await livingService.getFacilities(activeWorkspaceId);
    setFacilities(facs);
  };

  const cancelReservation = async (facilityId: string, reservationId: string) => {
    try {
      await livingService.deleteReservation(activeWorkspaceId, facilityId, reservationId);
      setReservations((prev) => prev.filter((r) => r.id !== reservationId));
    } catch (err) {
      console.warn('Cancel reservation error:', err);
    }
  };

  const addCalendarEvent = async (data: { title: string; startDate: string; endDate: string; description?: string; location?: string }) => {
    try {
      const created = await livingService.createCalendarEvent(activeWorkspaceId, data);
      setCalendarEvents((prev) => [
        {
          id: created.id,
          title: created.title,
          date: created.startDate ? created.startDate.slice(0, 10) : '2026-11-20',
          time: created.startDate ? created.startDate.slice(11, 16) : '10:00',
          type: 'COMMUNITY',
          location: created.location || 'Household',
          organizer: created.creator?.fullName || 'Roommate',
          description: created.description || '',
          requiredAttendance: false,
        },
        ...prev,
      ]);
    } catch (err) {
      console.warn('Create calendar event error:', err);
    }
  };

  const deleteCalendarEvent = async (id: string) => {
    try {
      await livingService.deleteCalendarEvent(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Delete calendar event error:', err);
    }
    setCalendarEvents((prev) => prev.filter((e) => e.id !== id));
  };

  const updateCalendarEvent = async (id: string, updates: any) => {
    setCalendarEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    try {
      await livingService.updateCalendarEvent(activeWorkspaceId, id, updates);
    } catch (err) {
      console.warn('Update calendar event note:', err);
    }
    addAuditLog('CALENDAR_EVENT_UPDATED', 'CALENDAR', `Updated calendar event #${id}`);
  };

  // Buildings Units
  const addUnit = async (unitData: Omit<Unit, 'id'>) => {
    const tempId = `unt_${Date.now()}`;
    const newUnit: Unit = { ...unitData, id: tempId };
    setUnits((prev) => [...prev, newUnit]);

    try {
      const created = await buildingsService.createUnit(activeWorkspaceId, {
        unitNumber: unitData.unitNumber,
        floor: unitData.floor,
        squareMeters: unitData.areaSqFt,
      });
      setUnits((prev) => prev.map((u) => (u.id === tempId ? created : u)));
    } catch (err) {
      console.warn('Add unit note:', err);
    }
    addAuditLog('BUILDING_UNIT_ADDED', 'SYSTEM', `Configured unit #${newUnit.unitNumber} in building`);
  };

  const updateUnit = async (unitId: string, updates: Partial<Unit>) => {
    setUnits((prev) => prev.map((u) => (u.id === unitId ? { ...u, ...updates } : u)));
    try {
      await buildingsService.updateUnit(activeWorkspaceId, unitId, {
        number: updates.unitNumber,
        floor: updates.floor,
        area: updates.areaSqFt,
        type: updates.type,
      });
    } catch (err) {
      console.warn('Update unit note:', err);
    }
    addAuditLog('BUILDING_UNIT_UPDATED', 'SYSTEM', `Updated unit #${unitId}`);
  };

  const deleteUnit = async (unitId: string) => {
    setUnits((prev) => prev.filter((u) => u.id !== unitId));
    try {
      await buildingsService.deleteUnit(activeWorkspaceId, unitId);
    } catch (err) {
      console.warn('Delete unit note:', err);
    }
    addAuditLog('BUILDING_UNIT_DELETED', 'SYSTEM', `Deleted unit #${unitId}`);
  };

  const assignOwnership = async (unitId: string, data: { ownerId: string; ownershipShare: number; startDate?: string }) => {
    await buildingsService.assignOwnership(activeWorkspaceId, unitId, {
      userId: data.ownerId,
      ownershipPercentage: data.ownershipShare,
      startDate: data.startDate,
    });
    const updatedUnits = await buildingsService.getUnits(activeWorkspaceId);
    setUnits(updatedUnits);
    addAuditLog('UNIT_OWNERSHIP_ASSIGNED', 'ACCESS', `Assigned ownership of unit #${unitId} to user #${data.ownerId}`);
  };

  const assignResidency = async (unitId: string, data: { residentId: string; startDate?: string; isPrimary?: boolean }) => {
    await buildingsService.assignResidency(activeWorkspaceId, unitId, {
      userId: data.residentId,
      startDate: data.startDate,
      isPrimary: data.isPrimary,
    });
    const updatedUnits = await buildingsService.getUnits(activeWorkspaceId);
    setUnits(updatedUnits);
    addAuditLog('UNIT_RESIDENCY_ASSIGNED', 'ACCESS', `Assigned residency for unit #${unitId} to user #${data.residentId}`);
  };

  const addBuildingExpense = async (expense: Omit<BuildingExpense, 'id' | 'createdAt'> & { allocationMethod?: 'AREA_PRORATA' | 'EQUAL'; dueDate?: string }) => {
    const created = await buildingsService.createExpense(activeWorkspaceId, {
      title: expense.title,
      amount: expense.amount,
      category: expense.category,
      description: expense.description,
      expenseDate: expense.expenseDate,
      allocationMethod: expense.allocationMethod,
      dueDate: expense.dueDate,
    });
    setBuildingExpenses((prev) => [created, ...prev]);
    const updatedConts = await buildingsService.getContributions(activeWorkspaceId);
    setContributions(updatedConts);
    addAuditLog('BUILDING_EXPENSE_CREATED', 'FINANCIAL_RECORD', `Created building expense "${expense.title}" of amount ${expense.amount}`);
  };

  const updateBuildingExpense = async (id: string, updates: Partial<BuildingExpense>) => {
    await buildingsService.updateExpense(activeWorkspaceId, id, updates);
    setBuildingExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    addAuditLog('BUILDING_EXPENSE_UPDATED', 'FINANCIAL_RECORD', `Updated building expense #${id}`);
  };

  const deleteBuildingExpense = async (id: string) => {
    await buildingsService.deleteExpense(activeWorkspaceId, id);
    setBuildingExpenses((prev) => prev.filter((e) => e.id !== id));
    const updatedConts = await buildingsService.getContributions(activeWorkspaceId);
    setContributions(updatedConts);
    addAuditLog('BUILDING_EXPENSE_DELETED', 'FINANCIAL_RECORD', `Deleted building expense #${id}`);
  };

  const recordPayment = async (contributionId: string, paymentData: { amount: number; paymentMethod: string; paidDate?: string; referenceNumber?: string; notes?: string }) => {
    const p = await buildingsService.recordPayment(activeWorkspaceId, contributionId, {
      amount: paymentData.amount,
      method: paymentData.paymentMethod,
      paymentDate: paymentData.paidDate,
    });
    setPayments((prev) => [p, ...prev]);
    const [updatedConts, updatedExps] = await Promise.all([
      buildingsService.getContributions(activeWorkspaceId).catch(() => []),
      buildingsService.getExpenses(activeWorkspaceId).catch(() => []),
    ]);
    if (updatedConts.length) setContributions(updatedConts);
    if (updatedExps.length) setBuildingExpenses(updatedExps);
    addAuditLog('BUILDING_PAYMENT_RECORDED', 'FINANCIAL_RECORD', `Recorded payment of ${paymentData.amount} for contribution #${contributionId}`);
  };

  const recordContributionPaid = async (id: string) => {
    setContributions((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: 'RECORDED_PAID', recordedDate: new Date().toISOString().slice(0, 10) }
          : c
      )
    );

    try {
      await buildingsService.recordContributionPaid(activeWorkspaceId, id);
    } catch (err) {
      console.warn('Record contribution paid note:', err);
    }
    addAuditLog('COMMON_CONTRIBUTION_RECORDED', 'FINANCIAL_RECORD', `Recorded payment for contribution #${id}`);
  };

  // Building Tickets
  const addTicket = async (tktData: Omit<BuildingMaintenanceTicket, 'id' | 'ticketNumber' | 'createdAt'>) => {
    const tempId = `tkt_${Date.now()}`;
    const newTkt: BuildingMaintenanceTicket = {
      ...tktData,
      id: tempId,
      ticketNumber: `TKT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    setTickets((prev) => [newTkt, ...prev]);

    try {
      const created = await buildingsService.createTicket(activeWorkspaceId, {
        title: tktData.title,
        description: tktData.description,
        priority: tktData.priority,
        category: 'GENERAL',
      });
      setTickets((prev) => prev.map((t) => (t.id === tempId ? created : t)));
    } catch (err) {
      console.warn('Add building ticket note:', err);
    }
    addAuditLog('BUILDING_TICKET_CREATED', 'MAINTENANCE', `Created building dispatch ticket ${newTkt.ticketNumber}`);
  };

  const updateTicketStatus = async (id: string, status: BuildingMaintenanceTicket['status']) => {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    try {
      await buildingsService.updateTicketStatus(activeWorkspaceId, id, status);
    } catch (err) {
      console.warn('Update ticket status note:', err);
    }
    addAuditLog('BUILDING_TICKET_UPDATED', 'MAINTENANCE', `Changed ticket #${id} status to ${status}`);
  };

  const reviewMaintenanceRequest = async (id: string, decision: 'APPROVED' | 'REJECTED', notes?: string) => {
    await buildingsService.reviewRequest(activeWorkspaceId, id, {
      status: decision === 'APPROVED' ? 'ACCEPTED' : 'REJECTED',
      rejectionReason: notes,
    });
    const updatedTickets = await buildingsService.getTickets(activeWorkspaceId);
    setTickets(updatedTickets);
    addAuditLog('MAINTENANCE_REQUEST_REVIEWED', 'MAINTENANCE', `Reviewed ticket #${id}: ${decision}`);
  };

  const createServiceProvider = async (providerData: { name: string; contactPerson: string; phone: string; email: string; category?: string; hourlyRate?: number }) => {
    try {
      const created = await buildingsService.createServiceProvider(activeWorkspaceId, {
        companyName: providerData.name,
        contactName: providerData.contactPerson,
        phone: providerData.phone,
        email: providerData.email,
        category: providerData.category,
      });
      const newProvider: ServiceProvider = {
        id: created.id,
        name: created.companyName || providerData.name,
        category: (providerData.category || 'Maintenance') as any,
        contactPerson: created.contactName || providerData.contactPerson,
        phone: created.phone || providerData.phone,
        email: created.email || providerData.email,
        rating: 5.0,
        activeContracts: 1,
        complianceVerified: true,
        hourlyRate: providerData.hourlyRate || 75,
        status: 'AVAILABLE',
      };
      setProviders((prev) => [newProvider, ...prev]);
    } catch {
      const fallbackProvider: ServiceProvider = {
        id: `sp_${Date.now()}`,
        name: providerData.name,
        category: (providerData.category || 'Maintenance') as any,
        contactPerson: providerData.contactPerson,
        phone: providerData.phone,
        email: providerData.email,
        rating: 5.0,
        activeContracts: 1,
        complianceVerified: true,
        hourlyRate: providerData.hourlyRate || 75,
        status: 'AVAILABLE',
      };
      setProviders((prev) => [fallbackProvider, ...prev]);
    }
    addAuditLog('SERVICE_PROVIDER_CREATED', 'MAINTENANCE', `Registered service contractor: ${providerData.name}`);
  };

  const updateServiceProvider = async (id: string, updates: Partial<{ name: string; contactPerson: string; phone: string; email: string; category?: string; hourlyRate?: number }>) => {
    try {
      await buildingsService.updateServiceProvider(activeWorkspaceId, id, {
        companyName: updates.name,
        contactName: updates.contactPerson,
        phone: updates.phone,
        email: updates.email,
        category: updates.category,
      });
    } catch {
      // safe fallback
    }
    setProviders((prev) => prev.map((p) => p.id === id ? { ...p, ...updates } : p));
    addAuditLog('SERVICE_PROVIDER_UPDATED', 'MAINTENANCE', `Updated service contractor #${id}`);
  };

  const deleteServiceProvider = async (id: string) => {
    try {
      await buildingsService.deleteServiceProvider(activeWorkspaceId, id);
    } catch {
      // safe fallback
    }
    setProviders((prev) => prev.filter((p) => p.id !== id));
    addAuditLog('SERVICE_PROVIDER_DELETED', 'MAINTENANCE', `Removed service contractor #${id}`);
  };

  const createIntervention = async (data: { maintenanceRequestId: string; serviceProviderId: string; instructions: string; plannedDate?: string }) => {
    const created = await buildingsService.createIntervention(activeWorkspaceId, {
      maintenanceRequestId: data.maintenanceRequestId,
      serviceProviderId: data.serviceProviderId,
      instructions: data.instructions,
      plannedDate: data.plannedDate,
    });
    const ints = await buildingsService.getInterventions(activeWorkspaceId);
    setInterventions(ints.length ? ints : (prev) => [created, ...prev]);
    addAuditLog('INTERVENTION_CREATED', 'MAINTENANCE', `Created intervention for request #${data.maintenanceRequestId}`);
  };

  const updateIntervention = async (id: string, updates: Partial<Intervention>) => {
    const updated = await buildingsService.updateIntervention(activeWorkspaceId, id, updates);
    setInterventions((prev) => prev.map((i) => (i.id === id ? { ...i, ...updated } : i)));
    addAuditLog('INTERVENTION_UPDATED', 'MAINTENANCE', `Updated intervention #${id}`);
  };

  // Documents
  const uploadDocument = async (docData: Omit<BuildingDocument, 'id' | 'uploadDate'> & { _file?: File }) => {
    const tempId = `doc_${Date.now()}`;
    const newDoc: BuildingDocument = {
      ...docData,
      id: tempId,
      uploadDate: new Date().toISOString().slice(0, 10),
    };
    setDocuments((prev) => [newDoc, ...prev]);

    try {
      const created = await buildingsService.uploadDocumentFile(activeWorkspaceId, {
        file: docData._file,
        name: docData.name,
        category: docData.category,
      });
      setDocuments((prev) => prev.map((d) => (d.id === tempId ? created : d)));
      addAuditLog('DOCUMENT_UPLOADED', 'SYSTEM', `Stored document "${created.name}" into ${created.category}`);
    } catch (err: any) {
      // Remove optimistic entry on failure
      setDocuments((prev) => prev.filter((d) => d.id !== tempId));
      console.error('Upload document failed:', err);
      throw err;
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      await buildingsService.deleteDocument(activeWorkspaceId, id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      addAuditLog('DOCUMENT_DELETED', 'SYSTEM', `Deleted document #${id}`);
    } catch (err: any) {
      console.error('Delete document failed:', err);
      throw err;
    }
  };

  // Announcements
  const addAnnouncement = async (ancData: Omit<Announcement, 'id' | 'date' | 'acknowledgedCount'>) => {
    const tempId = `anc_${Date.now()}`;
    const newAnc: Announcement = {
      ...ancData,
      id: tempId,
      date: new Date().toISOString().slice(0, 10),
      acknowledgedCount: 1,
    };
    setAnnouncements((prev) => [newAnc, ...prev]);

    try {
      const created = await buildingsService.addAnnouncement(activeWorkspaceId, {
        title: ancData.title,
        content: ancData.content,
      });
      setAnnouncements((prev) => prev.map((a) => (a.id === tempId ? created : a)));
    } catch (err) {
      console.warn('Create announcement note:', err);
    }
    addAuditLog('COMMUNITY_ANNOUNCEMENT_POSTED', 'COMMUNITY', `Published announcement: "${newAnc.title}"`);
  };

  const updateAnnouncement = async (id: string, updates: Partial<Announcement>) => {
    await buildingsService.updateAnnouncement(activeWorkspaceId, id, updates);
    setAnnouncements((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
    addAuditLog('ANNOUNCEMENT_UPDATED', 'COMMUNITY', `Updated announcement #${id}`);
  };

  const deleteAnnouncement = async (id: string) => {
    await buildingsService.deleteAnnouncement(activeWorkspaceId, id);
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    addAuditLog('ANNOUNCEMENT_DELETED', 'COMMUNITY', `Deleted announcement #${id}`);
  };

  const acknowledgeAnnouncement = (id: string) => {
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, acknowledgedCount: Math.min(a.totalRecipients, a.acknowledgedCount + 1) } : a
      )
    );
  };

  // Meetings & Voting
  const castVote = async (meetingId: string, agendaItemId: string, vote: 'FOR' | 'AGAINST' | 'ABSTAIN') => {
    setMeetings((prev) =>
      prev.map((m) => {
        if (m.id !== meetingId) return m;
        return {
          ...m,
          agendaItems: m.agendaItems.map((item) => {
            if (item.id !== agendaItemId) return item;
            const prevVote = item.userVote;
            if (prevVote === vote) return item; // Already voted this choice

            let forCount = Math.max(0, item.votesFor || 0);
            let againstCount = Math.max(0, item.votesAgainst || 0);
            let abstainCount = Math.max(0, item.votesAbstain || 0);

            if (prevVote === 'FOR') forCount = Math.max(0, forCount - 1);
            if (prevVote === 'AGAINST') againstCount = Math.max(0, againstCount - 1);
            if (prevVote === 'ABSTAIN') abstainCount = Math.max(0, abstainCount - 1);

            if (vote === 'FOR') forCount++;
            if (vote === 'AGAINST') againstCount++;
            if (vote === 'ABSTAIN') abstainCount++;

            return {
              ...item,
              userVote: vote,
              votesFor: forCount,
              votesAgainst: againstCount,
              votesAbstain: abstainCount,
            };
          }),
        };
      })
    );

    try {
      await buildingsService.castVote(activeWorkspaceId, agendaItemId, vote);
    } catch (err) {
      console.warn('Cast vote note:', err);
    }
    addAuditLog('ASSEMBLY_BALLOT_CAST', 'COMMUNITY', `Cast ballot "${vote}" for agenda item #${agendaItemId}`);
  };

  // Intelligence Lifecyle: PROPOSED -> APPROVED -> EXECUTED (or REJECTED / FAILED)
  const approveAction = (actionId: string) => {
    setProposedActions((prev) =>
      prev.map((act) => {
        if (act.id !== actionId) return act;
        if (act.status !== 'PROPOSED') return act;
        return {
          ...act,
          status: 'APPROVED',
          reviewedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          reviewedBy: currentUser.name,
          executedAt: undefined,
        };
      })
    );
    addAuditLog('AI_PROPOSAL_APPROVED', 'INTELLIGENCE_APPROVAL', `Approved proposal #${actionId} by ${currentUser.name}`);
  };

  const executeAction = async (actionId: string) => {
    const act = proposedActions.find((a) => a.id === actionId);
    if (!act || act.status !== 'APPROVED') {
      console.warn(`[Intelligence] Action #${actionId} cannot be executed in status "${act?.status}". Must be APPROVED first.`);
      return;
    }

    const res = await intelligenceService.executeApprovedAction(act, activeWorkspaceId);
    if (res.success) {
      setProposedActions((prev) =>
        prev.map((a) =>
          a.id === actionId
            ? { ...a, status: 'EXECUTED', executedAt: new Date().toISOString().replace('T', ' ').slice(0, 16) }
            : a
        )
      );
      addAuditLog('AI_PROPOSAL_EXECUTED', 'INTELLIGENCE_APPROVAL', `Executed proposal #${actionId}: "${act.title}"`);
    } else {
      setProposedActions((prev) =>
        prev.map((a) =>
          a.id === actionId
            ? { ...a, status: 'FAILED', failureReason: res.error || 'Execution failure.' }
            : a
        )
      );
      addAuditLog('AI_PROPOSAL_FAILED', 'INTELLIGENCE_APPROVAL', `Execution failed for proposal #${actionId}: ${res.error}`);
    }
  };

  const rejectAction = (actionId: string, reason?: string) => {
    setProposedActions((prev) =>
      prev.map((act) => {
        if (act.id !== actionId) return act;
        if (act.status !== 'PROPOSED' && act.status !== 'APPROVED') return act;
        return {
          ...act,
          status: 'REJECTED',
          reviewedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          reviewedBy: currentUser.name,
          rejectionReason: reason || 'Declined during review.',
        };
      })
    );
    addAuditLog('AI_PROPOSAL_REJECTED', 'INTELLIGENCE_APPROVAL', `Rejected AI proposal #${actionId}`);
  };

  const failAction = (actionId: string, reason?: string) => {
    setProposedActions((prev) =>
      prev.map((act) => {
        if (act.id !== actionId) return act;
        return {
          ...act,
          status: 'FAILED',
          failureReason: reason || 'Execution constraint violation.',
        };
      })
    );
    addAuditLog('AI_PROPOSAL_FAILED', 'INTELLIGENCE_APPROVAL', `Failed proposal #${actionId}`);
  };

  const sendCopilotMessage = (text: string) => {
    const userMsg: CopilotMessage = {
      id: `msg_${Date.now()}`,
      sender: 'USER',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const lower = text.toLowerCase();
    const botReplyText = lower.includes('chore') || lower.includes('task')
      ? 'I analyzed the chore completion logs. Elena and Sarah completed their tasks this week, while Marcus is scheduled next for common recycling. Would you like me to draft a reminder?'
      : lower.includes('expense') || lower.includes('split') || lower.includes('bill')
        ? 'I calculated the latest household expenditures and active recurring utilities. Any financial rebalancing proposal will require your explicit 2-step approval before ledger recording.'
        : lower.includes('maintenance') || lower.includes('elevator') || lower.includes('ticket')
          ? 'I am monitoring all ongoing facility tickets. Ticket TKT-2026-089 (Elevator Inspection) is dispatched with Otis Technicians.'
          : `Acknowledged: "${text}". As your Nestora Intelligence copilot, I keep all proposals in a supervised human-in-the-loop state. You retain full supervisor authorization.`;

    const botMsg: CopilotMessage = {
      id: `msg_${Date.now() + 1}`,
      sender: 'COPILOT',
      text: botReplyText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setCopilotMessages((prev) => [...prev, userMsg, botMsg]);
  };

  // Administration
  const addPlatformUser = (userData: Omit<PlatformUser, 'id'>): { success: boolean; error?: string } => {
    if (!userData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userData.email)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    const duplicate = platformUsers.some((u) => u.email.toLowerCase() === userData.email.toLowerCase());
    if (duplicate) {
      return { success: false, error: `A user with email "${userData.email}" already exists.` };
    }

    const newUser: PlatformUser = {
      ...userData,
      id: `usr_${Date.now()}`,
      lastLogin: 'Never logged in',
      status: 'ACTIVE',
    };
    setPlatformUsers((prev) => [newUser, ...prev]);
    addAuditLog('IAM_USER_PROVISIONED', 'AUTH', `Created IAM credential record for ${newUser.name} (${newUser.email})`);
    return { success: true };
  };

  const addTenant = (tenantData: Omit<PlatformTenant, 'id' | 'createdDate'>) => {
    const newTenant: PlatformTenant = {
      ...tenantData,
      id: `tnt_${Date.now()}`,
      createdDate: new Date().toISOString().slice(0, 10),
      healthScore: 98,
      status: 'HEALTHY',
    };
    setTenants((prev) => [newTenant, ...prev]);
    addAuditLog('TENANT_PROVISIONED', 'SYSTEM', `Provisioned new multi-tenant partition "${newTenant.name}"`);
  };

  const markNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await apiClient.patch(`/notifications/${id}/read`);
    } catch (err) {
      console.warn('Mark notification read note:', err);
    }
  };

  const markAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await apiClient.post('/notifications/read-all');
    } catch (err) {
      console.warn('Mark all notifications read note:', err);
    }
  };

  const refreshBuildingData = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const [unitsRes, contsRes, expsRes, paysRes, tktsRes, provsRes, docsRes, ancsRes, meetsRes, intsRes] = await Promise.all([
        buildingsService.getUnits(activeWorkspaceId).catch(() => []),
        buildingsService.getContributions(activeWorkspaceId).catch(() => []),
        buildingsService.getExpenses(activeWorkspaceId).catch(() => []),
        buildingsService.getPayments(activeWorkspaceId).catch(() => []),
        buildingsService.getTickets(activeWorkspaceId).catch(() => []),
        buildingsService.getProviders(activeWorkspaceId).catch(() => []),
        buildingsService.getDocuments(activeWorkspaceId).catch(() => []),
        buildingsService.getAnnouncements(activeWorkspaceId).catch(() => []),
        buildingsService.getMeetings(activeWorkspaceId, currentUser?.id).catch(() => []),
        buildingsService.getInterventions(activeWorkspaceId).catch(() => []),
      ]);
      if (unitsRes.length) setUnits(unitsRes);
      if (contsRes.length) setContributions(contsRes);
      setBuildingExpenses(expsRes);
      setPayments(paysRes);
      if (tktsRes.length) setTickets(tktsRes);
      if (provsRes.length) setProviders(provsRes);
      setDocuments(docsRes);
      if (ancsRes.length) setAnnouncements(ancsRes);
      if (meetsRes.length) setMeetings(meetsRes);
      setInterventions(intsRes);
    } catch (err) {
      console.warn('[DataContext] refreshBuildingData error:', err);
    }
  }, [activeWorkspaceId]);

  const resetDemoData = () => {
    storage.clearAllDemoData();
    setCurrentUser(CURRENT_USER);
    setWorkspaces(INITIAL_WORKSPACES);
    setActiveWorkspaceId('ws_oakwood');
    setMembers(INITIAL_MEMBERS);
    setExpenses(INITIAL_EXPENSES);
    setSettlements(INITIAL_SETTLEMENTS);
    setTasks(INITIAL_TASKS);
    setShoppingList(INITIAL_SHOPPING);
    setBills(INITIAL_BILLS);
    setLivingRules(INITIAL_LIVING_RULES);
    setLivingMaintenance(INITIAL_LIVING_MAINTENANCE);
    setOnboardingItems(INITIAL_ONBOARDING_ITEMS);
    setUnits(INITIAL_UNITS);
    setContributions(INITIAL_COMMON_CONTRIBUTIONS);
    setTickets(INITIAL_BUILDING_TICKETS);
    setDocuments(INITIAL_DOCUMENTS);
    setAnnouncements(INITIAL_ANNOUNCEMENTS);
    setMeetings(INITIAL_MEETINGS);
    setProposedActions(INITIAL_PROPOSED_ACTIONS);
    setCopilotMessages(INITIAL_COPILOT_MESSAGES);
    setTenants(INITIAL_PLATFORM_TENANTS);
    setPlatformUsers(INITIAL_PLATFORM_USERS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setNotifications(INITIAL_NOTIFICATIONS);
    console.info('[Nestora DataContext] Reset complete.');
  };

  return (
    <DataContext.Provider
      value={{
        currentUser,
        updateCurrentUser,
        workspaces,
        activeWorkspace,
        switchWorkspace,
        createWorkspace,
        updateWorkspace,
        deleteWorkspace,
        transferOwnership,
        refreshWorkspaces,
        members,
        inviteMember,
        updateMemberRole,
        removeMember,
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
        addTenant,
        platformUsers,
        addPlatformUser,
        auditLogs,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
        addAuditLog,
        resetDemoData,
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
