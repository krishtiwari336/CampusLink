import type { TicketStatus } from '../types';

const STEPS = [
  { key: 'Received', label: 'Received' },
  { key: 'Assigned', label: 'Assigned' },
  { key: 'In Progress', label: 'In Progress' },
  { key: 'Resolved', label: 'Resolved' },
  { key: 'Confirmed', label: 'Confirmed' },
] as const;

function stepIndexForStatus(status: TicketStatus): number {
  switch (status) {
    case 'New':
      return 0;
    case 'Assigned':
      return 1;
    case 'In Progress':
    case 'Reopened':
      return 2;
    case 'Awaiting Student Confirmation':
    case 'Resolved':
      return 3;
    case 'Closed':
      return 4;
    default:
      return 0;
  }
}

export function plainStatusExplanation(status: TicketStatus, team?: string): string {
  switch (status) {
    case 'New':
      return 'Helpdesk received your request and is reviewing the right team.';
    case 'Assigned':
      return `Assigned to ${team || 'the campus team'} with clear instructions.`;
    case 'In Progress':
      return `${team || 'The receiving team'} is actively working on this right now.`;
    case 'Awaiting Student Confirmation':
      return 'Marked resolved by staff — please confirm below if it is actually fixed.';
    case 'Reopened':
      return 'Reopened and escalated because the issue was not fully resolved.';
    case 'Resolved':
      return 'Resolution completed.';
    case 'Closed':
      return 'Confirmed fixed and closed.';
  }
}

export function StatusProgressLine({ status }: { status: TicketStatus }) {
  const activeIdx = stepIndexForStatus(status);
  const progressPct = (activeIdx / (STEPS.length - 1)) * 100;
  const isReopened = status === 'Reopened';

  return (
    <div className="w-full py-2">
      <div className="relative flex items-center justify-between">
        {/* Track background */}
        <div
          aria-hidden="true"
          className="absolute left-2 right-2 top-2.5 h-0.5 bg-slate-200 dark:bg-slate-800"
        />
        {/* Active progress bar using scaleX transform */}
        <div
          aria-hidden="true"
          className={`absolute left-2 right-2 top-2.5 h-0.5 origin-left transition-transform duration-300 ${
            isReopened ? 'bg-[#FF4D5E]' : 'bg-[#0284C7] dark:bg-[#22E3FF]'
          }`}
          style={{ transform: `scaleX(${progressPct / 100})` }}
        />

        {STEPS.map((step, idx) => {
          const done = idx <= activeIdx;
          const current = idx === activeIdx;
          return (
            <div key={step.key} className="relative z-10 flex flex-col items-center">
              <div
                className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-mono font-semibold transition-transform duration-200 ${
                  done
                    ? isReopened && current
                      ? 'border-[#FF4D5E] bg-[#FF4D5E] text-white'
                      : 'border-[#0284C7] bg-[#0284C7] text-white dark:border-[#22E3FF] dark:bg-[#22E3FF] dark:text-[#05070F]'
                    : 'border-slate-300 bg-white text-slate-500 dark:border-slate-700 dark:bg-[#0B1020] dark:text-slate-500'
                }`}
              >
                {idx + 1}
              </div>
              <span
                className={`mt-1.5 text-[11px] font-medium whitespace-nowrap ${
                  current
                    ? 'text-slate-900 dark:text-[#EBF2FF]'
                    : done
                    ? 'text-slate-700 dark:text-slate-300'
                    : 'text-slate-500 dark:text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
