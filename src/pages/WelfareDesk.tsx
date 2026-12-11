import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  PhoneCall,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { CountUpNumber } from '../components/CountUpNumber';
import { PhotoEvidenceGallery } from '../components/PhotoEvidenceGallery';
import { RoleTooltip } from '../components/RoleTooltip';
import { TIMETABLE_SLOTS } from '../data/seedData';
import { useCampusStore } from '../store/useCampusStore';
import type { CaseOutcome, SupportAccommodationStatus } from '../types';
import {
  FACULTY_SUPPORT_OPTIONS,
  HELPLINES,
  PROTOTYPE_POLICY_NOTICE,
  STUDENT_SUPPORT_OPTIONS,
  formatExactTime,
  formatRelativeTime,
} from '../utils/helpers';

type WelfareTab =
  | 'cases'
  | 'safety'
  | 'faculty_concerns'
  | 'evidence_cctv'
  | 'support'
  | 'audit_log';

const OUTCOME_OPTIONS: CaseOutcome[] = [
  'Substantiated',
  'Not substantiated',
  'Inconclusive',
  'Action under policy',
  'Malicious complaint (Committee finding)',
];

const SUPPORT_STATUSES: SupportAccommodationStatus[] = [
  'Requested',
  'Approved',
  'Active',
  'Completed',
];

export function WelfareDesk() {
  const {
    currentUser,
    tickets,
    revealWelfareIdentity,
    saveWelfareNotes,
    updateTicketStatus,
    sendAllegationSummary,
    toggleSupportAccommodation,
    updateSupportStatus,
    recordCommitteeOutcome,
    requestCCTVPreservation,
    updateCCTVStatus,
    extendCCTVRetention,
    detectRetaliationContext,
    detectSafetyPatternMatches,
  } = useCampusStore();

  const [activeTab, setActiveTab] = useState<WelfareTab>('cases');

  // Welfare Desk sees ALL sensitive/welfare-routed cases PLUS all faculty-raised concerns (so Welfare can reveal identity if needed)
  const welfareTickets = useMemo(
    () =>
      tickets
        .filter((t) => t.welfareRouted || t.raisedByRole === 'faculty' || t.isFacultyConcern)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [tickets]
  );

  const tabFilteredTickets = useMemo(() => {
    if (activeTab === 'safety') {
      return welfareTickets.filter(
        (t) =>
          Boolean(t.safetyIntake) ||
          t.sensitivity === 'harassment' ||
          t.sensitivity === 'ragging'
      );
    }
    if (activeTab === 'faculty_concerns') {
      return welfareTickets.filter(
        (t) => Boolean(t.isFacultyConcern) || t.raisedByRole === 'faculty'
      );
    }
    if (activeTab === 'evidence_cctv') {
      return welfareTickets.filter(
        (t) => Boolean(t.cctvPreservation) || (t.photos && t.photos.length > 0) || Boolean(t.safetyIntake)
      );
    }
    if (activeTab === 'support') {
      return welfareTickets.filter(
        (t) =>
          t.welfareRouted ||
          (t.supportAccommodations && t.supportAccommodations.length > 0) ||
          Boolean(t.isFacultyConcern)
      );
    }
    return welfareTickets;
  }, [welfareTickets, activeTab]);

  const [activeId, setActiveId] = useState<string | null>(welfareTickets[0]?.id ?? null);
  const [notesDraft, setNotesDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [revealReason, setRevealReason] = useState('');
  const [showRevealPrompt, setShowRevealPrompt] = useState(false);

  // B4 Allegation Summary form
  const [allegationDraft, setAllegationDraft] = useState('');

  // B6 Outcome form
  const [outcomeChoice, setOutcomeChoice] = useState<CaseOutcome>('Inconclusive');
  const [outcomeReason, setOutcomeReason] = useState('');

  // C5 CCTV Manual Request fields
  const [cctvRoom, setCctvRoom] = useState('');
  const [cctvDate, setCctvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cctvStart, setCctvStart] = useState('18:00');
  const [cctvEnd, setCctvEnd] = useState('18:30');

  useEffect(() => {
    if (tabFilteredTickets.length > 0 && !tabFilteredTickets.some((t) => t.id === activeId)) {
      setActiveId(tabFilteredTickets[0].id);
    }
  }, [tabFilteredTickets, activeId]);

  const selected = useMemo(
    () =>
      tabFilteredTickets.find((t) => t.id === activeId) ??
      welfareTickets.find((t) => t.id === activeId) ??
      tabFilteredTickets[0] ??
      null,
    [tabFilteredTickets, welfareTickets, activeId]
  );

  useEffect(() => {
    if (selected) {
      setNotesDraft(selected.welfareNotes ?? '');
      setReplyDraft(selected.staffReply ?? '');
      setAllegationDraft(
        selected.allegationSummary ??
          `Anonymized summary for ${selected.id}: A concern was raised regarding classroom/evaluation conduct${
            selected.safetyIntake?.locationRoom ? ` near ${selected.safetyIntake.locationRoom}` : ''
          }. Please share your factual context and timeline.`
      );
      setOutcomeChoice(selected.outcome ?? 'Inconclusive');
      setOutcomeReason(selected.outcomeReason ?? '');
      setCctvRoom(selected.safetyIntake?.locationRoom || 'Academic Corridor');
      setCctvDate(selected.safetyIntake?.incidentDate || new Date().toISOString().slice(0, 10));
      setCctvStart(selected.safetyIntake?.startTime || '18:00');
      setCctvEnd(selected.safetyIntake?.endTime || selected.safetyIntake?.startTime || '18:30');
      setRevealReason('');
      setShowRevealPrompt(false);
    }
  }, [selected?.id]);

  const criticalOpenCount = welfareTickets.filter((t) => t.status !== 'Closed').length;

  const retaliationPrior = useMemo(
    () => (selected ? detectRetaliationContext(selected) : null),
    [selected, detectRetaliationContext]
  );

  const patternMatches = useMemo(
    () => (selected ? detectSafetyPatternMatches(selected) : []),
    [selected, detectSafetyPatternMatches]
  );

  const timetableMatches = useMemo(() => {
    if (!selected?.safetyIntake?.locationRoom) return [];
    const room = selected.safetyIntake.locationRoom.trim().toLowerCase();
    return TIMETABLE_SLOTS.filter((slot) => slot.room.toLowerCase() === room);
  }, [selected]);

  const globalAuditEntries = useMemo(() => {
    return tickets
      .flatMap((t) => t.timeline)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 40);
  }, [tickets]);

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-7xl px-4 sm:px-6 py-7 space-y-5">
      <RoleTooltip role="welfare" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs font-semibold text-[#DC2626] dark:text-[#FF4D5E]">
            Welfare &amp; Grievance Desk (ICC) · Anti-Ragging / Proctor / Counsellor · {currentUser?.name ?? 'Dr. Rao'}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            Confidential Critical Response &amp; ICC Queue
          </h1>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-[#FF4D5E]/40 bg-[#FF4D5E]/10 px-4 py-2.5 text-xs">
          <div>
            <span className="text-slate-600 dark:text-slate-300">Active Confidential Cases: </span>
            <span className="text-base font-bold text-[#DC2626] dark:text-[#FF4D5E]">
              <CountUpNumber value={criticalOpenCount} />
            </span>
          </div>
        </div>
      </div>

      {/* Desk Section Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-100 dark:bg-[#0B1020] p-1">
        {(
          [
            ['cases', 'Cases'],
            ['safety', 'Safety'],
            ['faculty_concerns', 'Faculty concerns'],
            ['evidence_cctv', 'Evidence & CCTV'],
            ['support', 'Support'],
            ['audit_log', 'Audit log'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === key
                ? 'bg-white dark:bg-[#FF4D5E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* AUDIT LOG TAB */}
      {activeTab === 'audit_log' ? (
        <section className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
              Immutable Committee &amp; Privacy Audit Log
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Latest {globalAuditEntries.length} events
            </span>
          </div>
          <ol className="space-y-2">
            {globalAuditEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#18223C] bg-slate-50 dark:bg-[#070B16] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-[#0284C7] dark:text-[#22E3FF]">
                    {entry.ticketId}
                  </span>{' '}
                  ·{' '}
                  <span className="font-semibold text-slate-900 dark:text-[#EBF2FF]">
                    {entry.actorName}
                  </span>{' '}
                  <span className="text-slate-700 dark:text-slate-300">{entry.action}</span>
                  {entry.detail && (
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.detail}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {formatExactTime(entry.timestamp)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : tabFilteredTickets.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-12 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-[#EBF2FF]">
            No matching cases in this view
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Sensitive reports, women safety intakes, faculty concerns, and evidence logs appear here immediately.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Queue */}
          <div className="lg:col-span-4 space-y-3">
            <div className="font-mono text-xs font-semibold text-[#DC2626] dark:text-[#FF4D5E]">
              QUEUE ({tabFilteredTickets.length})
            </div>

            {tabFilteredTickets.map((t) => {
              const isSelected = selected?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveId(t.id)}
                  className={`block w-full rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#FF4D5E] bg-[#FF4D5E]/10'
                      : 'border-[#FF4D5E]/30 bg-white dark:bg-[#0B1020] hover:border-[#FF4D5E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                      {t.id} · {t.priority.toUpperCase()}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {formatRelativeTime(t.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
                    {t.isFacultyConcern
                      ? 'FACULTY / STAFF CONCERN (ICC)'
                      : t.safetyIntake
                      ? 'WOMEN SAFETY / HARASSMENT'
                      : t.raisedByRole === 'faculty'
                      ? `FACULTY REPORT (${t.maskedSenderCode ?? 'MASKED'})`
                      : t.sensitivity.replace(/_/g, ' ').toUpperCase()}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {t.receivingTeam ?? t.category} · {t.status}
                    {t.recusalApplied ? ' · Recusal applied' : ''}
                    {t.syncStatus === 'Pending sync' ? ' · Pending sync' : ''}
                    {t.offlineTriaged ? ' · Triaged offline, re-check when online' : ''}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Case Detail */}
          {selected && (
            <div className="lg:col-span-8 space-y-5">
              {/* Medical emergency callout */}
              {selected.sensitivity === 'medical_emergency' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FF4D5E] bg-[#FF4D5E]/15 p-4">
                  <div className="flex items-center gap-2.5 text-sm font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                    <PhoneCall className="h-5 w-5" aria-hidden="true" />
                    <span>MEDICAL EMERGENCY — Dispatch campus ambulance / dial {HELPLINES.emergency.number}</span>
                  </div>
                </div>
              )}

              {/* B3 Retaliation Shield Neutral Banner */}
              {(retaliationPrior || selected.retaliationWarning) && (
                <div className="rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 p-4 text-xs space-y-1">
                  <div className="flex items-center gap-2 font-mono font-bold text-[#D97706] dark:text-[#FFB020]">
                    <Scale className="h-4 w-4" aria-hidden="true" />
                    <span>RETALIATION SHIELD CONTEXT</span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-[#EBF2FF]">
                    {selected.retaliationWarning ||
                      'Context: this student has a related prior case, review independently'}
                  </p>
                  {retaliationPrior && (
                    <p className="text-slate-600 dark:text-slate-300">
                      Linked prior case: <span className="font-mono font-semibold">{retaliationPrior.id}</span> · Assign a different independent reviewer who did not handle the prior case.
                    </p>
                  )}
                </div>
              )}

              {/* B2 Recusal Applied Banner */}
              {selected.recusalApplied && (
                <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#0284C7] dark:text-[#22E3FF]">
                      Recusal applied
                    </span>{' '}
                    — Excluded {selected.accusedDepartment} department staff &amp; general Helpdesk queue.
                  </div>
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    Reviewer: {selected.independentReviewerAssigned ?? 'Independent ICC Reviewer'}
                  </span>
                </div>
              )}

              {/* C4 Pattern Alert (same room/time/person across >=2 independent reports, zero identities) */}
              {patternMatches.length > 0 && (
                <div className="rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 p-4 text-xs">
                  <div className="flex items-center gap-2 font-mono font-bold text-[#D97706] dark:text-[#FFB020]">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <span>PATTERN ALERT ({patternMatches.length + 1} independent reports share location/subject)</span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    Linked pattern references: {patternMatches.map((m) => m.id).join(', ')}. Other reporter identities remain confidential.
                  </p>
                </div>
              )}

              <section className="rounded-xl border border-[#FF4D5E]/40 bg-white dark:bg-[#0B1020] p-5 sm:p-6 space-y-5">
                {/* Identity Bar + Mandatory-Reason Reveal Identity (B1) */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-[#1B2540] pb-4">
                  <div>
                    <div className="font-mono text-xs text-[#DC2626] dark:text-[#FF4D5E]">
                      {selected.id} · {selected.receivingTeam ?? selected.category} · {selected.status}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      {selected.identityRevealedByWelfare ? (
                        <div>
                          <span className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                            {selected.raisedByRole === 'faculty' ? 'Faculty' : 'Student'}: {selected.studentName} ({selected.studentId})
                          </span>
                          {selected.revealReason && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Reveal reason logged: {selected.revealReason}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                          <Lock className="h-4 w-4 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
                          <span>
                            {selected.raisedByRole === 'faculty'
                              ? `Anonymous ${selected.maskedSenderCode ?? 'Faculty'} (Shielded)`
                              : 'Anonymous Complainant (Identity Shielded)'}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {!selected.identityRevealedByWelfare && (
                    showRevealPrompt ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={revealReason}
                          onChange={(e) => setRevealReason(e.target.value)}
                          placeholder="Mandatory reason for audit log..."
                          className="rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3 py-1.5 text-xs text-slate-900 dark:text-[#EBF2FF]"
                        />
                        <button
                          type="button"
                          disabled={revealReason.trim().length < 4}
                          onClick={() => {
                            revealWelfareIdentity(selected.id, revealReason);
                            setShowRevealPrompt(false);
                          }}
                          className="rounded-lg bg-[#FF4D5E] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          Confirm Reveal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowRevealPrompt(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF4D5E] bg-[#FF4D5E]/10 px-3.5 py-2 text-xs font-bold text-[#DC2626] dark:text-[#FF4D5E] hover:bg-[#FF4D5E]/20 whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Reveal identity (Audit logged)
                      </button>
                    )
                  )}
                </div>

                {/* Original Unredacted Message + AI Summary */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      ORIGINAL UNREDACTED MESSAGE (ICC ONLY)
                    </div>
                    <p className="mt-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-3.5 text-sm leading-relaxed text-slate-900 dark:text-[#EBF2FF]">
                      {selected.originalMessage}
                    </p>
                    {selected.redactedMessage && (
                      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <strong>Helpdesk redacted view:</strong> {selected.redactedMessage}
                      </p>
                    )}
                  </div>
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      AI ADVISORY SUMMARY &amp; TRANSLATION
                    </div>
                    <div className="mt-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 space-y-2">
                      <p>
                        <strong>Translation:</strong>{' '}
                        {selected.aiTriage?.englishTranslation ?? selected.originalMessage}
                      </p>
                      {selected.aiTriage?.why && (
                        <p>
                          <strong>Signal:</strong> {selected.aiTriage.why}
                        </p>
                      )}
                      {selected.accusedStaffName && (
                        <p>
                          <strong>Named staff/faculty:</strong> {selected.accusedStaffName} ({selected.accusedDepartment})
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* C3 + C4: Safety Intake Neutral Analysis & Timetable Check */}
                {selected.safetyIntake && (
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#0284C7] dark:text-[#22E3FF]">
                        SAFETY INTAKE &amp; NEUTRAL COMPLETENESS CHECKLIST
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-[#EBF2FF]">
                        {selected.safetyIntake.harassmentType} · Evidence completeness:{' '}
                        {selected.safetyIntake.evidenceStrength}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3 text-slate-700 dark:text-slate-300">
                      <div>
                        <strong>Location:</strong> {selected.safetyIntake.locationRoom}
                      </div>
                      <div>
                        <strong>Date &amp; Window:</strong> {selected.safetyIntake.incidentDate}{' '}
                        {selected.safetyIntake.startTime}–{selected.safetyIntake.endTime}
                      </div>
                      <div>
                        <strong>Frequency:</strong> {selected.safetyIntake.frequency} ·{' '}
                        <strong>Witnesses:</strong> {selected.safetyIntake.witnesses || 'None noted'}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
                      {(
                        [
                          ['Time window', selected.safetyIntake.evidenceChecklist.timeWindowGiven],
                          ['Place given', selected.safetyIntake.evidenceChecklist.placeGiven],
                          ['Witnesses noted', selected.safetyIntake.evidenceChecklist.witnessesNoted],
                          ['Photo/screenshot', selected.safetyIntake.evidenceChecklist.photoOrScreenshot],
                          ['Prior reports', selected.safetyIntake.evidenceChecklist.priorReportsFound],
                        ] as const
                      ).map(([lbl, ok]) => (
                        <div
                          key={lbl}
                          className={`rounded-md border px-2 py-1.5 font-mono ${
                            ok
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-[#059669] dark:text-[#4DFFB0]'
                              : 'border-slate-200 dark:border-[#1C2742] text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {ok ? '✓' : '○'} {lbl}
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      Hum har report ko gambhirta se lete hain. Jaanch ke baad hi koi nirnay hota hai.
                    </p>

                    {/* C4 Timetable Check */}
                    {timetableMatches.length > 0 && (
                      <div className="border-t border-slate-200 dark:border-[#1B2540] pt-2.5 text-xs">
                        <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-700 dark:text-slate-300">
                          <Calendar className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
                          <span>SEEDED TIMETABLE CONSISTENCY HELPER ({selected.safetyIntake.locationRoom})</span>
                        </div>
                        {timetableMatches.map((slot, idx) => (
                          <div key={idx} className="mt-1 text-slate-600 dark:text-slate-300">
                            {slot.room}: {slot.startTime}–{slot.endTime} ({slot.day}) · {slot.course} ({slot.facultyName})
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* D4 Photo Evidence Gallery (Welfare can click-through quarantined evidence) */}
                {selected.photos && selected.photos.length > 0 && (
                  <PhotoEvidenceGallery
                    ticketId={selected.id}
                    photos={selected.photos}
                    viewerRole="welfare"
                  />
                )}

                {/* C5 CCTV Preservation Workflow */}
                {(selected.safetyIntake || selected.cctvPreservation || activeTab === 'evidence_cctv') && (
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#0284C7] dark:text-[#22E3FF]">
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>CCTV EVIDENCE PRESERVATION (+/- 15 MIN BUFFER)</span>
                      </div>
                      {selected.cctvPreservation && (
                        <span className="font-mono text-xs font-semibold text-[#059669] dark:text-[#4DFFB0]">
                          {selected.cctvPreservation.evidenceId} · {selected.cctvPreservation.status}
                        </span>
                      )}
                    </div>

                    {selected.cctvPreservation ? (
                      <div className="space-y-3 text-xs">
                        <div className="flex flex-wrap items-center gap-3 text-slate-700 dark:text-slate-300">
                          <span>Room: <strong>{selected.cctvPreservation.room}</strong></span>
                          <span>Date: <strong>{selected.cctvPreservation.date}</strong></span>
                          <span>Window: <strong>{selected.cctvPreservation.windowStart}–{selected.cctvPreservation.windowEnd}</strong></span>
                          {selected.cctvPreservation.footageHash && (
                            <span className="font-mono text-[#059669] dark:text-[#4DFFB0]">
                              Hash: {selected.cctvPreservation.footageHash}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {selected.cctvPreservation.status === 'Requested' && (
                            <button
                              type="button"
                              onClick={() => updateCCTVStatus(selected.id, 'Approved', currentUser?.name)}
                              className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-3 py-1.5 text-xs font-bold text-white dark:text-[#05070F]"
                            >
                              Approve Request (Send to Security)
                            </button>
                          )}
                          {selected.cctvPreservation.status === 'Footage secured' && (
                            <button
                              type="button"
                              onClick={() => updateCCTVStatus(selected.id, 'Handed to committee', currentUser?.name)}
                              className="rounded-lg bg-[#059669] dark:bg-[#4DFFB0] px-3 py-1.5 text-xs font-bold text-white dark:text-[#05070F]"
                            >
                              Mark Handed to Committee
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => extendCCTVRetention(selected.id, 30)}
                            className="rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            Extend Retention +30d
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 items-end text-xs">
                        <input
                          type="text"
                          value={cctvRoom}
                          onChange={(e) => setCctvRoom(e.target.value)}
                          placeholder="Room / Corridor"
                          className="rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-2.5 py-1.5 sm:col-span-2"
                        />
                        <input
                          type="date"
                          value={cctvDate}
                          onChange={(e) => setCctvDate(e.target.value)}
                          className="rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-2.5 py-1.5"
                        />
                        <div className="flex gap-1">
                          <input
                            type="time"
                            value={cctvStart}
                            onChange={(e) => setCctvStart(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-2 py-1.5"
                          />
                          <input
                            type="time"
                            value={cctvEnd}
                            onChange={(e) => setCctvEnd(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-2 py-1.5"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            requestCCTVPreservation(selected.id, cctvRoom, cctvDate, cctvStart, cctvEnd)
                          }
                          className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-3 py-1.5 font-bold text-white dark:text-[#05070F]"
                        >
                          Request CCTV Preservation
                        </button>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Security receives only room, date, +/- 15 min window &amp; Evidence ID. Auto-expiry after 30 days.
                    </p>
                  </div>
                )}

                {/* B4: Right to Respond (Send Anonymized Allegation Summary & Compare Side-by-Side) */}
                {(selected.isFacultyConcern || selected.accusedStaffId) && (
                  <div className="rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/5 p-4 space-y-3">
                    <div className="font-mono text-xs font-bold text-[#D97706] dark:text-[#FFB020]">
                      RIGHT TO RESPOND (SIDE-BY-SIDE COMMITTEE REVIEW)
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-white dark:bg-[#0B1020] p-3 text-xs space-y-1.5">
                        <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          COMPLAINANT STATEMENT
                        </div>
                        <p className="text-slate-800 dark:text-slate-200">{selected.originalMessage}</p>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-white dark:bg-[#0B1020] p-3 text-xs space-y-1.5">
                        <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          FACULTY / RESPONDENT STATEMENT
                        </div>
                        {selected.facultyResponse ? (
                          <p className="text-slate-800 dark:text-slate-200">{selected.facultyResponse}</p>
                        ) : (
                          <p className="italic text-slate-500 dark:text-slate-400">
                            {selected.allegationSummary
                              ? 'Allegation summary sent; awaiting written response from faculty member.'
                              : 'Send an anonymized Allegation Summary below (no complainant identity exposed).'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Anonymized Allegation Summary (no complainant name/ID)
                      </label>
                      <textarea
                        rows={2}
                        value={allegationDraft}
                        onChange={(e) => setAllegationDraft(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] p-2.5 text-xs text-slate-900 dark:text-[#EBF2FF]"
                      />
                      <button
                        type="button"
                        disabled={!allegationDraft.trim()}
                        onClick={() => sendAllegationSummary(selected.id, allegationDraft.trim())}
                        className="rounded-lg bg-[#D97706] dark:bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-white dark:text-[#05070F] disabled:opacity-50"
                      >
                        {selected.allegationSummary
                          ? 'Update & Resend Allegation Summary'
                          : 'Send Anonymized Allegation Summary'}
                      </button>
                    </div>
                  </div>
                )}

                {/* B5: Confidential Support & Accommodations Checklist */}
                <div className="rounded-xl border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-4 space-y-3">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#059669] dark:text-[#4DFFB0]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>CONFIDENTIAL SUPPORT &amp; ACCOMMODATIONS CHECKLIST</span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        For Student Complainant / Reporter
                      </div>
                      {STUDENT_SUPPORT_OPTIONS.map((opt) => {
                        const existing = (selected.supportAccommodations ?? []).find(
                          (s) => s.label === opt && s.targetRole === 'student'
                        );
                        return (
                          <div key={opt} className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                              <input
                                type="checkbox"
                                checked={Boolean(existing)}
                                onChange={() => toggleSupportAccommodation(selected.id, opt, 'student')}
                              />
                              <span>{opt}</span>
                            </label>
                            {existing && (
                              <select
                                value={existing.status}
                                onChange={(e) =>
                                  updateSupportStatus(
                                    selected.id,
                                    existing.id,
                                    e.target.value as SupportAccommodationStatus
                                  )
                                }
                                className="rounded border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-1.5 py-0.5 font-mono text-[11px]"
                              >
                                {SUPPORT_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        For Faculty Member
                      </div>
                      {FACULTY_SUPPORT_OPTIONS.map((opt) => {
                        const existing = (selected.supportAccommodations ?? []).find(
                          (s) => s.label === opt && s.targetRole === 'faculty'
                        );
                        return (
                          <div key={opt} className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                              <input
                                type="checkbox"
                                checked={Boolean(existing)}
                                onChange={() => toggleSupportAccommodation(selected.id, opt, 'faculty')}
                              />
                              <span>{opt}</span>
                            </label>
                            {existing && (
                              <select
                                value={existing.status}
                                onChange={(e) =>
                                  updateSupportStatus(
                                    selected.id,
                                    existing.id,
                                    e.target.value as SupportAccommodationStatus
                                  )
                                }
                                className="rounded border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-1.5 py-0.5 font-mono text-[11px]"
                              >
                                {SUPPORT_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* B6: Careful Committee Outcomes */}
                <div className="rounded-xl border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-4 space-y-2.5 text-xs">
                  <div className="font-mono font-bold text-slate-800 dark:text-[#EBF2FF]">
                    COMMITTEE OUTCOME RECORDING (HUMAN DECISION ONLY)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    &ldquo;Not substantiated&rdquo; never means &ldquo;false&rdquo;. &ldquo;Malicious complaint&rdquo; requires an explicit committee finding with mandatory written reasoning and is never AI-suggested.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={outcomeChoice}
                      onChange={(e) => setOutcomeChoice(e.target.value as CaseOutcome)}
                      className="rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-3 py-2 font-medium"
                    >
                      {OUTCOME_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={outcomeReason}
                      onChange={(e) => setOutcomeReason(e.target.value)}
                      placeholder={
                        outcomeChoice === 'Malicious complaint (Committee finding)'
                          ? 'Mandatory written committee reason...'
                          : 'Optional committee summary note...'
                      }
                      className="rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-3 py-2 sm:col-span-2"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => recordCommitteeOutcome(selected.id, outcomeChoice, outcomeReason)}
                    className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-3.5 py-1.5 font-bold text-white dark:text-[#05070F]"
                  >
                    Record Committee Outcome
                  </button>
                </div>

                {/* Private Notes Box + Supportive Update */}
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200 dark:border-[#1B2540] pt-4 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor="welfare-private-notes"
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      Private Welfare Desk Notes (Hidden from student &amp; general staff)
                    </label>
                    <textarea
                      id="welfare-private-notes"
                      rows={3}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Record confidential committee intake notes, CCTV requests, or counsellor follow-up..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] p-3 text-xs text-slate-900 dark:text-[#EBF2FF]"
                    />
                    <button
                      type="button"
                      onClick={() => saveWelfareNotes(selected.id, notesDraft)}
                      className="mt-2 rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]"
                    >
                      Save Private Notes
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="welfare-student-reply"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Supportive Update for Complainant
                    </label>
                    <textarea
                      id="welfare-student-reply"
                      rows={3}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="e.g. Counsellor / ICC team has initiated confidential support..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] p-3 text-xs text-slate-900 dark:text-[#EBF2FF]"
                    />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateTicketStatus(
                            selected.id,
                            'In Progress',
                            replyDraft.trim() || 'Welfare Desk team has started confidential action.'
                          )
                        }
                        className="rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Mark In Progress
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateTicketStatus(
                            selected.id,
                            'Resolved',
                            replyDraft.trim() || 'Welfare intervention completed. Please confirm if you feel safe.'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#059669] dark:bg-[#4DFFB0] px-3 py-1.5 text-xs font-bold text-white dark:text-[#05070F]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark Resolved
                      </button>
                    </div>
                  </div>
                </div>

                {/* Case Timeline */}
                <div className="border-t border-slate-200 dark:border-[#1B2540] pt-4">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CASE AUDIT TIMELINE</span>
                  </div>
                  <ol className="mt-3 space-y-2">
                    {selected.timeline.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-[#18223C] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-[#EBF2FF]">
                            {entry.actorName}:{' '}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">{entry.action}</span>
                          {entry.detail && (
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.detail}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {formatExactTime(entry.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4 text-xs text-slate-500 dark:text-slate-400">
        {PROTOTYPE_POLICY_NOTICE}
      </div>
    </main>
  );
}
