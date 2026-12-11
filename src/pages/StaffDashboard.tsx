import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Lock,
  PhoneIncoming,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { runAITriage } from '../ai/gemini';
import { CampusRadar } from '../components/CampusRadar';
import { CountUpNumber } from '../components/CountUpNumber';
import { OrbitalLoader } from '../components/OrbitalLoader';
import { PhotoEvidenceGallery } from '../components/PhotoEvidenceGallery';
import { PhotoEvidenceInput } from '../components/PhotoEvidenceInput';
import { RoleTooltip } from '../components/RoleTooltip';
import { useCampusStore } from '../store/useCampusStore';
import {
  CATEGORIES,
  OPERATIONAL_TEAMS,
  PRIORITIES,
  type PhotoAttachment,
  type ReceivingTeam,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
} from '../types';
import {
  defaultTeamForCategory,
  escalationLabel,
  formatExactTime,
  formatRelativeTime,
  generateManualSteps,
  priorityColors,
} from '../utils/helpers';

export function StaffDashboard() {
  const {
    currentUser,
    tickets,
    selectedTicketId,
    setSelectedTicketId,
    approveAssignment,
    updateTicketStatus,
    createTicket,
    setAiEngineMode,
    addToast,
    canDepartmentStaffViewTicket,
    markTicketStaffEdited,
  } = useCampusStore();

  const staffDept = currentUser?.departmentCode ?? 'Helpdesk';
  const isLockedForHelpdesk = (t: Ticket) =>
    t.welfareRouted || !canDepartmentStaffViewTicket(t, staffDept);
  const displaySenderForStaff = (t: Ticket) =>
    t.raisedByRole === 'faculty' ? t.maskedSenderCode ?? 'Faculty #F-xxxx' : t.studentName;
  const displayMessageForStaff = (t: Ticket) =>
    t.raisedByRole === 'faculty' ? t.redactedMessage ?? t.originalMessage : t.originalMessage;

  const [filterStatus, setFilterStatus] = useState<'all' | 'needs_triage' | 'assigned' | 'escalated'>('all');
  const [showWalkInModal, setShowWalkInModal] = useState(false);

  // Walk-in / Call form state
  const [walkInStudentName, setWalkInStudentName] = useState('');
  const [walkInMessage, setWalkInMessage] = useState('');
  const [walkInChannel, setWalkInChannel] = useState<'Walk-in' | 'Phone Call'>('Walk-in');
  const [walkInPhotos, setWalkInPhotos] = useState<PhotoAttachment[]>([]);
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);

  // Triage Editor state
  const [editCategory, setEditCategory] = useState<TicketCategory>('Other');
  const [editPriority, setEditPriority] = useState<TicketPriority>('Medium');
  const [editTeam, setEditTeam] = useState<ReceivingTeam>('General Administration');
  const [editHandoff, setEditHandoff] = useState('');
  const [editReply, setEditReply] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [reRunningAI, setReRunningAI] = useState(false);

  // Sort tickets: Reopened/Escalated FIRST, then New, then others by updatedAt
  const sortedTickets = useMemo(() => {
    const rank = (t: Ticket) => {
      if (t.status === 'Reopened') return 0;
      if (t.status === 'New' && !t.welfareRouted) return 1;
      if (t.status === 'Assigned' || t.status === 'In Progress') return 2;
      if (t.status === 'Awaiting Student Confirmation') return 3;
      if (t.welfareRouted) return 4;
      return 5;
    };

    return [...tickets].sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    return sortedTickets.filter((t) => {
      if (filterStatus === 'needs_triage') return t.status === 'New' && !t.welfareRouted;
      if (filterStatus === 'assigned') return t.status === 'Assigned' || t.status === 'In Progress';
      if (filterStatus === 'escalated') return t.status === 'Reopened' || t.escalationLevel > 1;
      return true;
    });
  }, [sortedTickets, filterStatus]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [tickets, selectedTicketId]
  );

  // Sync editor form whenever selectedTicket.id changes (or AI refreshes when staff has NOT edited yet)
  useEffect(() => {
    if (!selectedTicket || isLockedForHelpdesk(selectedTicket)) return;
    if (selectedTicket.staffEdited && !selectedTicket.assignment) return;
    const ai = selectedTicket.aiTriage;
    const assigned = selectedTicket.assignment;

    if (assigned) {
      setEditCategory(assigned.category);
      setEditPriority(assigned.priority);
      setEditTeam(assigned.receivingTeam);
      setEditHandoff(assigned.handoffInstruction);
      setEditReply(selectedTicket.staffReply ?? '');
      setManualMode(false);
    } else if (ai) {
      setEditCategory(ai.category);
      setEditPriority(ai.priority);
      setEditTeam(ai.suggestedTeam);
      setEditHandoff(ai.handoffDraft);
      setEditReply(selectedTicket.staffReply ?? '');
      setManualMode(false);
    } else {
      setEditCategory(selectedTicket.category);
      setEditPriority(selectedTicket.priority);
      setEditTeam(defaultTeamForCategory(selectedTicket.category));
      setEditHandoff('');
      setEditReply(selectedTicket.staffReply ?? '');
      setManualMode(true);
    }
  }, [selectedTicket?.id, selectedTicket?.assignment?.approvedAt, selectedTicket?.offlineTriaged]);

  const stats = useMemo(() => {
    const active = tickets.filter((t) => t.status !== 'Closed' && !t.welfareRouted).length;
    const needsTriage = tickets.filter((t) => t.status === 'New' && !t.welfareRouted).length;
    const escalated = tickets.filter((t) => t.status === 'Reopened').length;
    const resolved = tickets.filter(
      (t) => t.status === 'Closed' || t.status === 'Awaiting Student Confirmation'
    ).length;
    return { active, needsTriage, escalated, resolved };
  }, [tickets]);

  const handleRunAITriage = async (ticket: Ticket) => {
    setReRunningAI(true);
    try {
      const res = await runAITriage(ticket.originalMessage, ticket.clarifierLog);
      setAiEngineMode(res.engine);
      setEditCategory(res.category);
      setEditPriority(res.priority);
      setEditTeam(res.suggestedTeam);
      setEditHandoff(res.handoffDraft);
      setManualMode(false);
      addToast(
        'info',
        res.engine === 'gemini'
          ? 'Gemini triage suggestions refreshed.'
          : 'Offline engine suggestions refreshed.'
      );
    } catch {
      setManualMode(true);
      addToast('warning', 'AI unavailable — switched to Manual Routing panel.');
    } finally {
      setReRunningAI(false);
    }
  };

  const handleApprove = (ticket: Ticket, routedVia: 'ai_accepted' | 'ai_edited' | 'manual') => {
    const cleanHandoff = editHandoff.trim() || `Resolve ${editCategory} issue and reply to student.`;
    const steps =
      routedVia !== 'manual' &&
      ticket.aiTriage &&
      ticket.aiTriage.category === editCategory &&
      ticket.aiTriage.receivingTeamSteps.length > 0
        ? ticket.aiTriage.receivingTeamSteps
        : generateManualSteps(editCategory, editTeam, cleanHandoff);

    approveAssignment(ticket.id, {
      category: editCategory,
      priority: editPriority,
      receivingTeam: editTeam,
      handoffInstruction: cleanHandoff,
      receivingSteps: steps,
      routedVia,
      staffReply: editReply.trim() || undefined,
    });
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInStudentName.trim() || !walkInMessage.trim() || walkInSubmitting) return;
    setWalkInSubmitting(true);
    try {
      const triage = await runAITriage(walkInMessage.trim(), []);
      setAiEngineMode(triage.engine);
      const created = createTicket({
        studentId: `walkin-${Date.now()}`,
        studentName: walkInStudentName.trim(),
        originalMessage: `[${walkInChannel}] ${walkInMessage.trim()}`,
        category: triage.category,
        priority: triage.priority,
        sensitivity: triage.sensitivity,
        handoffReady: true,
        clarifierLog: [],
        aiTriage: triage,
        intakeChannel: 'walk_in_call',
        loggedByStaffName: currentUser?.name ?? 'Meghna',
        photos: walkInPhotos,
      });
      setWalkInStudentName('');
      setWalkInMessage('');
      setWalkInPhotos([]);
      setShowWalkInModal(false);
      if (!created.welfareRouted) {
        setSelectedTicketId(created.id);
      }
      addToast(
        created.welfareRouted ? 'warning' : 'success',
        created.welfareRouted
          ? `${created.id} flagged as sensitive & routed directly to Welfare Desk.`
          : `Walk-in/Call request ${created.id} logged and ready for triage.`
      );
    } finally {
      setWalkInSubmitting(false);
    }
  };

  const isEditedFromAI =
    selectedTicket?.aiTriage &&
    (editCategory !== selectedTicket.aiTriage.category ||
      editPriority !== selectedTicket.aiTriage.priority ||
      editTeam !== selectedTicket.aiTriage.suggestedTeam ||
      editHandoff.trim() !== selectedTicket.aiTriage.handoffDraft.trim());

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-7xl px-4 sm:px-6 py-7">
      <RoleTooltip role="staff" />

      {/* Top Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
            Helpdesk Mission Control · {currentUser?.name ?? 'Meghna'}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            Complaint Triage &amp; Routing Desk
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowWalkInModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-semibold text-white dark:text-[#05070F] hover:opacity-95 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Log Walk-in / Call Request</span>
        </button>
      </div>

      {/* KPI Metrics Row */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Queue</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            <CountUpNumber value={stats.active} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Needs Triage</div>
          <div className="mt-1 text-2xl font-bold text-[#0284C7] dark:text-[#22E3FF]">
            <CountUpNumber value={stats.needsTriage} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Escalated / Reopened</div>
          <div className="mt-1 text-2xl font-bold text-[#DC2626] dark:text-[#FF4D5E]">
            <CountUpNumber value={stats.escalated} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Resolved / Closed</div>
          <div className="mt-1 text-2xl font-bold text-[#059669] dark:text-[#4DFFB0]">
            <CountUpNumber value={stats.resolved} />
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left/Main Column: Either Ticket Detail Triage View OR Inbox List */}
        <div className="lg:col-span-8">
          {selectedTicket ? (
            <div className="animate-page-enter space-y-5">
              <button
                type="button"
                onClick={() => setSelectedTicketId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-[#22E3FF]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Helpdesk Inbox
              </button>

              {isLockedForHelpdesk(selectedTicket) ? (
                /* MASKED SENSITIVE / FACULTY-CONCERN LOCKED CARD */
                <div className="rounded-xl border border-[#FF4D5E]/40 bg-white dark:bg-[#0B1020] p-6">
                  <div className="flex items-start gap-3">
                    <Lock className="mt-0.5 h-6 w-6 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" />
                    <div>
                      <div className="font-mono text-xs text-[#DC2626] dark:text-[#FF4D5E]">
                        {selectedTicket.id} · Identity Masked
                        {selectedTicket.recusalApplied ? ' · Recusal applied' : ''}
                      </div>
                      <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                        Sensitive case routed to Welfare Desk
                      </h2>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        Category: <strong className="font-mono">{selectedTicket.sensitivity.replace(/_/g, ' ')}</strong> · Received{' '}
                        {formatExactTime(selectedTicket.createdAt)}.
                      </p>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Complainant identity, accused department details, and message contents are strictly hidden from general Helpdesk staff and same-department reviewers. Switch to the Welfare &amp; Grievance Desk (Dr. Rao) to inspect and respond.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* STANDARD TRIAGE WORKBENCH: Original Left + AI/Manual Right */
                <div className="space-y-5">
                  {/* Escalation Banner if Reopened */}
                  {selectedTicket.status === 'Reopened' && (
                    <div className="rounded-xl border border-[#FF4D5E]/50 bg-[#FF4D5E]/10 p-4">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" />
                        <div>
                          <div className="font-mono text-xs font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                            ESCALATED · {escalationLabel(selectedTicket.escalationLevel)} · Priority: {selectedTicket.priority}
                          </div>
                          <p className="mt-1 text-sm text-slate-900 dark:text-[#EBF2FF]">
                            Student rejected closure: &ldquo;{selectedTicket.reopenReason}&rdquo;
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                    {/* LEFT: ALWAYS VISIBLE ORIGINAL MESSAGE */}
                    <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-5 space-y-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold text-slate-900 dark:text-[#EBF2FF]">
                            {selectedTicket.id}
                          </span>
                          <span>·</span>
                          <span>{displaySenderForStaff(selectedTicket)}</span>
                          <span>·</span>
                          <span className="font-mono">
                            {selectedTicket.incompleteInfoSkipped ? 'Incomplete info' : 'Handoff-ready ✓'}
                          </span>
                        </div>
                        {selectedTicket.intakeChannel === 'walk_in_call' && (
                          <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[#0284C7] dark:text-[#22E3FF]">
                            <PhoneIncoming className="h-3 w-3" aria-hidden="true" />
                            <span>received via call/walk-in</span>
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {selectedTicket.raisedByRole === 'faculty'
                            ? 'ORIGINAL MESSAGE (REDACTED FOR HELPDESK)'
                            : 'ORIGINAL STUDENT MESSAGE'}
                        </div>
                        <blockquote className="mt-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-3.5 text-sm leading-relaxed text-slate-900 dark:text-[#EBF2FF]">
                          {displayMessageForStaff(selectedTicket)}
                        </blockquote>
                      </div>

                      {selectedTicket.photos && selectedTicket.photos.length > 0 && (
                        <PhotoEvidenceGallery
                          ticketId={selectedTicket.id}
                          photos={selectedTicket.photos}
                          viewerRole="staff"
                        />
                      )}

                      {selectedTicket.aiTriage?.englishTranslation &&
                        selectedTicket.aiTriage.englishTranslation !== selectedTicket.originalMessage &&
                        selectedTicket.raisedByRole !== 'faculty' && (
                          <div>
                            <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              ENGLISH TRANSLATION
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                              {selectedTicket.aiTriage.englishTranslation}
                            </p>
                          </div>
                        )}

                      {selectedTicket.clarifierLog.length > 0 && (
                        <div>
                          <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            CLARIFIER ANSWERS
                          </div>
                          <ul className="mt-1.5 space-y-2 text-xs">
                            {selectedTicket.clarifierLog.map((qa, idx) => (
                              <li
                                key={idx}
                                className="rounded-lg border border-slate-200 dark:border-[#18223C] bg-slate-50 dark:bg-[#070B16] p-2.5"
                              >
                                <div className="text-slate-500 dark:text-slate-400">{qa.question}</div>
                                <div className="mt-0.5 font-semibold text-slate-900 dark:text-[#EBF2FF]">
                                  {qa.answer}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="border-t border-slate-200 dark:border-[#1A243D] pt-3 text-xs text-slate-500 dark:text-slate-400">
                        Status: <strong className="text-slate-900 dark:text-[#EBF2FF]">{selectedTicket.status}</strong> · Received{' '}
                        {formatRelativeTime(selectedTicket.createdAt)}
                      </div>
                    </div>

                    {/* RIGHT: AI SUGGESTION / EDIT / MANUAL ROUTING */}
                    <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1B2540] pb-3">
                        <div className="flex items-center gap-2">
                          {manualMode ? (
                            <Wrench className="h-4 w-4 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-4 w-4 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
                          )}
                          <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#EBF2FF]">
                            {manualMode ? 'Route manually' : 'AI Triage Suggestions'}
                          </h2>
                          {!manualMode && selectedTicket.aiTriage && (
                            <span className="font-mono text-[11px] text-[#0284C7] dark:text-[#22E3FF]">
                              AI suggested ({Math.round(selectedTicket.aiTriage.confidence * 100)}%)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {!manualMode && (
                            <button
                              type="button"
                              onClick={() => handleRunAITriage(selectedTicket)}
                              disabled={reRunningAI}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-[#243252] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-[#22E3FF]"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              Re-run AI
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setManualMode((m) => !m)}
                            className="rounded-md border border-slate-300 dark:border-[#243252] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FFB020]"
                          >
                            {manualMode ? 'Use AI Suggestions' : 'Route manually'}
                          </button>
                        </div>
                      </div>

                      {reRunningAI ? (
                        <OrbitalLoader compact label="Aligning orbits…" />
                      ) : (
                        <>
                          {selectedTicket.offlineTriaged && (
                            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-[#D97706] dark:text-[#FFB020]">
                              Triaged offline, re-check when online
                              {selectedTicket.syncStatus === 'Pending sync' ? ' · Pending sync' : ''}
                            </div>
                          )}

                          {!manualMode && selectedTicket.aiTriage && (
                            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3.5 py-2.5 text-xs">
                              <div className="font-semibold text-slate-900 dark:text-[#EBF2FF]">
                                {selectedTicket.aiTriage.summary}
                              </div>
                              <div className="mt-1 text-slate-600 dark:text-slate-300">
                                <span className="font-mono font-semibold text-[#0284C7] dark:text-[#22E3FF]">
                                  Why this suggestion:
                                </span>{' '}
                                {selectedTicket.aiTriage.why}
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="triage-category"
                                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                              >
                                Category {!manualMode && <span className="font-mono text-[10px] text-[#0284C7] dark:text-[#22E3FF]">· AI suggested</span>}
                              </label>
                              <select
                                id="triage-category"
                                value={editCategory}
                                onChange={(e) => {
                                  const cat = e.target.value as TicketCategory;
                                  setEditCategory(cat);
                                  markTicketStaffEdited(selectedTicket.id);
                                  if (manualMode) {
                                    setEditTeam(defaultTeamForCategory(cat));
                                  }
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#EBF2FF]"
                              >
                                {CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="triage-priority"
                                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                              >
                                Priority {!manualMode && <span className="font-mono text-[10px] text-[#0284C7] dark:text-[#22E3FF]">· AI suggested</span>}
                              </label>
                              <select
                                id="triage-priority"
                                value={editPriority}
                                onChange={(e) => {
                                  setEditPriority(e.target.value as TicketPriority);
                                  markTicketStaffEdited(selectedTicket.id);
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#EBF2FF]"
                              >
                                {PRIORITIES.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="triage-team"
                              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Receiving Team {!manualMode && <span className="font-mono text-[10px] text-[#0284C7] dark:text-[#22E3FF]">· AI suggested</span>}
                            </label>
                            <select
                              id="triage-team"
                              value={editTeam}
                              onChange={(e) => {
                                setEditTeam(e.target.value as ReceivingTeam);
                                markTicketStaffEdited(selectedTicket.id);
                              }}
                              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#EBF2FF]"
                            >
                              {OPERATIONAL_TEAMS.map((team) => (
                                <option key={team} value={team}>
                                  {team}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="triage-handoff"
                              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Handoff Instruction for Receiving Team
                            </label>
                            <textarea
                              id="triage-handoff"
                              rows={3}
                              value={editHandoff}
                              onChange={(e) => {
                                setEditHandoff(e.target.value);
                                markTicketStaffEdited(selectedTicket.id);
                              }}
                              placeholder="Clear instructions on what the receiving team should inspect and fix..."
                              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] p-3 text-xs text-slate-900 dark:text-[#EBF2FF]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="staff-reply"
                              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Reply visible to Student (optional)
                            </label>
                            <input
                              id="staff-reply"
                              type="text"
                              value={editReply}
                              onChange={(e) => setEditReply(e.target.value)}
                              placeholder="e.g. Technician assigned, will visit Block B Room 204 today."
                              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-xs text-slate-900 dark:text-[#EBF2FF]"
                            />
                          </div>

                          {/* Primary Approve Action */}
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            {manualMode ? (
                              <button
                                type="button"
                                onClick={() => handleApprove(selectedTicket, 'manual')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] dark:bg-[#FFB020] px-4 py-2.5 text-xs font-bold text-white dark:text-[#05070F] hover:opacity-95 whitespace-nowrap"
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                                Approve Manual Routing
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleApprove(
                                    selectedTicket,
                                    isEditedFromAI ? 'ai_edited' : 'ai_accepted'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2.5 text-xs font-bold text-white dark:text-[#05070F] hover:opacity-95 whitespace-nowrap"
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                                {isEditedFromAI
                                  ? 'Approve Edited Routing'
                                  : 'Accept All & Approve Routing'}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* SAVED ASSIGNMENT -> RECEIVING TEAM VIEW + WORKFLOW CONTROLS */}
                  {selectedTicket.assignment && (
                    <section className="rounded-xl border border-emerald-500/35 bg-white dark:bg-[#0B1020] p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-[#1B2540] pb-4">
                        <div>
                          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#059669] dark:text-[#4DFFB0]">
                            <ClipboardList className="h-4 w-4" aria-hidden="true" />
                            <span>Receiving Team View · Status: {selectedTicket.assignment.status}</span>
                          </div>
                          <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                            Assigned to {selectedTicket.assignment.receivingTeam}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Category: {selectedTicket.assignment.category} · Priority: {selectedTicket.assignment.priority} · Approved by{' '}
                            {selectedTicket.assignment.approvedBy} at{' '}
                            {formatExactTime(selectedTicket.assignment.approvedAt)}
                          </p>
                        </div>

                        {/* Status Workflow Buttons */}
                        {selectedTicket.status !== 'Closed' && (
                          <div className="flex flex-wrap gap-2">
                            {selectedTicket.status !== 'In Progress' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateTicketStatus(
                                    selectedTicket.id,
                                    'In Progress',
                                    editReply.trim() || undefined
                                  )
                                }
                                className="rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#22E3FF]"
                              >
                                Mark In Progress
                              </button>
                            )}
                            {selectedTicket.status !== 'Awaiting Student Confirmation' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateTicketStatus(
                                    selectedTicket.id,
                                    'Resolved',
                                    editReply.trim() ||
                                      `Resolved by ${selectedTicket.assignment?.receivingTeam}. Please verify if everything works.`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] dark:bg-[#4DFFB0] px-3.5 py-1.5 text-xs font-bold text-white dark:text-[#05070F]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Mark Resolved (Notify Student)
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 space-y-3">
                        <div className="rounded-lg border border-slate-200 dark:border-[#1B2540] bg-slate-50 dark:bg-[#070B16] p-3 text-xs text-slate-800 dark:text-slate-200">
                          <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">
                            Handoff Instruction:{' '}
                          </span>
                          {selectedTicket.assignment.handoffInstruction}
                        </div>

                        <div>
                          <div className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                            What the receiving team is expected to do:
                          </div>
                          <ol className="mt-2 space-y-2">
                            {selectedTicket.assignment.receivingSteps.map((step, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200"
                              >
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 font-mono text-[11px] font-bold text-[#0284C7] dark:text-[#22E3FF]">
                                  {i + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>

                        {selectedTicket.photos && selectedTicket.photos.length > 0 && (
                          <div className="border-t border-slate-200 dark:border-[#1B2540] pt-3">
                            <PhotoEvidenceGallery
                              ticketId={selectedTicket.id}
                              photos={selectedTicket.photos}
                              viewerRole="staff"
                            />
                          </div>
                        )}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* INBOX LIST */
            <div className="space-y-3">
              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1C2742] bg-slate-100 dark:bg-[#0B1020] p-1">
                  {(
                    [
                      ['all', 'All Tickets'],
                      ['needs_triage', 'Needs Triage'],
                      ['escalated', 'Escalated'],
                      ['assigned', 'Assigned / Active'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilterStatus(key)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        filterStatus === key
                          ? 'bg-white dark:bg-[#22E3FF] text-slate-900 dark:text-[#05070F] shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {filteredTickets.length} shown
                </span>
              </div>

              {filteredTickets.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No tickets match this filter.
                </div>
              ) : (
                filteredTickets.map((t) => {
                  const pCol = priorityColors(t.priority);

                  // SENSITIVE OR RECUSAL-LOCKED CARD IN HELPDESK INBOX
                  if (isLockedForHelpdesk(t)) {
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTicketId(t.id)}
                        className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#FF4D5E]/35 bg-white dark:bg-[#0B1020] p-4 text-left transition-colors hover:border-[#FF4D5E]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Lock
                            className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
                              Sensitive case routed to Welfare Desk
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                              {t.id} · {t.sensitivity.replace(/_/g, ' ')} · {formatRelativeTime(t.createdAt)}
                              {t.recusalApplied ? ' · Recusal applied' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#DC2626] dark:text-[#FF4D5E] whitespace-nowrap shrink-0">
                          Identity Masked
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className="group block w-full rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4 text-left transition-all duration-150 hover:border-[#0284C7] dark:hover:border-[#22E3FF]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: pCol.ring }}
                            aria-hidden="true"
                          />
                          <span className="font-mono font-bold text-slate-900 dark:text-[#EBF2FF]">
                            {t.id}
                          </span>
                          <span>·</span>
                          <span>{displaySenderForStaff(t)}</span>
                          <span>·</span>
                          <span>{t.category}</span>
                          <span>·</span>
                          <span className={`font-mono font-semibold ${pCol.text}`}>
                            {t.priority}
                          </span>
                          {t.escalationLevel > 1 && (
                            <>
                              <span>·</span>
                              <span className="font-mono font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                                ESCALATED L{t.escalationLevel}
                              </span>
                            </>
                          )}
                          {t.intakeChannel === 'walk_in_call' && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-[#0284C7] dark:text-[#22E3FF]">
                                walk-in/call
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          {t.syncStatus === 'Pending sync' && (
                            <>
                              <span className="font-semibold text-[#D97706] dark:text-[#FFB020]">
                                Pending sync
                              </span>
                              <span className="text-slate-400">·</span>
                            </>
                          )}
                          {t.offlineTriaged && (
                            <>
                              <span className="text-amber-600 dark:text-amber-400">
                                Triaged offline
                              </span>
                              <span className="text-slate-400">·</span>
                            </>
                          )}
                          <span className="text-[#059669] dark:text-[#4DFFB0]">
                            {t.incompleteInfoSkipped ? 'Incomplete info' : 'Handoff-ready ✓'}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300">{t.status}</span>
                        </div>
                      </div>

                      <p className="mt-2 line-clamp-2 text-sm font-medium text-slate-900 dark:text-[#EBF2FF] group-hover:text-[#0284C7] dark:group-hover:text-[#22E3FF]">
                        {displayMessageForStaff(t)}
                      </p>

                      {t.reopenReason && t.status === 'Reopened' && (
                        <p className="mt-1.5 text-xs text-[#DC2626] dark:text-[#FF4D5E]">
                          Reopened: {t.reopenReason}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar: Campus Radar */}
        <aside className="lg:col-span-4 space-y-5">
          <CampusRadar
            tickets={tickets}
            selectedTicketId={selectedTicketId}
            onSelectTicket={(id) => setSelectedTicketId(id)}
          />

          <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
            <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
              <ShieldAlert className="h-4 w-4 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
              <span>Privacy &amp; Escalation Rules</span>
            </div>
            <p>
              Sensitive reports (ragging, harassment, distress, medical) automatically skip this queue with student identity masked.
            </p>
            <p>
              Tickets rejected by students during close-the-loop verification move to the top with an L2/L3 escalation flag.
            </p>
          </div>
        </aside>
      </div>

      {/* WALK-IN / CALL LOGGING MODAL */}
      {showWalkInModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="walkin-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="animate-page-enter w-full max-w-lg rounded-xl border border-slate-200 dark:border-[#243252] bg-white dark:bg-[#0B1020] p-6 shadow-2xl">
            <h2
              id="walkin-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]"
            >
              Log Walk-in / Call Request
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Record a complaint received in person or over phone. It will be tagged &ldquo;received via call/walk-in&rdquo;.
            </p>

            <form onSubmit={handleWalkInSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="walkin-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Student Name
                  </label>
                  <input
                    id="walkin-name"
                    type="text"
                    required
                    value={walkInStudentName}
                    onChange={(e) => setWalkInStudentName(e.target.value)}
                    placeholder="e.g. Rohan / Sara"
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-sm text-slate-900 dark:text-[#EBF2FF]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="walkin-channel"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Channel
                  </label>
                  <select
                    id="walkin-channel"
                    value={walkInChannel}
                    onChange={(e) => setWalkInChannel(e.target.value as 'Walk-in' | 'Phone Call')}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-sm text-slate-900 dark:text-[#EBF2FF]"
                  >
                    <option value="Walk-in">Walk-in Desk</option>
                    <option value="Phone Call">Phone Call</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="walkin-msg"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Complaint Details (Hindi / English / Hinglish)
                </label>
                <textarea
                  id="walkin-msg"
                  rows={4}
                  required
                  value={walkInMessage}
                  onChange={(e) => setWalkInMessage(e.target.value)}
                  placeholder="Describe what the student reported..."
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] p-3 text-sm text-slate-900 dark:text-[#EBF2FF]"
                />
              </div>

              <PhotoEvidenceInput
                complaintText={walkInMessage}
                photos={walkInPhotos}
                onChange={setWalkInPhotos}
                compact
              />

              {walkInSubmitting ? (
                <OrbitalLoader compact label="Aligning orbits…" />
              ) : (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowWalkInModal(false)}
                    className="rounded-lg border border-slate-300 dark:border-[#243252] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-bold text-white dark:text-[#05070F]"
                  >
                    Save &amp; Run AI Triage
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
