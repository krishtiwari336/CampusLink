import { useState } from 'react';
import { CheckCircle2, MessageSquareWarning, PhoneCall } from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';
import { HELPLINES } from '../utils/helpers';

export function buildSecuritySmsHref(roomHint?: string, timeStr?: string): string {
  const cleanRoom = roomHint?.trim() || 'Campus (exact room unknown)';
  const timeVal =
    timeStr ||
    new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  const body = `CampusLink Emergency Alert - Room/Location: ${cleanRoom} | Time: ${timeVal} | Urgent: need help.`;
  return `sms:+911120000181?body=${encodeURIComponent(body)}`;
}

interface EmergencyHelpModalProps {
  open: boolean;
  onClose: () => void;
  defaultLocationHint?: string;
}

export function EmergencyHelpModal({
  open,
  onClose,
  defaultLocationHint = '',
}: EmergencyHelpModalProps) {
  const { currentUser, isOnline, triggerSecurityAlert } = useCampusStore();
  const [helpLocation, setHelpLocation] = useState(defaultLocationHint);
  const [securityAlerted, setSecurityAlerted] = useState(false);

  if (!open) return null;

  const effectiveRoom =
    helpLocation.trim() || currentUser?.departmentOrRoom || 'Campus (exact room unknown)';
  const smsHref = buildSecuritySmsHref(effectiveRoom);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-now-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="animate-page-enter w-full max-w-lg rounded-xl border border-[#FF4D5E]/50 bg-white dark:bg-[#0B1020] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="help-now-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]"
            >
              You are not alone. Immediate help is available.
            </h2>
            <p className="mt-1 text-xs font-medium text-[#0284C7] dark:text-[#22E3FF]">
              Mobile network se call aur SMS chalte hain, Wi-Fi ki zarurat nahi.
            </p>
          </div>
          {!isOnline && (
            <span className="font-mono text-[11px] font-bold text-[#D97706] dark:text-[#FFB020] whitespace-nowrap">
              Offline Mode
            </span>
          )}
        </div>

        {/* Large Offline-Ready Tel Buttons for 112 and 181 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <a
            href="tel:112"
            className="flex items-center justify-between rounded-xl border-2 border-[#FF4D5E] bg-[#FF4D5E]/15 p-4 hover:bg-[#FF4D5E]/25 transition-colors"
          >
            <div>
              <div className="font-mono text-xs font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                CALL EMERGENCY
              </div>
              <div className="font-display text-3xl font-bold text-slate-900 dark:text-[#EBF2FF]">
                {HELPLINES.emergency.number}
              </div>
            </div>
            <PhoneCall className="h-7 w-7 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
          </a>

          <a
            href="tel:181"
            className="flex items-center justify-between rounded-xl border-2 border-[#FFB020] bg-[#FFB020]/15 p-4 hover:bg-[#FFB020]/25 transition-colors"
          >
            <div>
              <div className="font-mono text-xs font-bold text-[#D97706] dark:text-[#FFB020]">
                WOMEN HELPLINE
              </div>
              <div className="font-display text-3xl font-bold text-slate-900 dark:text-[#EBF2FF]">
                {HELPLINES.womenHelpline.number}
              </div>
            </div>
            <PhoneCall className="h-7 w-7 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
          </a>
        </div>

        {/* Room Hint + Send SMS to Campus Security (sms: prefilled link) */}
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-3.5 space-y-3">
          <div>
            <label
              htmlFor="emergency-room-hint"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Room / Location (optional — pre-fills SMS &amp; Campus Security alert)
            </label>
            <input
              id="emergency-room-hint"
              type="text"
              value={helpLocation}
              onChange={(e) => setHelpLocation(e.target.value)}
              placeholder="e.g., Library gate / LH-104 / Hostel Block B"
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-3 py-2 text-xs text-slate-900 dark:text-[#EBF2FF]"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <a
              href={smsHref}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D97706] dark:bg-[#FFB020] px-3.5 py-2.5 text-xs font-bold text-white dark:text-[#05070F] hover:opacity-95"
            >
              <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
              <span>Send SMS to Campus Security</span>
            </a>

            {securityAlerted ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-[#059669] dark:text-[#4DFFB0]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Security Officer alerted.</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerSecurityAlert(effectiveRoom);
                  setSecurityAlerted(true);
                }}
                className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-3.5 py-2.5 text-xs font-bold text-white dark:text-[#05070F]"
              >
                {isOnline ? 'Alert campus security' : 'Queue security alert'}
              </button>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setSecurityAlerted(false);
              onClose();
            }}
            className="rounded-lg border border-slate-300 dark:border-[#243252] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
