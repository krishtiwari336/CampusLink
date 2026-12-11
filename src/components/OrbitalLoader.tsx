import { useEffect, useState } from 'react';

const ROTATING_MESSAGES = [
  'Reading your message',
  'Checking safety & urgency cues',
  'Finding the right team',
  'Drafting clear handoff steps',
];

interface OrbitalLoaderProps {
  compact?: boolean;
  fullScreen?: boolean;
  label?: string;
}

export function OrbitalLoader({
  compact = false,
  fullScreen = false,
  label = 'Aligning orbits…',
}: OrbitalLoaderProps) {
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % ROTATING_MESSAGES.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, []);

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-3 rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white/90 dark:bg-[#0B1020]/90 px-4 py-2.5"
      >
        <div className="relative h-9 w-9 shrink-0">
          <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible" aria-hidden="true">
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              className="text-[#0284C7]/30 dark:text-[#22E3FF]/30"
            />
            <circle
              cx="32"
              cy="32"
              r="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="3 3"
              className="text-[#D97706]/40 dark:text-[#FFB020]/40"
            />
            <circle cx="32" cy="32" r="6" className="fill-[#0284C7] dark:fill-[#22E3FF]" />
            <g className="animate-orbit-fast" style={{ transformOrigin: '32px 32px' }}>
              <circle cx="32" cy="15" r="2.5" className="fill-[#D97706] dark:fill-[#FFB020]" />
            </g>
            <g className="animate-orbit-slow" style={{ transformOrigin: '32px 32px' }}>
              <circle cx="58" cy="32" r="3" className="fill-[#059669] dark:fill-[#4DFFB0]" />
            </g>
          </svg>
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-[#EBF2FF]">
            {label}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400">
            {ROTATING_MESSAGES[msgIndex]}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        fullScreen
          ? 'fixed inset-0 z-50 bg-[#F4F7FB] dark:bg-[#05070F]'
          : 'w-full py-12'
      } flex flex-col items-center justify-center px-6 text-center`}
    >
      <div className="relative h-44 w-44">
        <svg viewBox="0 0 180 180" className="h-full w-full overflow-visible" aria-hidden="true">
          {/* Star particles */}
          <circle cx="18" cy="28" r="1.4" className="fill-slate-400 dark:fill-cyan-200/60" />
          <circle cx="158" cy="36" r="1.2" className="fill-slate-400 dark:fill-cyan-200/50" />
          <circle cx="24" cy="148" r="1.5" className="fill-slate-400 dark:fill-amber-200/60" />
          <circle cx="154" cy="144" r="1.2" className="fill-slate-400 dark:fill-emerald-200/60" />

          {/* 3 orbit rings */}
          <circle
            cx="90"
            cy="90"
            r="34"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            className="text-[#0284C7]/30 dark:text-[#22E3FF]/30"
          />
          <circle
            cx="90"
            cy="90"
            r="56"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="4 4"
            className="text-slate-300 dark:text-slate-700"
          />
          <circle
            cx="90"
            cy="90"
            r="78"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            className="text-slate-300/70 dark:text-slate-800"
          />

          {/* Glowing core planet */}
          <circle
            cx="90"
            cy="90"
            r="20"
            className="fill-[#0284C7]/15 dark:fill-[#22E3FF]/15"
          />
          <circle cx="90" cy="90" r="13" className="fill-[#0284C7] dark:fill-[#22E3FF]" />

          {/* 3 orbiting moons */}
          <g className="animate-orbit-fast" style={{ transformOrigin: '90px 90px' }}>
            <circle cx="90" cy="56" r="4" className="fill-[#D97706] dark:fill-[#FFB020]" />
          </g>
          <g className="animate-orbit-med" style={{ transformOrigin: '90px 90px' }}>
            <circle cx="146" cy="90" r="5" className="fill-[#059669] dark:fill-[#4DFFB0]" />
          </g>
          <g className="animate-orbit-slow" style={{ transformOrigin: '90px 90px' }}>
            <circle cx="90" cy="12" r="4.5" className="fill-[#DC2626] dark:fill-[#FF4D5E]" />
          </g>
        </svg>
      </div>

      <h2 className="mt-4 font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-[#EBF2FF]">
        {label}
      </h2>
      <p className="mt-1.5 font-mono text-xs text-slate-600 dark:text-cyan-300/80">
        {ROTATING_MESSAGES[msgIndex]}
      </p>
    </div>
  );
}
