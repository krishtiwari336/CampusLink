import { useMemo } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { RoleTooltip } from '../components/RoleTooltip';
import { useCampusStore } from '../store/useCampusStore';
import { PROTOTYPE_POLICY_NOTICE, formatExactTime, formatRelativeTime } from '../utils/helpers';

const CCTV_STAGE_ORDER = [
  'Requested',
  'Approved',
  'Camera verified working',
  'Footage secured',
  'Handed to committee',
] as const;

export function SecurityPortal() {
  const {
    currentUser,
    tickets,
    securityAlerts,
    acknowledgeSecurityAlert,
    updateCCTVStatus,
  } = useCampusStore();

  // C5 Strict Privacy Rule: Security sees ONLY tickets with a cctvPreservation record,
  // and ONLY renders Evidence ID, room, date, +/- 15m time window, status, footage hash, and expiry.
  // NEVER show student name, accused faculty name, or complaint message text.
  const preservationRequests = useMemo(() => {
    return tickets
      .filter((t) => Boolean(t.cctvPreservation))
      .sort(
        (a, b) =>
          new Date(b.cctvPreservation!.requestedAt).getTime() -
          new Date(a.cctvPreservation!.requestedAt).getTime()
      );
  }, [tickets]);

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-7 space-y-6">
      <RoleTooltip role="security" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
            Security &amp; CCTV Control Room · {currentUser?.name ?? 'Mr. Singh'}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            CCTV Preservation &amp; Live Campus Alerts
          </h1>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] px-4 py-2 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
          <span>Zero identities or complaint details exposed here</span>
        </div>
      </div>

      {/* Live "I need help now" Campus Security Alerts */}
      {securityAlerts.length > 0 && (
        <section className="rounded-xl border border-[#FF4D5E]/45 bg-[#FF4D5E]/10 p-5 space-y-3">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#DC2626] dark:text-[#FF4D5E]">
            <Radio className="h-4 w-4 animate-pulse" aria-hidden="true" />
            <span>LIVE &ldquo;I NEED HELP NOW&rdquo; SECURITY DISPATCH ALERTS ({securityAlerts.length})</span>
          </div>

          <div className="space-y-2.5">
            {securityAlerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FF4D5E]/30 bg-white dark:bg-[#0B1020] p-3.5 text-xs"
              >
                <div>
                  <div className="font-mono font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                    {alert.id} · {alert.status.toUpperCase()} · {formatRelativeTime(alert.createdAt)}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
                    Location hint: {alert.locationHint}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Reporter identity withheld for privacy. Dispatch patrol immediately.
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {alert.status === 'Active' && (
                    <button
                      type="button"
                      onClick={() => acknowledgeSecurityAlert(alert.id, 'Acknowledged')}
                      className="rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]"
                    >
                      Acknowledge
                    </button>
                  )}
                  {alert.status !== 'Dispatched' && (
                    <button
                      type="button"
                      onClick={() => acknowledgeSecurityAlert(alert.id, 'Dispatched')}
                      className="rounded-lg bg-[#DC2626] dark:bg-[#FF4D5E] px-3 py-1.5 font-bold text-white"
                    >
                      Mark Patrol Dispatched
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CCTV Preservation Requests List (Strictly room, date, +/-15m window, Evidence ID) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
            Preservation Requests ({preservationRequests.length})
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            +/- 15 min buffered windows · Auto-expiry after 30 days
          </span>
        </div>

        {preservationRequests.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-10 text-center">
            <Camera className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-[#EBF2FF]">
              No active CCTV preservation requests
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              When Welfare &amp; Grievance Desk requests footage preservation, the room and time window appear here without any identities.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {preservationRequests.map((ticket) => {
              const rec = ticket.cctvPreservation!;
              const currentIdx = CCTV_STAGE_ORDER.indexOf(
                rec.status as (typeof CCTV_STAGE_ORDER)[number]
              );

              return (
                <article
                  key={rec.evidenceId}
                  className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs font-bold text-[#0284C7] dark:text-[#22E3FF]">
                        Evidence ID: {rec.evidenceId} · Case Ref: {ticket.id}
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                        Location / Camera Zone: {rec.room}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
                          Date: {rec.date}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-[#EBF2FF]">
                          Window (+/- 15m): {rec.windowStart} – {rec.windowEnd}
                        </span>
                      </div>
                    </div>

                    <div className="text-right text-xs">
                      <div className="font-mono font-bold text-[#059669] dark:text-[#4DFFB0]">
                        Status: {rec.status}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Auto-expiry: {new Date(rec.expiresAt).toLocaleDateString('en-IN')}
                        {rec.extendedByDays ? ` (+${rec.extendedByDays}d ext)` : ' (30d policy)'}
                      </div>
                    </div>
                  </div>

                  {/* Lifecycle Status Chips */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {CCTV_STAGE_ORDER.map((stage, i) => {
                      const done = currentIdx >= i;
                      return (
                        <div
                          key={stage}
                          className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium ${
                            done
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-[#059669] dark:text-[#4DFFB0]'
                              : 'border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] text-slate-400'
                          }`}
                        >
                          <div className="font-mono text-[10px] font-bold">0{i + 1}</div>
                          <div className="mt-0.5">{stage}</div>
                        </div>
                      );
                    })}
                  </div>

                  {rec.footageHash && (
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/5 px-3.5 py-2 font-mono text-xs text-slate-800 dark:text-slate-200">
                      Secured Custody Digest: <strong>{rec.footageHash}</strong> · Secured at{' '}
                      {rec.securedAt ? formatExactTime(rec.securedAt) : 'Logged'}
                    </div>
                  )}

                  {/* Actions for Security Officer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-[#1B2540] pt-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Only Welfare &amp; Grievance Desk committee officers may view secured footage or request extensions.
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(rec.status === 'Requested' || rec.status === 'Approved') && (
                        <button
                          type="button"
                          onClick={() => updateCCTVStatus(ticket.id, 'Camera verified working', currentUser?.name)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Camera verified working</span>
                        </button>
                      )}

                      {(rec.status === 'Requested' ||
                        rec.status === 'Approved' ||
                        rec.status === 'Camera verified working') && (
                        <button
                          type="button"
                          onClick={() => updateCCTVStatus(ticket.id, 'Footage secured', currentUser?.name)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-3.5 py-1.5 text-xs font-bold text-white dark:text-[#05070F]"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Secure Footage (Generate Hash)</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Rules & Prototype Notice */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
          <AlertTriangle className="h-4 w-4 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
          <span>CCTV Privacy &amp; Retention Rules</span>
        </div>
        <p>
          1. Security view never displays complainant identity, respondent identity, or complaint narrative.
          2. Access to secured footage is logged for Welfare &amp; Grievance Desk committee review only.
          3. All preserved segments carry an automatic 30-day expiry unless formally extended by the committee.
        </p>
        <p className="text-slate-500 dark:text-slate-400">{PROTOTYPE_POLICY_NOTICE}</p>
      </section>
    </main>
  );
}
