export type UserRole = 'student' | 'staff' | 'welfare' | 'faculty' | 'security';

export interface DemoUser {
  id: string;
  name: string;
  role: UserRole;
  title: string;
  subtitle: string;
  email: string;
  departmentOrRoom: string;
  departmentCode?: string;
}

export const CATEGORIES = [
  'Wi-Fi/Network',
  'Hostel',
  'Accounts/Fees',
  'Labs',
  'Exams',
  'Mess/Food',
  'Electrical/Maintenance',
  'Library',
  'Transport',
  'Other',
] as const;

export type TicketCategory = (typeof CATEGORIES)[number];

export const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;

export type TicketPriority = (typeof PRIORITIES)[number];

export type SensitivityType =
  | 'none'
  | 'ragging'
  | 'harassment'
  | 'mental_health_distress'
  | 'medical_emergency';

export const OPERATIONAL_TEAMS = [
  'Network & IT Ops',
  'Hostel Maintenance & Warden',
  'Accounts & Finance Office',
  'Lab Systems & Technical Cell',
  'Examination Controller Cell',
  'Mess & Catering Committee',
  'Electrical & Civil Works',
  'Central Library Desk',
  'Campus Transport Office',
  'General Administration',
] as const;

export const WELFARE_TEAMS = [
  'Anti-Ragging Committee',
  'Counsellor',
  'Proctor / Medical Officer',
  'Welfare & Grievance Desk (ICC)',
] as const;

export const ALL_TEAMS = [...OPERATIONAL_TEAMS, ...WELFARE_TEAMS] as const;

export type ReceivingTeam = (typeof ALL_TEAMS)[number];

export type TicketStatus =
  | 'New'
  | 'Assigned'
  | 'In Progress'
  | 'Awaiting Student Confirmation'
  | 'Resolved'
  | 'Reopened'
  | 'Closed';

export type EscalationLevel = 1 | 2 | 3;

export interface ClarifierQA {
  question: string;
  answer: string;
  quickReplies?: string[];
}

export interface AITriageResult {
  category: TicketCategory;
  priority: TicketPriority;
  suggestedTeam: ReceivingTeam;
  nextAction: string;
  summary: string;
  englishTranslation: string;
  handoffDraft: string;
  receivingTeamSteps: string[];
  confidence: number;
  sensitivity: SensitivityType;
  why: string;
  engine: 'gemini' | 'offline';
}

export interface ClarifierCheckResult {
  handoffReady: boolean;
  missingFields: string[];
  nextQuestion: string | null;
  quickReplies: string[];
  languageStyle: 'hinglish' | 'english' | 'hindi';
  sensitivity: SensitivityType;
  engine: 'gemini' | 'offline';
}

export interface ApprovedAssignment {
  category: TicketCategory;
  priority: TicketPriority;
  receivingTeam: ReceivingTeam;
  handoffInstruction: string;
  receivingSteps: string[];
  status: 'Assigned';
  approvedBy: string;
  approvedAt: string;
  routedVia: 'ai_accepted' | 'ai_edited' | 'manual';
}

export interface AuditEntry {
  id: string;
  ticketId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  detail?: string;
  timestamp: string;
}

// === ADD-ON MODULE B, C, D TYPES ===

export type PhotoRelevance = 'match' | 'partial' | 'mismatch';
export type PhotoAISuspicion = 'low' | 'medium' | 'high';

export interface PhotoAICheckResult {
  status: 'ok' | 'unavailable' | 'pending';
  relevance?: PhotoRelevance;
  relevanceReason?: string;
  contentFlags?: {
    explicit: boolean;
    violent: boolean;
    personalDocuments: boolean;
    faces: boolean;
  };
  aiGeneratedSuspicion?: PhotoAISuspicion;
  suspicionCues?: string;
  manipulationCues?: string;
  quality?: 'good' | 'blurry' | 'dark' | 'blurry_and_dark';
  summaryNote: string;
  engine: 'gemini' | 'offline';
}

export interface PhotoSafeSignals {
  hasExif: boolean;
  captureTime?: string;
  devicePresent: boolean;
  capturedLiveCamera: boolean;
  gpsStripped: boolean;
  originalSizeKb: number;
  compressedSizeKb: number;
}

export interface PhotoAttachment {
  id: string;
  fileName: string;
  createdAt: string;
  safeSignals: PhotoSafeSignals;
  aiCheck: PhotoAICheckResult;
  quarantined: boolean;
  quarantineOpenedByWelfare?: boolean;
  senderOverrodeMismatch?: boolean;
}

export type SafetyFrequency = 'once' | 'repeated' | 'ongoing';

export interface SafetyIntakeData {
  locationRoom: string;
  incidentDate: string;
  startTime: string;
  endTime: string;
  approximateTime: boolean;
  frequency: SafetyFrequency;
  witnesses: string;
  safeRightNow: boolean;
  anonymousToAllExceptWelfare: boolean;
  harassmentType?: string;
  urgency?: 'Immediate' | 'High' | 'Standard';
  evidenceChecklist: {
    timeWindowGiven: boolean;
    placeGiven: boolean;
    witnessesNoted: boolean;
    photoOrScreenshot: boolean;
    priorReportsFound: boolean;
  };
  evidenceStrength: 'Needs more details' | 'Some supporting details' | 'Well-supported';
  missingDetails?: string[];
}

export type CCTVStatus =
  | 'Requested'
  | 'Approved'
  | 'Camera verified working'
  | 'Footage secured'
  | 'Handed to committee'
  | 'Auto-expiry scheduled';

export interface CCTVPreservationRecord {
  evidenceId: string;
  room: string;
  date: string;
  windowStart: string;
  windowEnd: string;
  status: CCTVStatus;
  requestedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  securedAt?: string;
  footageHash?: string;
  handedOverAt?: string;
  expiresAt: string;
  extendedByDays?: number;
}

export type SupportAccommodationStatus = 'Requested' | 'Approved' | 'Active' | 'Completed';

export interface SupportAccommodationItem {
  id: string;
  label: string;
  targetRole: 'student' | 'faculty';
  status: SupportAccommodationStatus;
  updatedAt: string;
  updatedBy: string;
}

export type CaseOutcome =
  | 'Substantiated'
  | 'Not substantiated'
  | 'Inconclusive'
  | 'Action under policy'
  | 'Malicious complaint (Committee finding)';

export type WizardCategoryChoice =
  | 'general'
  | 'safety_harassment'
  | 'faculty_staff_concern'
  | 'faculty_facility'
  | 'faculty_student_misconduct'
  | 'faculty_harassment_unfair';

export interface ConcernDraft {
  userId: string;
  flow: WizardCategoryChoice;
  step: number;
  message: string;
  locationRoom?: string;
  incidentDate?: string;
  startTime?: string;
  endTime?: string;
  frequency?: SafetyFrequency;
  witnesses?: string;
  safeRightNow?: boolean;
  accusedStaffId?: string;
  accusedStaffName?: string;
  accusedDepartment?: string;
  wantPhoto?: boolean;
  updatedAt: string;
}

export interface SecurityAlert {
  id: string;
  createdAt: string;
  locationHint: string;
  status: 'Active' | 'Acknowledged' | 'Dispatched';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface TimetableSlot {
  room: string;
  day: string;
  startTime: string;
  endTime: string;
  course: string;
  facultyName: string;
  department: string;
}

export interface Ticket {
  id: string;
  studentId: string;
  studentName: string;
  originalMessage: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  status: TicketStatus;
  category: TicketCategory;
  priority: TicketPriority;
  receivingTeam?: ReceivingTeam;
  sensitivity: SensitivityType;
  welfareRouted: boolean;
  identityRevealedByWelfare?: boolean;
  handoffReady: boolean;
  incompleteInfoSkipped?: boolean;
  clarifierLog: ClarifierQA[];
  aiTriage?: AITriageResult;
  assignment?: ApprovedAssignment;
  staffReply?: string;
  welfareNotes?: string;
  escalationLevel: EscalationLevel;
  reopenReason?: string;
  autoClosedTag?: string;
  intakeChannel: 'portal' | 'walk_in_call';
  loggedByStaffName?: string;
  timeline: AuditEntry[];

  // Additive fields for Modules A, B, C, D
  raisedByRole?: UserRole;
  maskedSenderCode?: string; // e.g., "Faculty #F-4102"
  redactedMessage?: string; // "[name hidden]" version for helpdesk
  revealReason?: string;
  isFacultyConcern?: boolean; // student complaining about faculty/staff
  facultyConcernType?: 'student_about_faculty' | 'faculty_facility' | 'faculty_student_misconduct' | 'faculty_harassment_unfair';
  accusedStaffId?: string;
  accusedStaffName?: string;
  accusedDepartment?: string;
  recusalApplied?: boolean;
  independentReviewerAssigned?: string;
  retaliationLinkedTicketId?: string;
  retaliationWarning?: string;
  allegationSummary?: string;
  allegationSentAt?: string;
  facultyResponse?: string;
  facultyRespondedAt?: string;
  supportAccommodations?: SupportAccommodationItem[];
  outcome?: CaseOutcome;
  outcomeReason?: string;
  outcomeDecidedBy?: string;
  outcomeDecidedAt?: string;
  safetyIntake?: SafetyIntakeData;
  cctvPreservation?: CCTVPreservationRecord;
  photos?: PhotoAttachment[];

  // Additive Offline-First Operation fields
  syncStatus?: 'Pending sync' | 'Synced';
  offlineTriaged?: boolean;
  offlineClientId?: string;
  staffEdited?: boolean;
}

export type OfflineQueueItemType =
  | 'create_ticket'
  | 'clarifier_answer'
  | 'photo_check'
  | 'student_confirmation';

export interface OfflineQueueItem {
  clientId: string;
  type: OfflineQueueItemType;
  ticketId: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'Pending sync' | 'Synced';
  retryCount: number;
  nextRetryAt: number;
  lastError?: string;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export type AIEngineMode = 'gemini' | 'offline';
