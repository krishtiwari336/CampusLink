import { HelpCircle, X } from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';
import type { UserRole } from '../types';

const ROLE_TIPS: Record<UserRole, { title: string; body: string }> = {
  student: {
    title: 'Quick Tip for Students',
    body: 'Write in Hindi, English, or Hinglish — or tap the mic to speak. If anything is missing, CampusLink asks up to 3 quick questions before routing.',
  },
  staff: {
    title: 'Quick Tip for Helpdesk Staff',
    body: 'Click any satellite dot on the Campus Radar or a ticket row. Review the original student message on the left, edit or accept AI suggestions on the right, and click Approve Routing.',
  },
  welfare: {
    title: 'Welfare & Grievance Desk (ICC) Protocol',
    body: 'Sensitive complaints, women safety reports, and faculty concerns bypass general helpdesk staff with identities masked. Use "Reveal Identity" only with a reason — every reveal is audit-logged.',
  },
  faculty: {
    title: 'Faculty Fairness & Privacy Shield',
    body: 'Your raised concerns appear to Helpdesk as "Faculty #F-xxxx" with names auto-redacted. Under Right to Respond, you only see anonymized allegation summaries without complainant identity.',
  },
  security: {
    title: 'Security / CCTV Privacy Protocol',
    body: 'You see only room, date, time window (+/- 15m), and Evidence ID for preservation requests — never reporter identity, accused identity, or complaint details.',
  },
};

export function RoleTooltip({ role }: { role: UserRole }) {
  const { dismissedTooltips, dismissTooltip } = useCampusStore();

  if (dismissedTooltips[role]) return null;
  const tip = ROLE_TIPS[role];

  return (
    <div className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-4 py-3 text-sm">
      <div className="flex items-start gap-2.5">
        <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
        <div>
          <span className="font-semibold text-slate-900 dark:text-[#EBF2FF]">{tip.title}: </span>
          <span className="text-slate-700 dark:text-slate-300">{tip.body}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => dismissTooltip(role)}
        aria-label="Dismiss tip"
        className="shrink-0 rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#22E3FF]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
