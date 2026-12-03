
/**
 * Nestora Platform Core Types & Domain Models
 */

// =================== CORE ===================

export type UserRole =
  | 'PLATFORM_ADMIN'
  | 'WORKSPACE_OWNER'
  | 'WORKSPACE_MANAGER'
  | 'RESIDENT'
  | 'ROOMMATE'
  | 'PROVIDER';

export type WorkspaceType = 'LIVING' | 'BUILDING';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  phone?: string;
  role?: UserRole;
  isPlatformAdmin?: boolean;
  onboardingJourney?: 'OWNER' | 'LIVING_MEMBER' | 'BUILDINGS_MEMBER' | 'PROVIDER' | null;
  currentWorkspaceId: string;
  emergencyContact?: {
    name: string;
    relation: string;
    phone: string;
  };
  notificationPreferences: {
    email: boolean;
    push: boolean;
    billsReminders: boolean;
    maintenanceAlerts: boolean;
    communityAnnouncements: boolean;
  };
}

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  role: UserRole;
  permissions?: string[];
  address?: string | null;
  city?: string | null;
  numberOfFloors?: number | null;
  description?: string | null;
  unitsCount?: number | null;
  membersCount?: number | null;
  avatar?: string | null;
  plan?: 'Community Free' | 'Pro Resident' | 'Enterprise Property' | null;
  activeSince?: string | null;
}

export interface WorkspaceMember {
  id: string;
  userId?: string;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  avatarUrl?: string | null;
  role: string;
  roleId?: string;
  roleIsCustom?: boolean;
  permissions?: string[];
  unitOrRoom?: string | null;
  joinedDate?: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'LEFT' | 'INVITED';
  phone?: string | null;
}

// =================== NESTORA LIVING ===================

export interface Expense {
  id: string;
  title: string;
  category:
    | 'Groceries'
    | 'Utilities'
    | 'Rent'
    | 'Supplies'
    | 'Maintenance'
    | 'Entertainment'
    | 'Other';
  amount: number;
  paidById: string;
  paidByName?: string | null;
  date?: string | null;
  splitType: 'EQUAL' | 'PERCENTAGE' | 'EXACT';
  splitWith: {
    memberId: string;
    memberName?: string | null;
    shareAmount: number;
    settled: boolean;
  }[];
  receiptUrl?: string | null;
  notes?: string | null;
}

export interface InternalSettlement {
  id: string;
  fromMemberId: string;
  fromMemberName?: string | null;
  toMemberId: string;
  toMemberName?: string | null;
  amount: number;
  note?: string | null;
  date: string;
  status: 'RECORDED' | 'CONFIRMED' | 'PENDING';
}

export interface ChoreTask {
  id: string;
  title: string;
  description?: string | null;
  area?: 'Kitchen' | 'Bathroom' | 'Living Room' | 'Trash & Recycling' | 'Yard / Balcony' | string | null;
  frequency?: 'Daily' | 'Weekly' | 'Bi-weekly' | 'Monthly' | string | null;
  assignedToId?: string | null;
  assignedToName?: string | null;
  assignedAvatar?: string | null;
  dueDate?: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  priority?: string | null;
  lastCompletedDate?: string | null;
  points?: number | null;
}

export interface ShoppingItem {
  id: string;
  name: string;
  category?: 'Pantry' | 'Cleaning' | 'Produce' | 'Household' | 'Beverages' | string | null;
  quantity?: string | null;
  addedById?: string | null;
  addedByName?: string | null;
  urgent?: boolean | null;
  purchased: boolean;
  estimatedCost?: number | null;
  assignedToId?: string | null;
  assignedToName?: string | null;
}

export interface BillReminder {
  id: string;
  title: string;
  provider?: string | null;
  amount: number;
  dueDate: string;
  frequency?: 'Monthly' | 'Quarterly' | 'Annual' | 'One-Time' | string | null;
  category?: 'Electricity' | 'Water' | 'Internet' | 'Gas' | 'Insurance' | 'Waste' | string | null;
  status: 'PAID' | 'PENDING' | 'OVERDUE';
  autoRemindDays?: number | null;
}

export interface LivingRule {
  id: string;
  category: 'Noise & Quiet Hours' | 'Guest Policy' | 'Shared Spaces' | 'Pets' | 'Cleaning Standards' | string;
  title: string;
  description: string;
  updatedDate?: string | null;
  agreedByCount?: number | null;
  totalMembers?: number | null;
  isActive?: boolean | null;
  hasUserAgreed?: boolean | null;
  author?: {
    id: string;
    fullName: string;
    avatar?: string | null;
  } | null;
}

export interface LivingMaintenanceRequest {
  id: string;
  title: string;
  category: string;
  urgency: string;
  requestedByName?: string | null;
  room?: string | null;
  status: 'SUBMITTED' | 'LANDLORD_NOTIFIED' | 'DISPATCHED' | 'RESOLVED' | string;
  dateSubmitted: string;
  description: string;
  images?: string[] | null;
  resolvedAt?: string | null;
}

export interface RoommateOnboardingItem {
  id: string;
  roommateName?: string | null;
  email?: string | null;
  roomOrUnit?: string | null;
  moveInDate?: string | null;
  checklistStatus: 'IN_PROGRESS' | 'COMPLETED' | 'PENDING';
  assignedKeys?: string | null;
  welcomeGuideAcknowledged?: boolean | null;
  notes?: string | null;
  completedAt?: string | null;
  completedBy?: {
    id: string;
    fullName: string;
  } | null;
  assignedTo?: {
    id: string;
    fullName: string;
  } | null;
}

export interface GuestEntry {
  id: string;
  guestName: string;
  arrivalDate: string;
  departureDate: string;
  notes?: string | null;
  status: 'EXPECTED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | string;
  host?: {
    id: string;
    fullName: string;
    avatar?: string | null;
  } | null;
}

export interface FacilityInspection {
  id: string;
  status: 'PASSED' | 'ATTENTION_NEEDED' | 'FAILED' | string;
  notes?: string | null;
  inspectionDate: string;
  inspector?: {
    id: string;
    fullName: string;
  } | null;
}

export interface FacilityIssue {
  id: string;
  title: string;
  description: string;
  status: 'REPORTED' | 'IN_REVIEW' | 'RESOLVED' | string;
  createdAt: string;
  reporter?: {
    id: string;
    fullName: string;
  } | null;
}

export interface FacilityReservation {
  id: string;
  facilityId: string;
  title: string;
  startTime: string;
  endTime: string;
  status: 'CONFIRMED' | 'CANCELLED' | string;
  notes?: string | null;
  reserver?: {
    id: string;
    fullName: string;
    avatar?: string | null;
  } | null;
  facility?: {
    id: string;
    name: string;
    location: string;
  } | null;
}

export interface SharedFacility {
  id: string;
  name: string;
  location?: string | null;
  hours?: string | null;
  status?: string | null;
  guidelines?: string | null;
  equipment?: string | null;
  description?: string | null;
  isActive?: boolean | null;
  inspections?: FacilityInspection[];
  issues?: FacilityIssue[];
  reservations?: FacilityReservation[];
}

// =================== NESTORA BUILDINGS ===================

export interface Building {
  id: string;
  name: string;
  address?: string | null;
  unitsCount?: number | null;
  occupancyRate?: number | null;
  managerName?: string | null;
  yearBuilt?: number | null;
  floors?: number | null;
  image?: string | null;
}

export interface Unit {
  id: string;
  buildingId: string;
  unitNumber: string;
  floor?: number | null;
  type?: 'Studio' | '1BR' | '2BR' | '3BR' | 'Penthouse' | 'Commercial' | string | null;
  areaSqFt?: number | null;
  ownershipSharePercentage?: number | null;
  residentName?: string | null;
  ownerName?: string | null;
  residentUserId?: string | null;
  ownerUserId?: string | null;
  status?: 'OCCUPIED' | 'VACANT' | 'MAINTENANCE' | string | null;
  currentMonthlyDues?: number | null;
}

export interface CommonContribution {
  id: string;
  unitNumber?: string | null;
  ownerName?: string | null;
  period?: string | null;
  baseDues?: number | null;
  reserveFundContribution?: number | null;
  specialAssessments?: number | null;
  totalDue: number;
  status: 'RECORDED_PAID' | 'PENDING' | 'OVERDUE' | string;
  recordedDate?: string | null;
}

export interface BuildingMaintenanceTicket {
  id: string;
  ticketNumber?: string | null;
  title: string;
  buildingName?: string | null;
  location?: string | null;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string | null;
  status?: 'NEW' | 'TRIAGED' | 'DISPATCHED' | 'IN_PROGRESS' | 'COMPLETED' | string | null;
  assignedProviderId?: string | null;
  assignedProviderName?: string | null;
  createdAt?: string | null;
  estimatedCost?: number | null;
  description: string;
}

export interface ServiceProvider {
  id: string;
  name: string;
  category?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  rating?: number | null;
  activeContracts?: number | null;
  complianceVerified?: boolean | null;
  hourlyRate?: number | null;
  status?: 'AVAILABLE' | 'ON_CALL' | 'ENGAGED' | string | null;
}

export interface BuildingExpense {
  id: string;
  title: string;
  description?: string | null;
  amount: number;
  category: string;
  expenseDate: string;
  status: string;
  buildingId: string;
  contributionsCount?: number | null;
  totalCollected?: number | null;
}

export interface BuildingPayment {
  id: string;
  amount: number;
  paymentDate?: string | null;
  method: string;
  proofUrl?: string | null;
  contributionId: string;
  apartmentNumber?: string | null;
  expenseTitle?: string | null;
}

export interface Intervention {
  id: string;
  instructions: string;
  plannedDate?: string | null;
  status: string;
  progress?: number | null;
  completedAt?: string | null;
  maintenanceRequestId: string;
  serviceProviderId: string;
  serviceProvider?: ServiceProvider | null;
  maintenanceRequest?: BuildingMaintenanceTicket | null;
}

export interface BuildingDocument {
  id: string;
  name: string;
  category: string;
  uploadDate?: string | null;
  fileSize?: string | null;
  fileType?: 'PDF' | 'DOCX' | 'XLSX' | string | null;
  uploadedBy?: string | null;
  accessLevel?: 'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY' | string | null;
  fileUrl?: string | null;
  description?: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  category?: string | null;
  author?: string | null;
  authorRole?: string | null;
  date?: string | null;
  content: string;
  pinned?: boolean | null;
  acknowledgedCount?: number | null;
  totalRecipients?: number | null;
  targetAudience?: 'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY' | null;
}

export interface AssemblyMeeting {
  id: string;
  title: string;
  date: string;
  location?: string | null;
  type?: 'Annual General Assembly' | 'Extraordinary Meeting' | 'Board Session' | 'Budget Review' | string | null;
  status: 'SCHEDULED' | 'VOTING_OPEN' | 'CONCLUDED';
  quorumAchieved?: boolean | null;
  quorumPercentage?: number | null;
  agendaItems: {
    id: string;
    topic: string;
    requiresVote: boolean;
    votesFor?: number | null;
    votesAgainst?: number | null;
    votesAbstain?: number | null;
    userVote?: 'FOR' | 'AGAINST' | 'ABSTAIN' | null;
  }[];
}

export interface MasterCalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  date: string;
  time?: string | null;
  type: 'MAINTENANCE' | 'MEETING' | 'COMMUNITY' | 'INSPECTION' | 'QUIET_HOURS';
  location?: string | null;
  organizer?: string | null;
}

// =================== INTELLIGENCE ===================

export type ActionStatus =
  | 'PROPOSED'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXECUTED'
  | 'FAILED';

export interface ProposedAction {
  id: string;
  title: string;
  category:
    | 'Expense Split'
    | 'Chore Reassignment'
    | 'Maintenance Escalation'
    | 'Meeting Notice'
    | 'Vendor Inquiry';
  description: string;
  impactSummary?: string | null;
  proposedAt: string;
  status: ActionStatus;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  executedAt?: string | null;
  rejectionReason?: string | null;
  failureReason?: string | null;
  workspaceId?: string | null;
  payloadPreview: Record<string, unknown>;
}

export interface CopilotMessage {
  id: string;
  sender: 'USER' | 'COPILOT';
  text: string;
  timestamp: string;
  proposedAction?: ProposedAction | null;
}

// =================== PLATFORM ADMIN & AUDIT ===================

export interface PlatformTenant {
  id: string;
  name: string;
  subdomain?: string | null;
  type: WorkspaceType;
  ownerEmail?: string | null;
  activeUnitsOrRooms?: number | null;
  monthlyRevenueEstimate?: number | null;
  healthScore?: number | null;
  status?: 'HEALTHY' | 'WARNING' | 'SUSPENDED' | null;
  createdDate?: string | null;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role?: UserRole | null;
  isPlatformAdmin?: boolean | null;
  tenantsCount?: number | null;
  mfaEnabled?: boolean | null;
  lastLogin?: string | null;
  status?: 'ACTIVE' | 'LOCKED' | 'PENDING_VERIFICATION' | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName?: string | null;
  actorEmail?: string | null;
  actorRole?: UserRole | null;
  action: string;
  category?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  status?: 'SUCCESS' | 'WARNING' | 'FAILED' | null;
}

export interface SystemNotification {
  id: string;
  title: string;
  message: string;
  category: string;
  timestamp: string;
  read: boolean;
  linkUrl?: string | null;
}

// =================== LIVING DISCUSSIONS & CHAT ===================

export interface DiscussionComment {
  id: string;
  discussionId: string;
  authorId: string;
  author?: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
  } | null;
  content: string;
  parentId?: string | null;
  replies?: DiscussionComment[];
  createdAt: string;
  updatedAt: string;
}

export interface DiscussionTopic {
  id: string;
  householdId: string;
  authorId: string;
  author?: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
  } | null;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  commentsCount?: number | null;
  comments?: DiscussionComment[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
  } | null;
  content: string;
  createdAt: string;
}

export interface ChatConversation {
  id: string;
  householdId: string;
  title?: string | null;
  type: 'HOUSEHOLD' | 'DIRECT';
  participants?: {
    id: string;
    userId: string;
    lastReadAt?: string | null;
    user?: {
      id: string;
      firstName: string;
      lastName: string;
      avatarUrl?: string | null;
    } | null;
  }[];
  messages?: ChatMessage[];
  lastMessage?: ChatMessage | null;
  unreadCount?: number | null;
  createdAt: string;
  updatedAt: string;
}
