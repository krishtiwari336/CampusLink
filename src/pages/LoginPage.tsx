import {
  ArrowRight,
  BookOpen,
  Camera,
  GraduationCap,
  Headphones,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';

interface LoginPageProps {
  onNavigate: (hash: string) => void;
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  const { users, loginAs, tickets } = useCampusStore();

  const handleSelectUser = (userId: string, role: string) => {
    loginAs(userId);
    if (role === 'student') onNavigate('#/student');
    else if (role === 'staff') onNavigate('#/staff');
    else if (role === 'welfare') onNavigate('#/welfare');
    else if (role === 'faculty') onNavigate('#/faculty');
    else if (role === 'security') onNavigate('#/security');
  };

  const openCount = tickets.filter((t) => t.status !== 'Closed').length;
  const escalatedCount = tickets.filter((t) => t.status === 'Reopened').length;

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
        {/* Left Hero Intro */}
        <div className="lg:col-span-5">
          <div className="font-mono text-xs tracking-wide text-[#0284C7] dark:text-[#22E3FF]">
            Campus Helpdesk Mission Control
          </div>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-[#EBF2FF] text-balance">
            Every campus issue, routed to the right orbit in seconds.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Write in Hindi, English, or Hinglish. CampusLink clarifies missing details automatically, protects sensitive reports with anonymous Welfare routing, and verifies every fix with students.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-slate-200 dark:border-[#1B2540] pt-5 text-xs text-slate-600 dark:text-slate-400">
            <div>
              <span className="block font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-[#EBF2FF]">
                {openCount}
              </span>
              Active tickets in orbit
            </div>
            <div>
              <span className="block font-mono text-xl font-bold tabular-nums text-[#D97706] dark:text-[#FFB020]">
                {escalatedCount}
              </span>
              Escalated follow-ups
            </div>
            <div>
              <a
                href="#/about"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('#/about');
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-[#0284C7] dark:text-[#22E3FF] hover:underline focus-visible:outline-2 focus-visible:outline-[#22E3FF] rounded"
              >
                <span>How CampusLink works</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Right Role Cards */}
        <div className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
              One-Click Demo Access (No password required)
            </h2>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {users.length} demo personas
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {users.map((u) => {
              const Icon =
                u.role === 'student'
                  ? GraduationCap
                  : u.role === 'staff'
                  ? Headphones
                  : u.role === 'faculty'
                  ? BookOpen
                  : u.role === 'security'
                  ? Camera
                  : ShieldAlert;

              const accent =
                u.role === 'welfare'
                  ? 'text-[#DC2626] dark:text-[#FF4D5E] border-[#FF4D5E]/30 hover:border-[#FF4D5E]'
                  : u.role === 'staff'
                  ? 'text-[#0284C7] dark:text-[#22E3FF] border-cyan-500/30 hover:border-[#22E3FF]'
                  : u.role === 'faculty'
                  ? 'text-[#D97706] dark:text-[#FFB020] border-amber-500/30 hover:border-[#FFB020]'
                  : u.role === 'security'
                  ? 'text-[#0284C7] dark:text-[#22E3FF] border-slate-200 dark:border-[#1E2A47] hover:border-[#22E3FF]'
                  : 'text-[#059669] dark:text-[#4DFFB0] border-slate-200 dark:border-[#1E2A47] hover:border-[#22E3FF]';

              const roleLabel =
                u.role === 'student'
                  ? 'Student Portal'
                  : u.role === 'staff'
                  ? 'Helpdesk Staff'
                  : u.role === 'faculty'
                  ? 'Faculty Portal'
                  : u.role === 'security'
                  ? 'Security / CCTV Officer'
                  : 'Welfare & Grievance Desk (ICC)';

              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleSelectUser(u.id, u.role)}
                  className={`group flex flex-col justify-between rounded-xl border bg-white dark:bg-[#0B1020] p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#22E3FF] ${accent}`}
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {roleLabel}
                      </div>
                      <div className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]">
                        {u.name}
                      </div>
                    </div>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-[#121A33]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                    {u.subtitle}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {u.departmentOrRoom}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-[#17213B] pt-3 text-xs font-semibold">
                    <span className="text-slate-900 dark:text-[#EBF2FF]">
                      Enter as {u.name}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
            <span>
              Tip: You can switch roles anytime from the top navbar or open the Demo panel in the bottom-right corner.
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
