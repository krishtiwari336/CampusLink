import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getSimulateNetworkOffline,
  isAppOffline,
  runAITriage,
  runPhotoCheckWithGemini,
  setSimulateNetworkOffline,
} from '../ai/gemini';
import {
  DEMO_USERS,
  createAdditiveSeedTicketsV2,
  createSeedTickets,
} from '../data/seedData';
import { redactIdentifyingPhrases } from '../ai/localEngine';
import type {
  AIEngineMode,
  AITriageResult,
  ApprovedAssignment,
  AuditEntry,
  CCTVPreservationRecord,
  CCTVStatus,
  CaseOutcome,
  ClarifierQA,
  ConcernDraft,
  DemoUser,
  PhotoAttachment,
  ReceivingTeam,
  SafetyIntakeData,
  SecurityAlert,
  SensitivityType,
  SupportAccommodationItem,
  SupportAccommodationStatus,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  ToastItem,
  UserRole,
} from '../types';
import {
  generateDemoHash,
  shiftMinutesHHMM,
  stepUpEscalation,
  stepUpPriority,
} from '../utils/helpers';
import {
  clearOfflineQueue,
  createOfflineClientId,
  enqueueOfflineItem,
  getPendingQueueItems,
  markQueueItemRetry,
  markQueueItemSynced,
} from '../utils/offlineQueueDb';
import { clearAllPhotosFromIndexedDB, getPhotoFromIndexedDB } from '../utils/photoDb';

const STORAGE_TICKETS_KEY = 'campuslink_tickets_v1';
const STORAGE_SCHEMA_VERSION_KEY = 'campuslink_schema_version';
const CURRENT_SCHEMA_VERSION = 2;
const STORAGE_USER_KEY = 'campuslink_current_user_v1';
const STORAGE_THEME_KEY = 'campuslink_theme_v1';
const STORAGE_TOOLTIPS_KEY = 'campuslink_dismissed_tooltips_v1';
const STORAGE_DRAFTS_KEY = 'campuslink_drafts_v2';
const STORAGE_ALERTS_KEY = 'campuslink_security_alerts_v2';

export interface CreateTicketInput {
  studentId: string;
  studentName: string;
  originalMessage: string;
  category: TicketCategory;
  priority: TicketPriority;
  sensitivity: SensitivityType;
  handoffReady: boolean;
  incompleteInfoSkipped?: boolean;
  clarifierLog: ClarifierQA[];
  aiTriage?: AITriageResult;
  intakeChannel?: 'portal' | 'walk_in_call';
  loggedByStaffName?: string;
  receivingTeam?: ReceivingTeam;

  // Additive Module A/B/C/D fields
  raisedByRole?: UserRole;
  isFacultyConcern?: boolean;
  facultyConcernType?: Ticket['facultyConcernType'];
  accusedStaffId?: string;
  accusedStaffName?: string;
  accusedDepartment?: string;
  safetyIntake?: SafetyIntakeData;
  photos?: PhotoAttachment[];
  retaliationLinkedTicketId?: string;
  cctvPreservation?: CCTVPreservationRecord;
  supportAccommodations?: SupportAccommodationItem[];

  // Offline-first fields
  offlineClientId?: string;
}

interface CampusContextValue {
  users: DemoUser[];
  currentUser: DemoUser | null;
  loginAs: (userId: string) => void;
  logout: () => void;
  tickets: Ticket[];
  createTicket: (input: CreateTicketInput) => Ticket;
  appendClarifierToTicket: (ticketId: string, qa: ClarifierQA) => void;
  approveAssignment: (
    ticketId: string,
    payload: {
      category: TicketCategory;
      priority: TicketPriority;
      receivingTeam: ReceivingTeam;
      handoffInstruction: string;
      receivingSteps: string[];
      routedVia: ApprovedAssignment['routedVia'];
      staffReply?: string;
    }
  ) => void;
  updateTicketStatus: (ticketId: string, status: TicketStatus, staffReply?: string) => void;
  verifyStudentConfirmation: (ticketId: string, resolved: boolean, reason?: string) => void;
  revealWelfareIdentity: (ticketId: string, reason?: string) => void;
  saveWelfareNotes: (ticketId: string, notes: string) => void;
  simulate48HoursPassed: () => number;
  resetAllData: () => void;
  aiEngineMode: AIEngineMode;
  setAiEngineMode: (mode: AIEngineMode) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  dismissedTooltips: Record<UserRole, boolean>;
  dismissTooltip: (role: UserRole) => void;
  toasts: ToastItem[];
  addToast: (type: ToastItem['type'], message: string) => void;
  removeToast: (id: string) => void;
  selectedTicketId: string | null;
  setSelectedTicketId: (id: string | null) => void;

  // Additive Module A/B/C/D methods
  drafts: Record<string, ConcernDraft>;
  saveDraft: (draft: ConcernDraft) => void;
  clearDraft: (userId: string) => void;
  securityAlerts: SecurityAlert[];
  triggerSecurityAlert: (locationHint: string) => SecurityAlert;
  acknowledgeSecurityAlert: (alertId: string, status: 'Acknowledged' | 'Dispatched') => void;
  flagRetaliationConcern: (originalTicketId: string, reason: string) => Ticket | null;
  sendAllegationSummary: (ticketId: string, summary: string) => void;
  submitFacultyResponse: (ticketId: string, responseText: string) => void;
  toggleSupportAccommodation: (
    ticketId: string,
    label: string,
    targetRole: 'student' | 'faculty'
  ) => void;
  updateSupportStatus: (
    ticketId: string,
    itemId: string,
    status: SupportAccommodationStatus
  ) => void;
  recordCommitteeOutcome: (ticketId: string, outcome: CaseOutcome, reason?: string) => void;
  requestCCTVPreservation: (
    ticketId: string,
    room: string,
    date: string,
    startTime: string,
    endTime: string
  ) => void;
  updateCCTVStatus: (ticketId: string, nextStatus: CCTVStatus, actorName?: string) => void;
  extendCCTVRetention: (ticketId: string, extraDays: number) => void;
  openQuarantinedPhoto: (ticketId: string, photoId: string) => void;
  replacePhotoOnTicket: (ticketId: string, oldPhotoId: string, replacement: PhotoAttachment) => void;
  canDepartmentStaffViewTicket: (ticket: Ticket, staffDepartment?: string) => boolean;
  detectRetaliationContext: (ticket: Ticket) => Ticket | null;
  detectSafetyPatternMatches: (ticket: Ticket) => Ticket[];

  // Offline-first controls
  isOnline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: (enabled: boolean) => void;
  pendingSyncCount: number;
  syncNow: (ignoreBackoff?: boolean) => Promise<number>;
  markTicketStaffEdited: (ticketId: string) => void;
}

const CampusContext = createContext<CampusContextValue | null>(null);

export function mergeOnlineTriageRespectingStaffEdits(
  ticket: Ticket,
  freshTriage: AITriageResult
): Ticket {
  const now = new Date().toISOString();
  const hasStaffEdits = Boolean(ticket.staffEdited || ticket.assignment);
  return {
    ...ticket,
    aiTriage: freshTriage,
    offlineTriaged: false,
    syncStatus: 'Synced',
    updatedAt: now,
    category: hasStaffEdits ? ticket.category : freshTriage.category,
    priority:
      hasStaffEdits || ticket.welfareRouted || ticket.sensitivity !== 'none'
        ? ticket.priority
        : freshTriage.priority,
    receivingTeam:
      hasStaffEdits || ticket.welfareRouted ? ticket.receivingTeam : freshTriage.suggestedTeam,
    timeline: [
      ...ticket.timeline,
      {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ticketId: ticket.id,
        actorName: 'CampusLink Sync',
        actorRole: 'system',
        action: hasStaffEdits
          ? `Synced & re-checked (${freshTriage.engine === 'gemini' ? 'Gemini' : 'Online'}) — preserved staff edits`
          : `Synced & re-triaged online (${freshTriage.engine === 'gemini' ? 'Gemini' : 'Rule engine'})`,
        timestamp: now,
      },
    ],
  };
}

export function migrateAndLoadTickets(): Ticket[] {
  let existing: Ticket[] = [];
  let hadSavedData = false;

  try {
    const raw = localStorage.getItem(STORAGE_TICKETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        existing = parsed as Ticket[];
        hadSavedData = true;
      }
    }
  } catch {
    existing = [];
  }

  let savedVersion = 1;
  try {
    const vRaw = localStorage.getItem(STORAGE_SCHEMA_VERSION_KEY);
    if (vRaw) {
      savedVersion = parseInt(vRaw, 10) || 1;
    }
  } catch {
    savedVersion = 1;
  }

  if (!hadSavedData) {
    const initial = [...createAdditiveSeedTicketsV2(), ...createSeedTickets()];
    try {
      localStorage.setItem(STORAGE_TICKETS_KEY, JSON.stringify(initial));
      localStorage.setItem(STORAGE_SCHEMA_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
    } catch {
      // ignore quota
    }
    return initial;
  }

  // Non-destructive migration from v1 -> v2: keep EVERY existing ticket unchanged,
  // and append additive v2 seed tickets only if their IDs are not already present.
  if (savedVersion < CURRENT_SCHEMA_VERSION) {
    const existingIds = new Set(existing.map((t) => t.id));
    const v2Extras = createAdditiveSeedTicketsV2().filter((t) => !existingIds.has(t.id));
    const migrated = [...v2Extras, ...existing].map((t) => ({
      ...t,
      raisedByRole: t.raisedByRole ?? 'student',
      photos: t.photos ?? [],
    }));
    try {
      localStorage.setItem(STORAGE_TICKETS_KEY, JSON.stringify(migrated));
      localStorage.setItem(STORAGE_SCHEMA_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
    } catch {
      // ignore
    }
    return migrated;
  }

  return existing;
}

function loadInitialUser(): DemoUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    if (raw) {
      const found = DEMO_USERS.find((u) => u.id === raw);
      if (found) return found;
    }
  } catch {
    // ignore
  }
  return null;
}

function loadInitialTheme(): 'dark' | 'light' {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // ignore
  }
  return 'dark';
}

function loadDismissedTooltips(): Record<UserRole, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_TOOLTIPS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<UserRole, boolean>>;
      return {
        student: Boolean(parsed.student),
        staff: Boolean(parsed.staff),
        welfare: Boolean(parsed.welfare),
        faculty: Boolean(parsed.faculty),
        security: Boolean(parsed.security),
      };
    }
  } catch {
    // ignore
  }
  return { student: false, staff: false, welfare: false, faculty: false, security: false };
}

function loadInitialDrafts(): Record<string, ConcernDraft> {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFTS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, ConcernDraft>;
  } catch {
    // ignore
  }
  return {};
}

function loadInitialAlerts(): SecurityAlert[] {
  try {
    const raw = localStorage.getItem(STORAGE_ALERTS_KEY);
    if (raw) return JSON.parse(raw) as SecurityAlert[];
  } catch {
    // ignore
  }
  return [];
}

export function CampusProvider({ children }: { children: React.ReactNode }) {
  const [tickets, setTickets] = useState<Ticket[]>(migrateAndLoadTickets);
  const [currentUser, setCurrentUser] = useState<DemoUser | null>(loadInitialUser);
  const [theme, setTheme] = useState<'dark' | 'light'>(loadInitialTheme);
  const [aiEngineMode, setAiEngineMode] = useState<AIEngineMode>('gemini');
  const [dismissedTooltips, setDismissedTooltips] = useState<Record<UserRole, boolean>>(
    loadDismissedTooltips
  );
  const [drafts, setDrafts] = useState<Record<string, ConcernDraft>>(loadInitialDrafts);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlert[]>(loadInitialAlerts);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOfflineState] = useState<boolean>(() =>
    getSimulateNetworkOffline()
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  const isOnline = browserOnline && !simulateOffline;
  const ticketsRef = useRef<Ticket[]>(tickets);
  const isOnlineRef = useRef<boolean>(isOnline);
  const syncInProgressRef = useRef<boolean>(false);

  useEffect(() => {
    ticketsRef.current = tickets;
  }, [tickets]);

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TICKETS_KEY, JSON.stringify(tickets));
      localStorage.setItem(STORAGE_SCHEMA_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
    } catch {
      // ignore
    }
  }, [tickets]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(STORAGE_USER_KEY, currentUser.id);
      } else {
        localStorage.removeItem(STORAGE_USER_KEY);
      }
    } catch {
      // ignore
    }
  }, [currentUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRAFTS_KEY, JSON.stringify(drafts));
    } catch {
      // ignore
    }
  }, [drafts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ALERTS_KEY, JSON.stringify(securityAlerts));
    } catch {
      // ignore
    }
  }, [securityAlerts]);

  const refreshHealth = useCallback(() => {
    if (isAppOffline()) {
      setAiEngineMode('offline');
      return;
    }
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { geminiConfigured?: boolean }) => {
        setAiEngineMode(d?.geminiConfigured ? 'gemini' : 'offline');
      })
      .catch(() => {
        setAiEngineMode('offline');
      });
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastItem['type'], message: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        removeToast(id);
      }, 4200);
    },
    [removeToast]
  );

  const refreshPendingCount = useCallback(async () => {
    const pending = await getPendingQueueItems();
    setPendingSyncCount(pending.length);
  }, []);

  useEffect(() => {
    void refreshPendingCount();
  }, [refreshPendingCount]);

  const syncNow = useCallback(
    async (ignoreBackoff = false): Promise<number> => {
      if (syncInProgressRef.current) return 0;
      if (!isOnlineRef.current || isAppOffline()) return 0;

      const pending = await getPendingQueueItems();
      if (pending.length === 0) {
        setPendingSyncCount(0);
        return 0;
      }

      syncInProgressRef.current = true;
      let syncedCount = 0;

      try {
        const nowMs = Date.now();
        for (const item of pending) {
          if (!isOnlineRef.current || isAppOffline()) break;
          if (!ignoreBackoff && item.nextRetryAt > nowMs) continue;

          try {
            if (item.type === 'create_ticket' || item.type === 'clarifier_answer') {
              const target = ticketsRef.current.find((t) => t.id === item.ticketId);
              if (target) {
                const freshTriage = await runAITriage(
                  target.originalMessage,
                  target.clarifierLog
                );
                setAiEngineMode(freshTriage.engine);
                setTickets((prev) =>
                  prev.map((tk) =>
                    tk.id === target.id
                      ? mergeOnlineTriageRespectingStaffEdits(tk, freshTriage)
                      : tk
                  )
                );
              }
            } else if (item.type === 'photo_check') {
              const photoId = String(item.payload.photoId || '');
              const target = ticketsRef.current.find((t) => t.id === item.ticketId);
              const targetPhoto = target?.photos?.find((p) => p.id === photoId);
              if (target && targetPhoto) {
                const dataUrl = await getPhotoFromIndexedDB(photoId);
                if (dataUrl) {
                  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
                  const result = await runPhotoCheckWithGemini(
                    base64,
                    'image/jpeg',
                    target.originalMessage
                  );
                  const explicitOrViolent = Boolean(
                    result.contentFlags?.explicit || result.contentFlags?.violent
                  );
                  setTickets((prev) =>
                    prev.map((tk) => {
                      if (tk.id !== target.id) return tk;
                      return {
                        ...tk,
                        photos: (tk.photos ?? []).map((p) =>
                          p.id === photoId
                            ? {
                                ...p,
                                aiCheck: result,
                                quarantined: p.quarantined || explicitOrViolent,
                              }
                            : p
                        ),
                      };
                    })
                  );
                }
              }
            } else if (item.type === 'student_confirmation') {
              setTickets((prev) =>
                prev.map((tk) =>
                  tk.id === item.ticketId ? { ...tk, syncStatus: 'Synced' } : tk
                )
              );
            }

            await markQueueItemSynced(item.clientId);
            syncedCount += 1;
          } catch (err) {
            await markQueueItemRetry(
              item.clientId,
              err instanceof Error ? err.message : 'SYNC_FAILED'
            );
          }
        }

        const remaining = await getPendingQueueItems();
        setPendingSyncCount(remaining.length);

        if (syncedCount > 0) {
          addToast(
            'success',
            `Synced ${syncedCount} offline item${syncedCount > 1 ? 's' : ''} and re-checked AI triage.`
          );
        }
      } finally {
        syncInProgressRef.current = false;
      }

      return syncedCount;
    },
    [addToast]
  );

  const setSimulateOffline = useCallback(
    (enabled: boolean) => {
      setSimulateNetworkOffline(enabled);
      setSimulateOfflineState(enabled);
      const nextOnline =
        (typeof navigator !== 'undefined' ? navigator.onLine : true) && !enabled;
      isOnlineRef.current = nextOnline;
      if (enabled) {
        setAiEngineMode('offline');
        addToast('warning', 'Simulate offline enabled — submissions queue in IndexedDB.');
      } else {
        refreshHealth();
        addToast('info', 'Back online — checking queued items for auto-sync.');
        window.setTimeout(() => {
          void syncNow(true);
        }, 120);
      }
    },
    [addToast, refreshHealth, syncNow]
  );

  // Listen to browser online/offline events + 30s auto-sync interval
  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      isOnlineRef.current = !getSimulateNetworkOffline();
      refreshHealth();
      if (!getSimulateNetworkOffline()) {
        void syncNow(true);
      }
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      isOnlineRef.current = false;
      setAiEngineMode('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshHealth, syncNow]);

  useEffect(() => {
    if (!isOnline) return;
    const timer = window.setInterval(() => {
      void syncNow(false);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [isOnline, syncNow]);

  const loginAs = useCallback((userId: string) => {
    const found = DEMO_USERS.find((u) => u.id === userId) ?? null;
    setCurrentUser(found);
    setSelectedTicketId(null);
  }, []);

  const logout = useCallback(() => {
    setCurrentUser(null);
    setSelectedTicketId(null);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const dismissTooltip = useCallback((role: UserRole) => {
    setDismissedTooltips((prev) => {
      const next = { ...prev, [role]: true };
      try {
        localStorage.setItem(STORAGE_TOOLTIPS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const saveDraft = useCallback(
    (draft: ConcernDraft) => {
      setDrafts((prev) => ({ ...prev, [draft.userId]: draft }));
      addToast('info', 'Draft saved locally.');
    },
    [addToast]
  );

  const clearDraft = useCallback((userId: string) => {
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[userId];
      return copy;
    });
  }, []);

  const nextTicketId = useCallback((current: Ticket[]): string => {
    const maxNum = current.reduce((max, t) => {
      const m = t.id.match(/CL-(\d+)/);
      const val = m ? parseInt(m[1], 10) : 2040;
      return Math.max(max, val);
    }, 2051);
    return `CL-${maxNum + 1}`;
  }, []);

  const createTicket = useCallback(
    (input: CreateTicketInput): Ticket => {
      // Idempotency guard: if an offline retry supplies the same offlineClientId, return existing ticket
      if (input.offlineClientId) {
        const duplicate = ticketsRef.current.find(
          (t) => t.offlineClientId === input.offlineClientId
        );
        if (duplicate) return duplicate;
      }

      const currentlyOffline = !isOnlineRef.current || isAppOffline();
      const clientId = input.offlineClientId || createOfflineClientId('req');
      const now = new Date().toISOString();
      const id = nextTicketId(tickets);
      const isFacultyAuthor = input.raisedByRole === 'faculty';
      const isStudentAboutFaculty = Boolean(input.isFacultyConcern && input.facultyConcernType === 'student_about_faculty');
      const isSafetyFlow = Boolean(input.safetyIntake);
      const isSensitive = input.sensitivity !== 'none' || isStudentAboutFaculty || isSafetyFlow;

      let welfareTeam: ReceivingTeam | undefined = input.receivingTeam;
      if (isSensitive && !welfareTeam) {
        if (input.sensitivity === 'medical_emergency') welfareTeam = 'Proctor / Medical Officer';
        else if (input.sensitivity === 'mental_health_distress') welfareTeam = 'Counsellor';
        else if (isSafetyFlow || isStudentAboutFaculty) welfareTeam = 'Welfare & Grievance Desk (ICC)';
        else welfareTeam = 'Anti-Ragging Committee';
      }

      const maskedSenderCode = isFacultyAuthor
        ? `Faculty #F-${(4100 + tickets.length).toString().slice(-4)}`
        : undefined;
      const redactedMessage = isFacultyAuthor
        ? redactIdentifyingPhrases(input.originalMessage)
        : undefined;

      const recusalApplied = isStudentAboutFaculty && Boolean(input.accusedDepartment);
      const independentReviewerAssigned = recusalApplied
        ? `Dr. Rao (ICC · Non-${input.accusedDepartment} Independent Reviewer)`
        : undefined;

      // Retaliation Shield auto-link: if a faculty raises a concern mentioning a student who previously complained about them
      let retaliationLinkedTicketId = input.retaliationLinkedTicketId;
      let retaliationWarning: string | undefined;
      if (isFacultyAuthor && input.facultyConcernType === 'faculty_student_misconduct') {
        const priorStudentCase = tickets.find(
          (t) =>
            t.isFacultyConcern &&
            t.accusedStaffId === input.studentId &&
            input.originalMessage.toLowerCase().includes(t.studentName.toLowerCase())
        );
        if (priorStudentCase) {
          retaliationLinkedTicketId = priorStudentCase.id;
          retaliationWarning =
            'Context: this student has a related prior case, review independently';
        }
      }

      const initialAudit: AuditEntry = {
        id: `aud-${Date.now()}`,
        ticketId: id,
        actorName: isSensitive
          ? 'System Shield'
          : isFacultyAuthor
          ? maskedSenderCode || 'Faculty'
          : input.loggedByStaffName || input.studentName,
        actorRole: isSensitive ? 'system' : input.intakeChannel === 'walk_in_call' ? 'staff' : input.raisedByRole || 'student',
        action: isStudentAboutFaculty
          ? `Faculty/staff concern routed exclusively to Welfare & Grievance Desk (ICC)${
              recusalApplied ? ` · Recusal applied (${input.accusedDepartment})` : ''
            }`
          : isSafetyFlow
          ? 'Women Safety / Harassment report routed confidentially to Welfare & Grievance Desk (ICC)'
          : isFacultyAuthor
          ? `Faculty concern logged with masked identity (${maskedSenderCode}) and redacted helpdesk view`
          : isSensitive
          ? `Sensitive case detected (${input.sensitivity.replace(/_/g, ' ')}) · Identity masked · Routed directly to Welfare Desk`
          : input.intakeChannel === 'walk_in_call'
          ? `Logged walk-in/call request for ${input.studentName}`
          : input.incompleteInfoSkipped
          ? 'Submitted request (Incomplete info skipped)'
          : 'Submitted request (Handoff-ready)',
        timestamp: now,
      };

      const hasQuarantinedPhoto = Boolean(input.photos?.some((p) => p.quarantined));
      const extraAudits: AuditEntry[] = [];
      if (hasQuarantinedPhoto) {
        extraAudits.push({
          id: `aud-${Date.now()}-q`,
          ticketId: id,
          actorName: 'System Evidence Shield',
          actorRole: 'system',
          action: 'Photo flagged and quarantined as restricted evidence (preserved for Welfare Desk)',
          timestamp: now,
        });
      }

      if (currentlyOffline) {
        extraAudits.push({
          id: `aud-${Date.now()}-off`,
          ticketId: id,
          actorName: 'Offline Queue (IndexedDB)',
          actorRole: 'system',
          action: 'Triaged offline, re-check when online',
          detail: `Client ID: ${clientId}`,
          timestamp: now,
        });
      }

      const newTicket: Ticket = {
        id,
        studentId: input.studentId,
        studentName: input.studentName,
        originalMessage: input.originalMessage,
        createdAt: now,
        updatedAt: now,
        status: 'New',
        category: input.category,
        priority: isSensitive && input.sensitivity !== 'none' ? 'Critical' : input.priority,
        receivingTeam: welfareTeam,
        sensitivity: input.sensitivity,
        welfareRouted: isSensitive,
        identityRevealedByWelfare: false,
        handoffReady: input.handoffReady,
        incompleteInfoSkipped: input.incompleteInfoSkipped,
        clarifierLog: input.clarifierLog,
        aiTriage: input.aiTriage,
        escalationLevel: 1,
        intakeChannel: input.intakeChannel ?? 'portal',
        loggedByStaffName: input.loggedByStaffName,
        raisedByRole: input.raisedByRole ?? 'student',
        maskedSenderCode,
        redactedMessage,
        isFacultyConcern: input.isFacultyConcern,
        facultyConcernType: input.facultyConcernType,
        accusedStaffId: input.accusedStaffId,
        accusedStaffName: input.accusedStaffName,
        accusedDepartment: input.accusedDepartment,
        recusalApplied,
        independentReviewerAssigned,
        retaliationLinkedTicketId,
        retaliationWarning,
        safetyIntake: input.safetyIntake,
        cctvPreservation: input.cctvPreservation,
        supportAccommodations: input.supportAccommodations,
        photos: input.photos ?? [],
        timeline: [initialAudit, ...extraAudits],
        syncStatus: currentlyOffline ? 'Pending sync' : 'Synced',
        offlineTriaged: currentlyOffline,
        offlineClientId: clientId,
      };

      setTickets((prev) => [newTicket, ...prev]);

      if (currentlyOffline) {
        void (async () => {
          await enqueueOfflineItem({
            clientId,
            type: 'create_ticket',
            ticketId: id,
            payload: { category: newTicket.category, priority: newTicket.priority },
          });
          for (const ph of newTicket.photos ?? []) {
            if (ph.aiCheck.status === 'pending') {
              await enqueueOfflineItem({
                clientId: `pchk-${ph.id}`,
                type: 'photo_check',
                ticketId: id,
                payload: { photoId: ph.id },
              });
            }
          }
          await refreshPendingCount();
        })();
        addToast('warning', 'Saved. Internet aate hi apne aap bhej denge.');
      }

      return newTicket;
    },
    [addToast, nextTicketId, refreshPendingCount, tickets]
  );

  const appendClarifierToTicket = useCallback(
    (ticketId: string, qa: ClarifierQA) => {
      const now = new Date().toISOString();
      const currentlyOffline = !isOnlineRef.current || isAppOffline();
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                updatedAt: now,
                syncStatus: currentlyOffline ? 'Pending sync' : t.syncStatus,
                clarifierLog: [...t.clarifierLog, qa],
                timeline: [
                  ...t.timeline,
                  {
                    id: `aud-${Date.now()}`,
                    ticketId,
                    actorName: t.studentName,
                    actorRole: t.raisedByRole ?? 'student',
                    action: 'Provided optional follow-up detail',
                    detail: `${qa.question} -> ${qa.answer}`,
                    timestamp: now,
                  },
                ],
              }
            : t
        )
      );
      if (currentlyOffline) {
        void enqueueOfflineItem({
          clientId: createOfflineClientId('clr'),
          type: 'clarifier_answer',
          ticketId,
          payload: { question: qa.question, answer: qa.answer },
        }).then(() => refreshPendingCount());
        addToast('warning', 'Saved. Internet aate hi apne aap bhej denge.');
      }
    },
    [addToast, refreshPendingCount]
  );

  const approveAssignment = useCallback(
    (
      ticketId: string,
      payload: {
        category: TicketCategory;
        priority: TicketPriority;
        receivingTeam: ReceivingTeam;
        handoffInstruction: string;
        receivingSteps: string[];
        routedVia: ApprovedAssignment['routedVia'];
        staffReply?: string;
      }
    ) => {
      const now = new Date().toISOString();
      const approverName = currentUser?.name ?? 'Meghna';
      const assignment: ApprovedAssignment = {
        category: payload.category,
        priority: payload.priority,
        receivingTeam: payload.receivingTeam,
        handoffInstruction: payload.handoffInstruction,
        receivingSteps: payload.receivingSteps,
        status: 'Assigned',
        approvedBy: approverName,
        approvedAt: now,
        routedVia: payload.routedVia,
      };

      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            updatedAt: now,
            status: 'Assigned',
            category: payload.category,
            priority: payload.priority,
            receivingTeam: payload.receivingTeam,
            assignment,
            staffEdited: true,
            staffReply: payload.staffReply ?? t.staffReply,
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: approverName,
                actorRole: currentUser?.role ?? 'staff',
                action: `Approved routing (${payload.routedVia === 'manual' ? 'Manual' : 'AI-assisted'}) to ${payload.receivingTeam}`,
                detail: `Priority: ${payload.priority} · Category: ${payload.category}`,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('success', `Ticket ${ticketId} assigned to ${payload.receivingTeam}`);
    },
    [addToast, currentUser]
  );

  const markTicketStaffEdited = useCallback((ticketId: string) => {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId && !t.staffEdited ? { ...t, staffEdited: true } : t))
    );
  }, []);

  const updateTicketStatus = useCallback(
    (ticketId: string, status: TicketStatus, staffReply?: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Helpdesk Staff';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          const nextStatus: TicketStatus =
            status === 'Resolved' ? 'Awaiting Student Confirmation' : status;
          return {
            ...t,
            updatedAt: now,
            resolvedAt: status === 'Resolved' ? now : t.resolvedAt,
            status: nextStatus,
            staffReply: staffReply !== undefined ? staffReply : t.staffReply,
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: currentUser?.role ?? 'staff',
                action:
                  status === 'Resolved'
                    ? 'Marked Resolved · Awaiting student confirmation'
                    : `Updated status to ${nextStatus}`,
                detail: staffReply,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast(
        'info',
        status === 'Resolved'
          ? `${ticketId} marked resolved — confirmation requested`
          : `${ticketId} updated to ${status}`
      );
    },
    [addToast, currentUser]
  );

  const verifyStudentConfirmation = useCallback(
    (ticketId: string, resolved: boolean, reason?: string) => {
      const now = new Date().toISOString();
      const currentlyOffline = !isOnlineRef.current || isAppOffline();
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          if (resolved) {
            return {
              ...t,
              updatedAt: now,
              status: 'Closed',
              syncStatus: currentlyOffline ? 'Pending sync' : t.syncStatus,
              reopenReason: undefined,
              timeline: [
                ...t.timeline,
                {
                  id: `aud-${Date.now()}`,
                  ticketId,
                  actorName: t.studentName,
                  actorRole: 'student',
                  action: 'Confirmed resolved ("Haan, theek ho gaya")',
                  timestamp: now,
                },
              ],
            };
          }

          const nextEsc = stepUpEscalation(t.escalationLevel);
          const nextPri = stepUpPriority(t.priority);
          return {
            ...t,
            updatedAt: now,
            status: 'Reopened',
            syncStatus: currentlyOffline ? 'Pending sync' : t.syncStatus,
            escalationLevel: nextEsc,
            priority: nextPri,
            reopenReason: reason?.trim() || 'Student reported issue still persists.',
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: t.studentName,
                actorRole: 'student',
                action: `Reopened & escalated to L${nextEsc} (Priority -> ${nextPri})`,
                detail: reason?.trim() || 'Issue still persists after resolution.',
                timestamp: now,
              },
            ],
          };
        })
      );

      if (currentlyOffline) {
        void enqueueOfflineItem({
          clientId: createOfflineClientId('cfm'),
          type: 'student_confirmation',
          ticketId,
          payload: { resolved, reason: reason?.trim() || '' },
        }).then(() => refreshPendingCount());
        addToast('warning', 'Saved. Internet aate hi apne aap bhej denge.');
        return;
      }

      if (resolved) {
        addToast('success', `Ticket ${ticketId} confirmed & closed.`);
      } else {
        addToast('warning', `Ticket ${ticketId} reopened & escalated to next level!`);
      }
    },
    [addToast, refreshPendingCount]
  );

  const revealWelfareIdentity = useCallback(
    (ticketId: string, reason?: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            identityRevealedByWelfare: true,
            revealReason: reason?.trim() || t.revealReason,
            updatedAt: now,
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: 'welfare',
                action: 'Revealed masked sender identity (Audit logged)',
                detail: reason?.trim() ? `Reason: ${reason.trim()}` : undefined,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('warning', `Identity revealed for ${ticketId}. Audit entry recorded.`);
    },
    [addToast, currentUser]
  );

  const saveWelfareNotes = useCallback(
    (ticketId: string, notes: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            welfareNotes: notes,
            updatedAt: now,
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: 'welfare',
                action: 'Updated private Welfare Desk case notes',
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('success', 'Private Welfare notes saved.');
    },
    [addToast, currentUser]
  );

  // === MODULE B/C/D STORE ACTIONS ===

  const triggerSecurityAlert = useCallback(
    (locationHint: string): SecurityAlert => {
      const alert: SecurityAlert = {
        id: `SEC-${Date.now().toString().slice(-4)}`,
        createdAt: new Date().toISOString(),
        locationHint: locationHint.trim() || 'Campus location (reporter tapped I need help now)',
        status: 'Active',
      };
      setSecurityAlerts((prev) => [alert, ...prev]);
      addToast('error', `Campus Security alerted (${alert.id}).`);
      return alert;
    },
    [addToast]
  );

  const acknowledgeSecurityAlert = useCallback(
    (alertId: string, status: 'Acknowledged' | 'Dispatched') => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Mr. Singh';
      setSecurityAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? { ...a, status, acknowledgedBy: actor, acknowledgedAt: now }
            : a
        )
      );
      addToast('info', `Security alert ${alertId} marked ${status}.`);
    },
    [addToast, currentUser]
  );

  const flagRetaliationConcern = useCallback(
    (originalTicketId: string, reason: string): Ticket | null => {
      const orig = tickets.find((t) => t.id === originalTicketId);
      if (!orig) return null;
      const now = new Date().toISOString();
      const nextEsc = stepUpEscalation(orig.escalationLevel);
      const nextPri = stepUpPriority(orig.priority);

      setTickets((prev) =>
        prev.map((t) =>
          t.id === originalTicketId
            ? {
                ...t,
                updatedAt: now,
                welfareRouted: true,
                receivingTeam: 'Welfare & Grievance Desk (ICC)',
                escalationLevel: nextEsc,
                priority: nextPri,
                retaliationWarning: `Student raised Retaliation Concern: ${reason}`,
                timeline: [
                  ...t.timeline,
                  {
                    id: `aud-${Date.now()}`,
                    ticketId: originalTicketId,
                    actorName: t.studentName,
                    actorRole: 'student',
                    action: `Retaliation concern raised · Escalated to L${nextEsc} & routed to Welfare & Grievance Desk`,
                    detail: reason,
                    timestamp: now,
                  },
                ],
              }
            : t
        )
      );

      addToast('warning', `Retaliation concern linked to ${originalTicketId} and escalated to L${nextEsc}.`);
      return orig;
    },
    [addToast, tickets]
  );

  const sendAllegationSummary = useCallback(
    (ticketId: string, summary: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                allegationSummary: summary,
                allegationSentAt: now,
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: `aud-${Date.now()}`,
                    ticketId,
                    actorName: actor,
                    actorRole: 'welfare',
                    action: 'Sent anonymized Allegation Summary to faculty for Right-to-Respond',
                    timestamp: now,
                  },
                ],
              }
            : t
        )
      );
      addToast('info', 'Anonymized Allegation Summary sent to faculty member.');
    },
    [addToast, currentUser]
  );

  const submitFacultyResponse = useCallback(
    (ticketId: string, responseText: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Faculty';
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                facultyResponse: responseText,
                facultyRespondedAt: now,
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: `aud-${Date.now()}`,
                    ticketId,
                    actorName: actor,
                    actorRole: 'faculty',
                    action: 'Submitted Right-to-Respond written statement',
                    timestamp: now,
                  },
                ],
              }
            : t
        )
      );
      addToast('success', 'Your statement has been submitted to the Welfare & Grievance Desk.');
    },
    [addToast, currentUser]
  );

  const toggleSupportAccommodation = useCallback(
    (ticketId: string, label: string, targetRole: 'student' | 'faculty') => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          const existing = t.supportAccommodations ?? [];
          const found = existing.find((s) => s.label === label && s.targetRole === targetRole);
          let nextList: SupportAccommodationItem[];
          let auditAction: string;
          if (found) {
            nextList = existing.filter((s) => s.id !== found.id);
            auditAction = `Removed accommodation: ${label}`;
          } else {
            nextList = [
              ...existing,
              {
                id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                label,
                targetRole,
                status: 'Approved',
                updatedAt: now,
                updatedBy: actor,
              },
            ];
            auditAction = `Added confidential support (${targetRole}): ${label}`;
          }
          return {
            ...t,
            supportAccommodations: nextList,
            updatedAt: now,
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: currentUser?.role ?? 'welfare',
                action: auditAction,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('success', `Support checklist updated (${label}).`);
    },
    [addToast, currentUser]
  );

  const updateSupportStatus = useCallback(
    (ticketId: string, itemId: string, status: SupportAccommodationStatus) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            supportAccommodations: (t.supportAccommodations ?? []).map((item) =>
              item.id === itemId ? { ...item, status, updatedAt: now, updatedBy: actor } : item
            ),
            updatedAt: now,
          };
        })
      );
    },
    [currentUser]
  );

  const recordCommitteeOutcome = useCallback(
    (ticketId: string, outcome: CaseOutcome, reason?: string) => {
      if (outcome === 'Malicious complaint (Committee finding)' && (!reason || reason.trim().length < 8)) {
        addToast('error', 'A written committee reason is mandatory for this finding.');
        return;
      }
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                outcome,
                outcomeReason: reason?.trim() || undefined,
                outcomeDecidedBy: actor,
                outcomeDecidedAt: now,
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: `aud-${Date.now()}`,
                    ticketId,
                    actorName: actor,
                    actorRole: 'welfare',
                    action: `Committee outcome recorded: ${outcome}`,
                    detail: reason?.trim() || undefined,
                    timestamp: now,
                  },
                ],
              }
            : t
        )
      );
      addToast('success', `Outcome recorded: ${outcome}`);
    },
    [addToast, currentUser]
  );

  const requestCCTVPreservation = useCallback(
    (ticketId: string, room: string, date: string, startTime: string, endTime: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      const wStart = shiftMinutesHHMM(startTime || '18:00', -15);
      const wEnd = shiftMinutesHHMM(endTime || startTime || '18:30', 15);
      const cleanRoom = room.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'CAMPUS';
      const evidenceId = `CCTV-${cleanRoom}-${Math.floor(100 + Math.random() * 899)}`;
      const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

      const record: CCTVPreservationRecord = {
        evidenceId,
        room,
        date,
        windowStart: wStart,
        windowEnd: wEnd,
        status: 'Requested',
        requestedAt: now,
        expiresAt,
      };

      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                cctvPreservation: record,
                updatedAt: now,
                timeline: [
                  ...t.timeline,
                  {
                    id: `aud-${Date.now()}`,
                    ticketId,
                    actorName: actor,
                    actorRole: 'welfare',
                    action: `Requested CCTV preservation ${evidenceId} for ${room} (${wStart}–${wEnd})`,
                    timestamp: now,
                  },
                ],
              }
            : t
        )
      );
      addToast('info', `CCTV preservation ${evidenceId} requested (${wStart}–${wEnd}).`);
    },
    [addToast, currentUser]
  );

  const updateCCTVStatus = useCallback(
    (ticketId: string, nextStatus: CCTVStatus, actorName?: string) => {
      const now = new Date().toISOString();
      const actor = actorName || currentUser?.name || 'System';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId || !t.cctvPreservation) return t;
          const prevRec = t.cctvPreservation;
          const updatedRec: CCTVPreservationRecord = {
            ...prevRec,
            status: nextStatus,
            approvedAt: nextStatus === 'Approved' ? now : prevRec.approvedAt,
            approvedBy: nextStatus === 'Approved' ? actor : prevRec.approvedBy,
            verifiedAt: nextStatus === 'Camera verified working' ? now : prevRec.verifiedAt,
            verifiedBy: nextStatus === 'Camera verified working' ? actor : prevRec.verifiedBy,
            securedAt: nextStatus === 'Footage secured' ? now : prevRec.securedAt,
            footageHash:
              nextStatus === 'Footage secured'
                ? prevRec.footageHash || generateDemoHash(`${prevRec.evidenceId}-${now}`)
                : prevRec.footageHash,
            handedOverAt: nextStatus === 'Handed to committee' ? now : prevRec.handedOverAt,
          };
          return {
            ...t,
            cctvPreservation: updatedRec,
            updatedAt: now,
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: currentUser?.role ?? 'security',
                action: `CCTV ${prevRec.evidenceId} status -> ${nextStatus}`,
                detail: updatedRec.footageHash ? `Hash: ${updatedRec.footageHash}` : undefined,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('success', `CCTV status updated: ${nextStatus}`);
    },
    [addToast, currentUser]
  );

  const extendCCTVRetention = useCallback(
    (ticketId: string, extraDays: number) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId || !t.cctvPreservation) return t;
          const base = new Date(t.cctvPreservation.expiresAt).getTime();
          const newExpiry = new Date(base + extraDays * 86_400_000).toISOString();
          return {
            ...t,
            cctvPreservation: {
              ...t.cctvPreservation,
              expiresAt: newExpiry,
              extendedByDays: (t.cctvPreservation.extendedByDays ?? 0) + extraDays,
            },
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: 'welfare',
                action: `Extended CCTV retention by ${extraDays} days`,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('info', `CCTV retention extended by ${extraDays} days.`);
    },
    [addToast, currentUser]
  );

  const openQuarantinedPhoto = useCallback(
    (ticketId: string, photoId: string) => {
      const now = new Date().toISOString();
      const actor = currentUser?.name ?? 'Dr. Rao';
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            photos: (t.photos ?? []).map((p) =>
              p.id === photoId ? { ...p, quarantineOpenedByWelfare: true } : p
            ),
            timeline: [
              ...t.timeline,
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorName: actor,
                actorRole: 'welfare',
                action: `Opened quarantined photo evidence (${photoId}) behind click-through warning`,
                timestamp: now,
              },
            ],
          };
        })
      );
      addToast('warning', 'Quarantined photo opened · Audit entry logged.');
    },
    [addToast, currentUser]
  );

  const replacePhotoOnTicket = useCallback(
    (ticketId: string, oldPhotoId: string, replacement: PhotoAttachment) => {
      const now = new Date().toISOString();
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            updatedAt: now,
            photos: (t.photos ?? []).map((p) => (p.id === oldPhotoId ? replacement : p)),
          };
        })
      );
    },
    []
  );

  const canDepartmentStaffViewTicket = useCallback(
    (ticket: Ticket, staffDepartment?: string): boolean => {
      if (ticket.isFacultyConcern && ticket.facultyConcernType === 'student_about_faculty') {
        // B2: Never visible to normal helpdesk or accused's department staff
        if (!staffDepartment) return false;
        if (staffDepartment === 'Helpdesk') return false;
        if (ticket.accusedDepartment && staffDepartment === ticket.accusedDepartment) return false;
        return staffDepartment === 'ICC';
      }
      return true;
    },
    []
  );

  const detectRetaliationContext = useCallback(
    (ticket: Ticket): Ticket | null => {
      if (ticket.retaliationLinkedTicketId) {
        return tickets.find((t) => t.id === ticket.retaliationLinkedTicketId) ?? null;
      }
      if (ticket.raisedByRole === 'faculty') {
        return (
          tickets.find(
            (t) =>
              t.id !== ticket.id &&
              t.isFacultyConcern &&
              t.accusedStaffId === ticket.studentId &&
              ticket.originalMessage.toLowerCase().includes(t.studentName.toLowerCase())
          ) ?? null
        );
      }
      return null;
    },
    [tickets]
  );

  const detectSafetyPatternMatches = useCallback(
    (ticket: Ticket): Ticket[] => {
      if (!ticket.safetyIntake) return [];
      const room = ticket.safetyIntake.locationRoom.trim().toLowerCase();
      if (!room || room === 'not sure') return [];
      return tickets.filter((other) => {
        if (other.id === ticket.id || !other.safetyIntake) return false;
        const otherRoom = other.safetyIntake.locationRoom.trim().toLowerCase();
        return otherRoom === room || (other.accusedStaffId && other.accusedStaffId === ticket.accusedStaffId);
      });
    },
    [tickets]
  );

  const simulate48HoursPassed = useCallback((): number => {
    const now = new Date().toISOString();
    let count = 0;
    setTickets((prev) =>
      prev.map((t) => {
        if (t.status !== 'Awaiting Student Confirmation') return t;
        count += 1;
        return {
          ...t,
          status: 'Closed',
          updatedAt: now,
          autoClosedTag: 'Auto-closed, no response',
          timeline: [
            ...t.timeline,
            {
              id: `aud-${Date.now()}-${t.id}`,
              ticketId: t.id,
              actorName: 'System Timer',
              actorRole: 'system',
              action: 'Auto-closed after 48 hours without student response',
              timestamp: now,
            },
          ],
        };
      })
    );
    if (count > 0) {
      addToast('info', `${count} awaiting ticket(s) auto-closed ("Auto-closed, no response").`);
    } else {
      addToast('info', 'No tickets currently awaiting student confirmation.');
    }
    return count;
  }, [addToast]);

  const resetAllData = useCallback(() => {
    const fresh = [...createAdditiveSeedTicketsV2(), ...createSeedTickets()];
    setTickets(fresh);
    setDismissedTooltips({ student: false, staff: false, welfare: false, faculty: false, security: false });
    setDrafts({});
    setSecurityAlerts([]);
    setSimulateNetworkOffline(false);
    setSimulateOfflineState(false);
    setPendingSyncCount(0);
    void clearAllPhotosFromIndexedDB();
    void clearOfflineQueue();
    try {
      localStorage.setItem(STORAGE_TICKETS_KEY, JSON.stringify(fresh));
      localStorage.setItem(STORAGE_SCHEMA_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
      localStorage.removeItem(STORAGE_TOOLTIPS_KEY);
      localStorage.removeItem(STORAGE_DRAFTS_KEY);
      localStorage.removeItem(STORAGE_ALERTS_KEY);
    } catch {
      // ignore
    }
    setSelectedTicketId(null);
    refreshHealth();
    addToast('success', 'All demo data reset to initial state.');
  }, [addToast, refreshHealth]);

  return (
    <CampusContext.Provider
      value={{
        users: DEMO_USERS,
        currentUser,
        loginAs,
        logout,
        tickets,
        createTicket,
        appendClarifierToTicket,
        approveAssignment,
        updateTicketStatus,
        verifyStudentConfirmation,
        revealWelfareIdentity,
        saveWelfareNotes,
        simulate48HoursPassed,
        resetAllData,
        aiEngineMode,
        setAiEngineMode,
        theme,
        toggleTheme,
        dismissedTooltips,
        dismissTooltip,
        toasts,
        addToast,
        removeToast,
        selectedTicketId,
        setSelectedTicketId,
        drafts,
        saveDraft,
        clearDraft,
        securityAlerts,
        triggerSecurityAlert,
        acknowledgeSecurityAlert,
        flagRetaliationConcern,
        sendAllegationSummary,
        submitFacultyResponse,
        toggleSupportAccommodation,
        updateSupportStatus,
        recordCommitteeOutcome,
        requestCCTVPreservation,
        updateCCTVStatus,
        extendCCTVRetention,
        openQuarantinedPhoto,
        replacePhotoOnTicket,
        canDepartmentStaffViewTicket,
        detectRetaliationContext,
        detectSafetyPatternMatches,
        isOnline,
        simulateOffline,
        setSimulateOffline,
        pendingSyncCount,
        syncNow,
        markTicketStaffEdited,
      }}
    >
      {children}
    </CampusContext.Provider>
  );
}

export function useCampusStore(): CampusContextValue {
  const ctx = useContext(CampusContext);
  if (!ctx) {
    throw new Error('useCampusStore must be used inside CampusProvider');
  }
  return ctx;
}
