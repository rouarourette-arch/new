
/**
 * Nestora Platform Core Types & Domain Models
 */

// =================== CORE ===================

export type UserRole =
  | 'PLATFORM_ADMIN'
  | 'WORKSPACE_OWNER'
  | 'WORKSPACE_MANAGER'
  | 'OWNER'
  | 'MANAGER'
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
    reminders: boolean;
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
  isDiscoverable?: boolean;
  allowJoinRequests?: boolean;
  allowProviderAssignments?: boolean;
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
  contributionPoints?: number;
  phone?: string | null;
  emergencyContact?: { name?: string | null; relation?: string | null; phone?: string | null } | null;
}

// =================== NESTORA LIVING ===================

export interface Expense {
  id: string;
  createdById?: string | null;
  createdByName?: string | null;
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
    debtId?: string | null;
    paymentStatus?: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
    paidAmount?: number;
    remainingAmount?: number;
  }[];
  paymentStatus?: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
  receiptUrl?: string | null;
  notes?: string | null;
}

export interface InternalSettlement {
  id: string;
  debtId: string;
  fromMemberId: string;
  fromMemberName?: string | null;
  toMemberId: string;
  toMemberName?: string | null;
  amount: number;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  submittedById?: string;
  submittedByName?: string | null;
  submittedAt?: string;
  decidedAt?: string | null;
  decisionByName?: string | null;
  rejectionReason?: string | null;
  note?: string | null;
  method?: string | null;
  date: string;
  settlementDate?: string;
  debtSource?: 'EXPENSE' | 'MANUAL';
  debtDescription?: string | null;
  expenseTitle?: string | null;
}

export interface ChoreTask {
  id: string;
  title: string;
  description?: string | null;
  area?: 'Kitchen' | 'Bathroom' | 'Living Room' | 'Trash & Recycling' | 'Yard / Balcony' | string | null;
  frequency?: 'Daily' | 'Weekly' | 'Bi-weekly' | 'Monthly' | string | null;
  assignedUserIds?: string[];
  assignees?: TaskAssignee[];
  /** Compatibility aliases for older task consumers. */
  assignedToId?: string | null;
  assignedToName?: string | null;
  assignedAvatar?: string | null;
  dueDate?: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  priority?: string | null;
  lastCompletedDate?: string | null;
  points?: number | null;
}

export type RecurringChoreFrequency = 'DAILY' | 'WEEKLY' | 'CUSTOM';
export type ChoreTemplateState = 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
export type ChoreProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ChoreOccurrenceStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface ChoreLifecycleEvent {
  id: string;
  eventType: string;
  previousStatus?: ChoreOccurrenceStatus | null;
  newStatus?: ChoreOccurrenceStatus | null;
  actorNameSnapshot?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface ChoreOccurrence {
  id: string;
  templateId: string;
  title: string;
  description?: string | null;
  frequency?: RecurringChoreFrequency | null;
  sequence: number;
  scheduledDate: string;
  dueDate?: string | null;
  dueAt?: string | null;
  status: ChoreOccurrenceStatus;
  assignedUserId?: string | null;
  assignedUserName?: string | null;
  completedAt?: string | null;
  completedByName?: string | null;
  cancelledAt?: string | null;
  cancelledByName?: string | null;
  cancellationReason?: string | null;
  events: ChoreLifecycleEvent[];
}

export interface ChoreRotationMember {
  memberId: string;
  displayName: string;
  role?: string | null;
  position: number;
  active: boolean;
  enabled: boolean;
}

export interface ChoreTemplate {
  id: string;
  title: string;
  description?: string | null;
  frequency: RecurringChoreFrequency;
  customIntervalDays?: number | null;
  startDate: string;
  endDate?: string | null;
  dueOffsetDays: number;
  state: ChoreTemplateState;
  nextSequence: number;
  nextRotationUserId?: string | null;
  rotationVersion: number;
  creator?: { id: string; fullName: string } | null;
  rotationMembers: ChoreRotationMember[];
  occurrenceCount: number;
}

export interface ChoreProposal {
  id: string;
  title: string;
  description?: string | null;
  frequency: RecurringChoreFrequency;
  customIntervalDays?: number | null;
  startDate: string;
  endDate?: string | null;
  dueOffsetDays: number;
  rotationMemberUserIds: string[];
  proposedRotationMembers: Array<{
    userId: string;
    displayName: string;
    role?: string | null;
    active: boolean;
  }>;
  status: ChoreProposalStatus;
  proposerNameSnapshot?: string | null;
  proposer?: { id: string; fullName: string } | null;
  reviewerNameSnapshot?: string | null;
  reviewer?: { id: string; fullName: string } | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  approvedTemplate?: { id: string; title: string; state: ChoreTemplateState } | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAssignee {
  id: string;
  fullName?: string | null;
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  avatarUrl?: string | null;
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
  billingPeriod?: string | null;
  issueDate?: string | null;
  dueDate: string;
  frequency?: 'Monthly' | 'Quarterly' | 'Annual' | 'One-Time' | string | null;
  category: 'Electricity' | 'Water' | 'Internet' | 'Rent' | 'Gas' | 'Other';
  status: 'UNPAID' | 'PENDING' | 'PAID' | 'OVERDUE';
  autoRemindDays?: number | null;
  assignedMemberId?: string | null;
  assignedMember?: { id: string; fullName: string; email: string } | null;
  payments?: BillPayment[];
}

export interface BillPayment {
  id: string;
  amount: number;
  paidAt: string;
  createdAt: string;
  payerId?: string | null;
  payerNameSnapshot: string;
  billNameSnapshot: string;
  payer?: { id: string; fullName: string } | null;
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
  providerAssignmentId?: string | null;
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
  residentName?: string | null;
  ownerName?: string | null;
  residentUserId?: string | null;
  ownerUserId?: string | null;
  status?: 'OCCUPIED' | 'VACANT' | 'MAINTENANCE' | string | null;
  currentMonthlyDues?: number | null;
  currentMonthlyDuesMonth?: string | null;
  monthlyRent?: number | null;
  description?: string | null;
  activeOwnershipId?: string | null;
  activeResidencyId?: string | null;
}

export interface CommonContribution {
  id: string;
  category?: string | null;
  apartmentId?: string | null;
  expenseId?: string | null;
  unitNumber?: string | null;
  purpose?: string | null;
  ownerName?: string | null;
  period?: string | null;
  baseDues?: number | null;
  reserveFundContribution?: number | null;
  specialAssessments?: number | null;
  totalDue: number;
  amountPaid?: number;
  remainingBalance?: number;
  dueDate?: string | null;
  status: 'RECORDED_PAID' | 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' | 'PENDING' | 'OVERDUE' | string;
  recordedDate?: string | null;
}

export interface BuildingMaintenanceTicket {
  id: string;
  ticketNumber?: string | null;
  title: string;
  buildingName?: string | null;
  location?: string | null;
  locationLabel?: string | null;
  category?: string | null;
  createdByName?: string | null;
  completionPending?: boolean;
  completedInterventionId?: string | null;
  providerReviewId?: string | null;
  providerReviewsAvailable?: boolean;
  history?: Array<{ id: string; action: string; createdAt: string; actorName?: string | null }>;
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
  isApprovedForBuilding?: boolean;
  buildingAssignmentId?: string | null;
  serviceCategories?: string[];
  accountActive?: boolean;
  profileActive?: boolean;
  completedInterventionsCount?: number;
  completedInterventions?: Array<{ id: string; completedAt: string | null; maintenanceRequest: { id: string; title: string } }>;
  averageRating?: number | null;
  reviewCount?: number;
  reviews?: Array<{ id: string; rating: number; review: string | null; createdAt: string; author: { id: string; fullName: string }; intervention: { id: string; maintenanceRequest: { title: string } } }>;
  providerReviewsAvailable?: boolean;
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
  contributions?: CommonContribution[];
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
  category?: string | null;
  payerName?: string | null;
}

export interface Intervention {
  id: string;
  instructions: string;
  plannedDate?: string | null;
  status: string;
  progress?: number | null;
  completedAt?: string | null;
  history?: Array<{ id: string; action: string; createdAt: string; actorName?: string | null }>;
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
  documentDate?: string | null;
  fileSize?: string | null;
  fileSizeBytes?: number | null;
  fileType?: 'PDF' | 'DOCX' | 'XLSX' | string | null;
  uploadedBy?: string | null;
  accessLevel?: 'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY' | string | null;
  description?: string | null;
  fileAvailable?: boolean;
  archivedAt?: string | null;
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
  isAcknowledged?: boolean;
  eligibleResidentCount?: number;
  unacknowledgedCount?: number;
  acknowledgedResidents?: string[];
  unacknowledgedResidents?: string[];
  targetAudience?: 'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY' | null;
  archivedAt?: string | null;
}

export interface AssemblyMeeting {
  id: string;
  title: string;
  date: string;
  meetingDateTime?: string | null;
  time?: string | null;
  description?: string | null;
  location?: string | null;
  type?: 'Annual General Assembly' | 'Extraordinary Meeting' | 'Board Session' | 'Budget Review' | string | null;
  status: 'SCHEDULED' | 'PLANNED' | 'VOTING_OPEN' | 'COMPLETED' | 'CONCLUDED' | 'CANCELLED';
  quorumAchieved?: boolean | null;
  quorumPercentage?: number | null;
  agendaItems: {
    id: string;
    topic: string;
    requiresVote: boolean;
    voteStatus?: 'SCHEDULED' | 'OPEN' | 'CLOSED';
    startDate?: string;
    endDate?: string;
    votesFor?: number | null;
    votesAgainst?: number | null;
    votesAbstain?: number | null;
    userVote?: 'FOR' | 'AGAINST' | 'ABSTAIN' | null;
  }[];
}

export interface VoteParticipant {
  userId: string;
  fullName: string;
  apartmentNumber?: string | null;
  status: 'VOTED' | 'NOT_VOTED';
  choice?: 'FOR' | 'AGAINST' | 'ABSTAIN' | string | null;
  votedAt?: string | null;
}

export interface VoteParticipation {
  voteId: string;
  title: string;
  status: string;
  totalEligible: number;
  votedCount: number;
  notVotedCount: number;
  participants: VoteParticipant[];
}

export interface MasterCalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  date: string;
  time?: string | null;
  startDate?: string | null;
  endDate?: string | null;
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
  type?: string;
  timestamp: string;
  read: boolean;
  workspaceId?: string | null;
  workspaceType?: WorkspaceType;
  dedupeKey?: string | null;
}

// =================== LIVING DISCUSSIONS & CHAT ===================

export interface DiscussionComment {
  id: string;
  discussionId: string;
  authorId: string;
  author?: {
    id: string;
      fullName?: string | null;
      avatar?: string | null;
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
      fullName?: string | null;
      avatar?: string | null;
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
    fullName: string;
    email?: string;
    avatar?: string | null;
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
      fullName: string;
      email?: string;
      avatar?: string | null;
    } | null;
  }[];
  messages?: ChatMessage[];
  lastMessage?: ChatMessage | null;
  unreadCount?: number | null;
  createdAt: string;
  updatedAt: string;
}
