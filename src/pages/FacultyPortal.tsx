import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  FileText,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { runAITriage } from '../ai/gemini';
import { detectWizardIntentSwitchLocal } from '../ai/localEngine';
import { OrbitalLoader } from '../components/OrbitalLoader';
import { PhotoEvidenceGallery } from '../components/PhotoEvidenceGallery';
import { PhotoEvidenceInput } from '../components/PhotoEvidenceInput';
import { RaiseConcernWizard } from '../components/RaiseConcernWizard';
import { RoleTooltip } from '../components/RoleTooltip';
import { StatusProgressLine, plainStatusExplanation } from '../components/StatusProgressLine';
import { useCampusStore } from '../store/useCampusStore';
import type { PhotoAttachment, WizardCategoryChoice } from '../types';
import { PROTOTYPE_POLICY_NOTICE, formatExactTime, formatRelativeTime, priorityColors } from '../utils/helpers';

export function FacultyPortal() {
  const {
    currentUser,
    tickets,
    createTicket,
    submitFacultyResponse,
    setAiEngineMode,
    addToast,
  } = useCampusStore();

  const [activeTile, setActiveTile] = useState<WizardCategoryChoice | null>(null);
  const [quickMessage, setQuickMessage] = useState('');
  const [quickPhotos, setQuickPhotos] = useState<PhotoAttachment[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Right to Respond state keyed by ticketId
  const [responseDrafts, setResponseDrafts] = useState<Record<string, string>>({});

  const myRaisedConcerns = useMemo(() => {
    if (!currentUser) return [];
    return tickets
      .filter((t) => t.studentId === currentUser.id && t.raisedByRole === 'faculty')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [tickets, currentUser]);

  // B4: Faculty member can ONLY see cases where they are accused AND Welfare Desk explicitly sent an Allegation Summary.
  // They CANNOT see complainant identity, original message, AI analysis, or any other cases.
  const rightToRespondCases = useMemo(() => {
    if (!currentUser) return [];
    return tickets
      .filter((t) => t.accusedStaffId === currentUser.id && Boolean(t.allegationSummary))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [tickets, currentUser]);

  const intentSwitch = useMemo(() => {
    if (quickMessage.trim().length < 10 || !currentUser) return { suggestedFlow: null, promptMessage: null };
    return detectWizardIntentSwitchLocal(quickMessage, 'faculty');
  }, [quickMessage, currentUser]);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !quickMessage.trim() || submitting) return;
    setSubmitting(true);
    try {
      const triage = await runAITriage(quickMessage.trim(), []);
      setAiEngineMode(triage.engine);
      const created = createTicket({
        studentId: currentUser.id,
        studentName: currentUser.name,
        originalMessage: quickMessage.trim(),
        category: triage.category,
        priority: triage.priority,
        sensitivity: triage.sensitivity,
        handoffReady: true,
        clarifierLog: [],
        aiTriage: triage,
        raisedByRole: 'faculty',
        facultyConcernType: 'faculty_facility',
        photos: quickPhotos,
      });
      setQuickMessage('');
      setQuickPhotos([]);
      if (created.syncStatus !== 'Pending sync') {
        addToast(
          'success',
          `Submitted as ${created.maskedSenderCode ?? 'Faculty'} (${created.id}). Identity stays masked from general helpdesk.`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-7 space-y-6">
      <RoleTooltip role="faculty" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
            Faculty Workspace · {currentUser?.title} ({currentUser?.departmentCode})
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            Masked Concern Portal &amp; Right to Respond
          </h1>
        </div>

        <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/5 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-1.5 font-semibold text-[#0284C7] dark:text-[#22E3FF]">
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Identity Masked from Helpdesk</span>
          </div>
          <div className="mt-0.5 text-[11px]">
            Your reports appear as <span className="font-mono">Faculty #F-xxxx</span> with names auto-redacted.
          </div>
        </div>
      </div>

      {/* MODULE A: Guided Concern Entry (4 tiles for Faculty) */}
      <RaiseConcernWizard
        role="faculty"
        selectedFlow={activeTile}
        onSelectFlow={setActiveTile}
        onCompletedTicket={(created) => {
          setActiveTile(null);
          addToast(
            created.welfareRouted ? 'warning' : 'success',
            `${created.id} submitted (${created.maskedSenderCode ?? 'Masked'}).`
          );
        }}
      />

      {/* Quick Facility / General Concern Form */}
      {activeTile === 'faculty_facility' && (
        <section className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
                Facility / Classroom Problem · Masked as Faculty #F-xxxx
              </div>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                Describe classroom, lab, or campus facility issue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveTile(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Close
            </button>
          </div>

          <form onSubmit={handleQuickSubmit} className="space-y-4">
            <textarea
              rows={3}
              value={quickMessage}
              onChange={(e) => setQuickMessage(e.target.value)}
              placeholder="e.g. Academic Block A Room 201 smartboard & projector mic failed before class..."
              className="w-full rounded-xl border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] p-3.5 text-sm text-slate-900 dark:text-[#EBF2FF]"
            />

            {intentSwitch.suggestedFlow && intentSwitch.promptMessage && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FFB020]/50 bg-[#FFB020]/10 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-900 dark:text-[#EBF2FF]">
                  {intentSwitch.promptMessage}
                </span>
                <span className="font-mono text-[11px] text-[#D97706] dark:text-[#FFB020]">
                  Tip: Use the &ldquo;Harassment / Unfair Treatment&rdquo; or &ldquo;Safety&rdquo; tile above for confidential ICC routing.
                </span>
              </div>
            )}

            <PhotoEvidenceInput
              complaintText={quickMessage}
              photos={quickPhotos}
              onChange={setQuickPhotos}
              compact
            />

            {submitting ? (
              <OrbitalLoader compact label="Submitting masked report…" />
            ) : (
              <button
                type="submit"
                disabled={!quickMessage.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-bold text-white dark:text-[#05070F] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Submit Masked Facility Concern</span>
              </button>
            )}
          </form>
        </section>
      )}

      {/* B4: RIGHT TO RESPOND (FAIRNESS) */}
      <section className="rounded-xl border border-[#FFB020]/40 bg-white dark:bg-[#0B1020] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1B2540] pb-3">
          <div>
            <div className="font-mono text-xs font-semibold text-[#D97706] dark:text-[#FFB020]">
              Module B4 · Right to Respond (Anonymized Notice)
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
              Welfare &amp; Grievance Desk Notices ({rightToRespondCases.length})
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Complainant identity, AI notes &amp; other cases are never shown</span>
          </div>
        </div>

        {rightToRespondCases.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No active allegation summaries awaiting your response.
          </p>
        ) : (
          <div className="space-y-4">
            {rightToRespondCases.map((c) => {
              const draftVal = responseDrafts[c.id] ?? c.facultyResponse ?? '';
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-[#D97706] dark:text-[#FFB020]">
                      Case Reference: {c.id} · Sent {c.allegationSentAt ? formatExactTime(c.allegationSentAt) : formatRelativeTime(c.updatedAt)}
                    </span>
                    {c.recusalApplied && (
                      <span className="font-mono text-[11px] text-[#059669] dark:text-[#4DFFB0]">
                        Department Recusal Applied · Independent Reviewer Assigned
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      ANONYMIZED ALLEGATION SUMMARY (FROM WELFARE &amp; GRIEVANCE DESK)
                    </div>
                    <p className="mt-1 rounded-lg border border-slate-200 dark:border-[#243252] bg-white dark:bg-[#0B1020] p-3 text-sm text-slate-900 dark:text-[#EBF2FF]">
                      {c.allegationSummary}
                    </p>
                  </div>

                  {c.facultyResponse ? (
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#059669] dark:text-[#4DFFB0]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Your Written Response Submitted ({c.facultyRespondedAt ? formatExactTime(c.facultyRespondedAt) : 'Recorded'})</span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200">{c.facultyResponse}</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label
                        htmlFor={`resp-${c.id}`}
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Submit Your Written Statement / Context</span>
                      </label>
                      <textarea
                        id={`resp-${c.id}`}
                        rows={3}
                        value={draftVal}
                        onChange={(e) =>
                          setResponseDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Share factual timeline, evaluation rubric records, or clarifying context for the committee..."
                        className="w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] p-3 text-xs text-slate-900 dark:text-[#EBF2FF]"
                      />
                      <button
                        type="button"
                        disabled={!draftVal.trim()}
                        onClick={() => submitFacultyResponse(c.id, draftVal.trim())}
                        className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-bold text-white dark:text-[#05070F] disabled:opacity-50"
                      >
                        Submit Statement to Committee
                      </button>
                    </div>
                  )}

                  {/* Support & Accommodations assigned to faculty if any */}
                  {(c.supportAccommodations?.filter((s) => s.targetRole === 'faculty').length ?? 0) > 0 && (
                    <div className="border-t border-slate-200 dark:border-[#1B2540] pt-2.5 text-xs">
                      <div className="font-mono text-[11px] font-semibold text-[#0284C7] dark:text-[#22E3FF]">
                        SUPPORT &amp; ACCOMMODATIONS (FACULTY)
                      </div>
                      <ul className="mt-1 space-y-1">
                        {c.supportAccommodations
                          ?.filter((s) => s.targetRole === 'faculty')
                          .map((s) => (
                            <li key={s.id} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                              <span>{s.label}</span>
                              <span className="font-mono text-[11px] text-[#059669] dark:text-[#4DFFB0]">
                                {s.status}
                              </span>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* MY RAISED CONCERNS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
            My Raised Concerns ({myRaisedConcerns.length})
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            Helpdesk sees redacted text &amp; masked ID only
          </span>
        </div>

        {myRaisedConcerns.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No concerns raised yet from this faculty account.
          </div>
        ) : (
          <div className="space-y-4">
            {myRaisedConcerns.map((t) => {
              const pCol = priorityColors(t.priority);
              const facultySupports = (t.supportAccommodations ?? []).filter(
                (s) => s.targetRole === 'faculty'
              );

              return (
                <article
                  key={t.id}
                  className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-slate-900 dark:text-[#EBF2FF]">
                          {t.id}
                        </span>
                        <span>·</span>
                        <span className="font-mono text-[#0284C7] dark:text-[#22E3FF]">
                          {t.maskedSenderCode ?? 'Faculty #F-xxxx'}
                        </span>
                        <span>·</span>
                        <span>{t.category}</span>
                        <span>·</span>
                        <span className={`font-mono font-semibold ${pCol.text}`}>
                          {t.priority}
                        </span>
                        {t.syncStatus === 'Pending sync' && (
                          <>
                            <span>·</span>
                            <span className="font-mono font-semibold text-[#D97706] dark:text-[#FFB020]">
                              Pending sync
                            </span>
                          </>
                        )}
                        {t.offlineTriaged && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              Triaged offline, re-check when online
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-2 text-sm font-medium text-slate-900 dark:text-[#EBF2FF]">
                        {t.originalMessage}
                      </p>
                      {t.redactedMessage && (
                        <div className="mt-1.5 rounded-md border border-slate-200 dark:border-[#1B2540] bg-slate-50 dark:bg-[#070B16] px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold">Helpdesk sees: </span>
                          {t.redactedMessage}
                        </div>
                      )}
                    </div>

                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatRelativeTime(t.createdAt)}
                    </span>
                  </div>

                  <StatusProgressLine status={t.status} />

                  <div className="rounded-lg border border-slate-200 dark:border-[#1B2540] bg-slate-50 dark:bg-[#070B16] px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                    {plainStatusExplanation(t.status, t.receivingTeam)}
                  </div>

                  {t.photos && t.photos.length > 0 && (
                    <PhotoEvidenceGallery ticketId={t.id} photos={t.photos} viewerRole="faculty" />
                  )}

                  {facultySupports.length > 0 && (
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 font-mono font-semibold text-[#0284C7] dark:text-[#22E3FF]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>SUPPORT &amp; ACCOMMODATIONS STATUS</span>
                      </div>
                      {facultySupports.map((s) => (
                        <div key={s.id} className="flex items-center justify-between text-slate-800 dark:text-slate-200">
                          <span>{s.label}</span>
                          <span className="font-mono font-semibold text-[#059669] dark:text-[#4DFFB0]">
                            {s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {t.outcome && (
                    <div className="rounded-lg border border-slate-200 dark:border-[#1B2540] bg-slate-50 dark:bg-[#070B16] px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-800 dark:text-[#EBF2FF]">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Committee Outcome: {t.outcome}</span>
                      </div>
                      {t.outcome === 'Not substantiated' && (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Note: &ldquo;Not substantiated&rdquo; means available records did not establish the allegation; it does not label any party as making a false report.
                        </p>
                      )}
                    </div>
                  )}

                  {t.staffReply && (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-[#059669] dark:text-[#4DFFB0]">
                        Desk Update:{' '}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200">{t.staffReply}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
        <span>{PROTOTYPE_POLICY_NOTICE}</span>
      </div>
    </main>
  );
}
