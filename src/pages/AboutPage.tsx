import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  ChevronDown,
  GraduationCap,
  Headphones,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { UserRole } from '../types';
import { PROTOTYPE_POLICY_NOTICE } from '../utils/helpers';

const ALL_FEATURES = [
  { name: 'Role-based login', desc: 'One-click access for Students (Aman, Sara), Staff (Meghna), Welfare & Grievance Desk (Dr. Rao), Faculty (Prof. Mehta, Prof. Iyer), and Security/CCTV (Mr. Singh).' },
  { name: 'Raise a Concern wizard', desc: 'Friendly 3-tile / 4-tile entry with max 4 guided steps, Hinglish microcopy, Save draft, and gentle AI safety intent switching.' },
  { name: 'Student portal', desc: 'Single-box Hinglish/English/Hindi complaint submission, live status tracking, and Retaliation concern escalation.' },
  { name: 'Voice input', desc: 'Browser Web Speech API voice dictation tuned for Indian English (en-IN).' },
  { name: 'Missing-info clarifier', desc: 'Asks up to 3 short category-aware follow-up questions before routing.' },
  { name: 'AI triage', desc: 'Structured Gemini JSON analysis returning category, priority, summary, translation, and team.' },
  { name: 'Staff review/edit/approve', desc: 'Original message stays pinned next to editable AI suggestions for human sign-off.' },
  { name: 'Manual routing fallback', desc: 'Always-available manual dropdowns and handoff editor when AI is rejected or offline.' },
  { name: 'Priority and team assignment', desc: 'Routes across 10 campus categories and specialized receiving teams.' },
  { name: 'Handoff drafting & Receiving view', desc: 'Generates concise instructions and plain numbered action steps for field teams.' },
  { name: 'Walk-in logging', desc: 'Staff can log phone calls or desk walk-ins with student name, channel tags, and optional photos.' },
  { name: 'Status workflow & Close-the-loop', desc: 'Lifecycle New → Assigned → In Progress → Resolved → Confirmed, with automatic L1 → L2 → L3 escalation on rejection.' },
  { name: 'Faculty identity masking', desc: 'Faculty-raised concerns mask identity as Faculty #F-xxxx with automatic [name hidden] redaction for Helpdesk.' },
  { name: 'Conflict recusal & ICC routing', desc: 'Student complaints about faculty route exclusively to Welfare & Grievance Desk (ICC) with same-department recusal applied.' },
  { name: 'Retaliation Shield', desc: 'Internally links prior student-to-faculty cases and alerts ICC reviewers to apply independent review.' },
  { name: 'Right to Respond & Accommodations', desc: 'Welfare sends anonymized allegation summaries without complainant identity, compares statements side by side, and tracks student/faculty support checklists.' },
  { name: 'Women Safety / Harassment intake', desc: 'Guided room, date, time-window, witness, and immediate 112 / 181 helpline support plus neutral evidence completeness checklist.' },
  { name: 'Simulated CCTV Preservation', desc: 'Welfare requests +/- 15 min buffered footage preservation; Security verifies & hashes footage with zero access to identities or complaint text.' },
  { name: 'Privacy-safe Photo Evidence', desc: 'Optional client-side JPEG compression (<1000px), EXIF GPS stripping, IndexedDB storage, Gemini advisory checks, and sensitive quarantine lock.' },
  { name: 'Campus Radar & Offline fallback', desc: 'Interactive concentric SVG radar, 8-second AI timeout, Hinglish offline rule engine, and Judge Demo scenarios.' },
  { name: 'Offline-first PWA & Sync Queue', desc: 'Caches the app shell via Service Worker, queues offline actions in IndexedDB with unique client IDs, and auto-syncs online.' },
];

const PIPELINE_STEPS = [
  'Concern Wizard',
  'Clarifier / Intake',
  'Privacy & Safety Shield',
  'AI / Human Triage',
  'Recusal & ICC / Staff',
  'CCTV & Evidence',
  'Resolved',
  'Confirmed / Outcome',
];

const GUIDE_TABS: Record<
  UserRole,
  { label: string; steps: { title: string; detail: string }[] }
> = {
  student: {
    label: 'Student',
    steps: [
      {
        title: 'Choose General, Safety, or Faculty flow',
        detail: 'Pick a simple tile in the Raise a Concern wizard, speak in Hinglish/English, or attach optional photos without EXIF GPS.',
      },
      {
        title: 'Quick safety or clarifier answers',
        detail: 'Safety reports never block on "Not sure" answers and surface 112 / 181 / 14416 helplines immediately.',
      },
      {
        title: 'Track, confirm, or flag retaliation',
        detail: 'Watch live status & support accommodations, confirm resolution, or escalate via Retaliation concern if needed.',
      },
    ],
  },
  staff: {
    label: 'Helpdesk Staff',
    steps: [
      {
        title: 'Inspect Radar or Inbox',
        detail: 'Escalated tickets sit at the top. Sensitive and student-about-faculty cases appear locked with Recusal applied.',
      },
      {
        title: 'Respect Faculty Masking',
        detail: 'Faculty-raised concerns appear as Faculty #F-xxxx with personal names redacted as [name hidden].',
      },
      {
        title: 'Approve & Track Receiving Team View',
        detail: 'Edit AI suggestions or Route manually, inspect advisory photo labels, and hand off numbered steps.',
      },
    ],
  },
  welfare: {
    label: 'Welfare & Grievance Desk (ICC)',
    steps: [
      {
        title: 'Review Shielded & Safety Queues',
        detail: 'Use Cases, Safety, Faculty concerns, Evidence & CCTV, Support, and Audit log tabs to manage confidential workflows.',
      },
      {
        title: 'Fairness: Right to Respond & Recusal',
        detail: 'Send anonymized allegation summaries, compare statements side by side, and check Retaliation Shield banners.',
      },
      {
        title: 'CCTV Preservation & Support',
        detail: 'Approve +/- 15 min CCTV requests, inspect timetable/pattern helpers, and record transparent committee outcomes.',
      },
    ],
  },
  faculty: {
    label: 'Faculty',
    steps: [
      {
        title: 'Raise Masked Concerns',
        detail: 'Submit facility, misconduct, or unfair-treatment issues. Helpdesk only sees Faculty #F-xxxx and redacted names.',
      },
      {
        title: 'Right to Respond Notices',
        detail: 'When ICC sends an anonymized allegation summary, view only the notice and submit your written response.',
      },
      {
        title: 'Track Confidential Support',
        detail: 'Monitor approved faculty accommodations (room/schedule change, colleague observer, security presence) live.',
      },
    ],
  },
  security: {
    label: 'Security / CCTV',
    steps: [
      {
        title: 'Respond to Live Help Alerts',
        detail: 'Acknowledge or dispatch patrol for anonymous "I need help now" alerts with location hints only.',
      },
      {
        title: 'Verify & Secure Buffered Footage',
        detail: 'See only Evidence ID, room, date, and +/- 15 min window. Never see reporter names, accused names, or complaint text.',
      },
      {
        title: 'Chain-of-Custody Hashing',
        detail: 'Mark camera verified working and generate a preservation hash for Welfare & Grievance Desk review within 30-day retention.',
      },
    ],
  },
};

const FAQS = [
  {
    q: 'What happens if the Gemini API key is missing or times out?',
    a: 'CampusLink enforces an 8-second timeout and automatically switches to the built-in Hinglish + English rule engine (src/ai/localEngine.ts). Photo checks honestly report "Photo AI check unavailable, flagged for manual review" and never invent visual findings.',
  },
  {
    q: 'Can general helpdesk staff or accused departments see sensitive or faculty cases?',
    a: 'No. Sensitive safety reports and student complaints about faculty/staff skip general queues and same-department staff immediately, showing only a locked card with Recusal applied.',
  },
  {
    q: 'How is photo privacy protected?',
    a: 'Before leaving your browser for IndexedDB storage, photos are resized under 1000px JPEG via Canvas to strip EXIF GPS coordinates. Any flagged explicit or sensitive images are quarantined for Welfare Desk review only.',
  },
  {
    q: 'Does CampusLink work offline, and where is data stored?',
    a: 'Yes — CampusLink installs as a PWA with an offline app shell and IndexedDB queue. However, be aware that this prototype stores data in the browser (localStorage and IndexedDB) on your device; a real deployment needs a backend (for example Firebase or Supabase) for cross-device sync.',
  },
];

export function AboutPage({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const [guideTab, setGuideTab] = useState<UserRole>('student');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-16">
      {/* 1. HERO */}
      <section className="max-w-3xl">
        <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
          About CampusLink
        </div>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-[#EBF2FF] text-balance">
          CampusLink turns messy multilingual campus reports into verified, privacy-shielded, fair resolutions.
        </h1>
        <div className="mt-5">
          <button
            type="button"
            onClick={() => onNavigate('#/')}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-bold text-white dark:text-[#05070F]"
          >
            <span>Open Role Login</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 2. HOW IT WORKS FLOW DIAGRAM */}
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]">
          How It Works
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {PIPELINE_STEPS.map((step, i) => (
            <div
              key={step}
              className="relative flex flex-col justify-between rounded-xl border border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] p-3.5 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <span className="font-mono text-[11px] font-bold text-[#0284C7] dark:text-[#22E3FF]">
                0{i + 1}
              </span>
              <span className="mt-2 text-xs font-semibold text-slate-900 dark:text-[#EBF2FF]">
                {step}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. HOW TO USE GUIDE (5 ROLE TABS) */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            How to Use Guide
          </h2>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E2A47] bg-slate-100 dark:bg-[#0B1020] p-1">
            {(['student', 'staff', 'welfare', 'faculty', 'security'] as const).map((r) => {
              const Icon =
                r === 'student'
                  ? GraduationCap
                  : r === 'staff'
                  ? Headphones
                  : r === 'welfare'
                  ? ShieldAlert
                  : r === 'faculty'
                  ? BookOpen
                  : Camera;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setGuideTab(r)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    guideTab === r
                      ? 'bg-white dark:bg-[#22E3FF] text-slate-900 dark:text-[#05070F] shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{GUIDE_TABS[r].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {GUIDE_TABS[guideTab].steps.map((s, idx) => (
            <div
              key={s.title}
              className="rounded-xl border border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] p-5"
            >
              <div className="font-mono text-xs font-bold text-[#0284C7] dark:text-[#22E3FF]">
                Step {idx + 1}
              </div>
              <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-[#EBF2FF]">
                {s.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {s.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. ALL FEATURES GRID */}
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]">
          Complete Feature Architecture ({ALL_FEATURES.length} capabilities)
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_FEATURES.map((f) => (
            <div
              key={f.name}
              className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4"
            >
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
                {f.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. FAIRNESS & FALSE-CLAIMS POLICY + SAFETY & FAQ */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#0B1020] p-6">
            <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#EBF2FF]">
              <ShieldCheck className="h-5 w-5 text-[#059669] dark:text-[#4DFFB0]" aria-hidden="true" />
              <span>Safety, Privacy &amp; Human Oversight</span>
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
              AI assists triage and never replaces human judgment.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Every normal assignment requires explicit staff approval or manual override. Sensitive reports and faculty grievances route solely to the Welfare &amp; Grievance Desk (ICC) with identity shielding and audit logging.
            </p>
            <p className="mt-2 border-t border-slate-200 dark:border-[#1B2540] pt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <strong>Storage transparency:</strong> This prototype stores data in the browser (localStorage and IndexedDB) so it runs standalone and offline. A real campus deployment needs a backend (for example Firebase or Supabase) for cross-device sync.
            </p>
          </div>

          <div className="rounded-xl border border-cyan-500/30 bg-white dark:bg-[#0B1020] p-6 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#EBF2FF]">
              <Scale className="h-5 w-5 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
              <span>Fairness &amp; Careful Outcomes Policy</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              1. <strong>No presumption of fabrication:</strong> An outcome of &ldquo;Not substantiated&rdquo; or &ldquo;Inconclusive&rdquo; simply reflects available evidence—never an accusation of dishonesty.
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              2. <strong>Committee-only findings:</strong> A &ldquo;Malicious complaint&rdquo; outcome can never be automated or suggested by AI; it requires a formal committee finding with a mandatory written reason.
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              3. <strong>Right to Respond &amp; Image AI Limits:</strong> Respondents receive anonymized summaries before findings. AI-generated image checks are advisory only and not 100% reliable—flagged images always require human review.
            </p>
            <p className="border-t border-slate-200 dark:border-[#1B2540] pt-2 text-[11px] text-slate-500 dark:text-slate-400">
              {PROTOTYPE_POLICY_NOTICE}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-2.5">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
            Frequently Asked Questions
          </h2>
          {FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020]"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <p className="border-t border-slate-100 dark:border-[#18223C] px-4 py-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
