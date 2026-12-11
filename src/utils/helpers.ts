import type { EscalationLevel, ReceivingTeam, TicketCategory, TicketPriority } from '../types';

export const HELPLINES = {
  teleManas: {
    name: 'Tele-MANAS Mental Health Helpline',
    number: '14416',
    note: '24/7 free, confidential mental health support in Hindi, English & regional languages',
  },
  ugcAntiRagging: {
    name: 'UGC National Anti-Ragging Helpline',
    number: '1800-180-5522',
    note: '24/7 toll-free anti-ragging & campus safety reporting helpline',
  },
  womenHelpline: {
    name: 'Women Helpline (National)',
    number: '181',
    note: '24/7 confidential emergency & support helpline for women',
  },
  cyberCrime: {
    name: 'National Cyber Crime Helpline',
    number: '1930',
    note: '24/7 reporting for online harassment, stalking, or image abuse',
  },
  emergency: {
    name: 'Emergency Response / Campus Medical',
    number: '112',
    note: 'Immediate ambulance, police, or campus medical dispatch',
  },
} as const;

export const STUDENT_SUPPORT_OPTIONS = [
  'Section or seat change',
  'Temporary attendance relief',
  'Safe-escort on campus',
  'Counsellor session',
  'Alternative evaluator',
] as const;

export const FACULTY_SUPPORT_OPTIONS = [
  'Room or schedule change',
  'Colleague observer in class',
  'Security presence',
  'Counsellor session',
  'Leave support',
] as const;

export const PROTOTYPE_POLICY_NOTICE =
  'This is a prototype. Real CCTV, retention and committee procedures must follow the institution’s policy and applicable law.';

export function shiftMinutesHHMM(hhmm: string, deltaMinutes: number): string {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm || 'Approx';
  const total = Math.max(0, Math.min(23 * 60 + 59, parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + deltaMinutes));
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function generateDemoHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex1 = (h >>> 0).toString(16).padStart(8, '0');
  const hex2 = Math.imul(h ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return `sha256:${hex1}${hex2.toString(16).padStart(8, '0')}c4a9e1f2`;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatExactTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function stepUpPriority(current: TicketPriority): TicketPriority {
  if (current === 'Low') return 'Medium';
  if (current === 'Medium') return 'High';
  return 'Critical';
}

export function stepUpEscalation(level: EscalationLevel): EscalationLevel {
  if (level === 1) return 2;
  return 3;
}

export function escalationLabel(level: EscalationLevel): string {
  if (level === 1) return 'L1 Helpdesk';
  if (level === 2) return 'L2 Department Head';
  return 'L3 Dean / Registrar';
}

export function defaultTeamForCategory(category: TicketCategory): ReceivingTeam {
  switch (category) {
    case 'Wi-Fi/Network':
      return 'Network & IT Ops';
    case 'Hostel':
      return 'Hostel Maintenance & Warden';
    case 'Accounts/Fees':
      return 'Accounts & Finance Office';
    case 'Labs':
      return 'Lab Systems & Technical Cell';
    case 'Exams':
      return 'Examination Controller Cell';
    case 'Mess/Food':
      return 'Mess & Catering Committee';
    case 'Electrical/Maintenance':
      return 'Electrical & Civil Works';
    case 'Library':
      return 'Central Library Desk';
    case 'Transport':
      return 'Campus Transport Office';
    default:
      return 'General Administration';
  }
}

export function generateManualSteps(
  category: TicketCategory,
  team: ReceivingTeam,
  handoffText: string
): string[] {
  const trimmed = handoffText.trim();
  return [
    `Review assigned ${category} complaint routed to ${team}.`,
    trimmed
      ? `Execute primary instruction: ${trimmed}`
      : `Inspect the reported campus location and verify root cause.`,
    'Document corrective action taken and reply clearly to the student.',
    'Mark ticket Resolved so student can complete close-the-loop confirmation.',
  ];
}

export function priorityColors(priority: TicketPriority): {
  text: string;
  ring: string;
  dot: string;
  border: string;
} {
  switch (priority) {
    case 'Critical':
      return {
        text: 'text-[#DC2626] dark:text-[#FF4D5E]',
        ring: '#FF4D5E',
        dot: 'bg-[#FF4D5E]',
        border: 'border-[#FF4D5E]/40',
      };
    case 'High':
      return {
        text: 'text-[#D97706] dark:text-[#FFB020]',
        ring: '#FFB020',
        dot: 'bg-[#FFB020]',
        border: 'border-[#FFB020]/40',
      };
    case 'Medium':
      return {
        text: 'text-[#0284C7] dark:text-[#22E3FF]',
        ring: '#22E3FF',
        dot: 'bg-[#22E3FF]',
        border: 'border-[#22E3FF]/40',
      };
    default:
      return {
        text: 'text-[#059669] dark:text-[#4DFFB0]',
        ring: '#4DFFB0',
        dot: 'bg-[#4DFFB0]',
        border: 'border-[#4DFFB0]/40',
      };
  }
}
