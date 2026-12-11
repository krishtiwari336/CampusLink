import { useMemo, useState } from 'react';
import type { Ticket } from '../types';
import { CATEGORIES } from '../types';
import { priorityColors } from '../utils/helpers';

interface CampusRadarProps {
  tickets: Ticket[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string) => void;
}

const PRIORITY_RADIUS: Record<Ticket['priority'], number> = {
  Critical: 34,
  High: 62,
  Medium: 90,
  Low: 116,
};

export function CampusRadar({
  tickets,
  selectedTicketId,
  onSelectTicket,
}: CampusRadarProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeTickets = useMemo(
    () => tickets.filter((t) => t.status !== 'Closed'),
    [tickets]
  );

  const plotted = useMemo(() => {
    return activeTickets.map((t, index) => {
      const catIndex = Math.max(0, CATEGORIES.indexOf(t.category));
      const baseAngle = (catIndex / CATEGORIES.length) * Math.PI * 2 - Math.PI / 2;
      // Deterministic micro-jitter per ticket so dots in same category don't overlap
      const jitter = ((index % 5) - 2) * 0.12;
      const angle = baseAngle + jitter;
      const radius = PRIORITY_RADIUS[t.priority];
      const cx = 150 + Math.cos(angle) * radius;
      const cy = 150 + Math.sin(angle) * radius;
      return { ticket: t, cx, cy, color: priorityColors(t.priority).ring };
    });
  }, [activeTickets]);

  const hovered = plotted.find((p) => p.ticket.id === (hoveredId ?? selectedTicketId));

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
            Campus Radar
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click an orbiting satellite dot to inspect ticket
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#0284C7] dark:text-[#22E3FF]">
          {activeTickets.length} active
        </span>
      </div>

      <div className="mt-3 flex flex-col items-center">
        <svg
          viewBox="0 0 300 300"
          className="h-60 w-60 max-w-full select-none"
          role="img"
          aria-label="Campus Radar plotting active complaints by category sector and priority orbit"
        >
          {/* Concentric Orbit Rings */}
          {[34, 62, 90, 116].map((r, i) => (
            <circle
              key={r}
              cx="150"
              cy="150"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : '3 3'}
              className="text-slate-200 dark:text-[#1E2B48]"
            />
          ))}

          {/* Crosshair Axes */}
          <line
            x1="150"
            y1="20"
            x2="150"
            y2="280"
            stroke="currentColor"
            strokeWidth="1"
            className="text-slate-200/80 dark:text-[#18233C]"
          />
          <line
            x1="20"
            y1="150"
            x2="280"
            y2="150"
            stroke="currentColor"
            strokeWidth="1"
            className="text-slate-200/80 dark:text-[#18233C]"
          />

          {/* Radar Sweep Wedge */}
          <g className="animate-radar-sweep" style={{ transformOrigin: '150px 150px' }}>
            <path
              d="M150 150 L150 32 A118 118 0 0 1 218 53 Z"
              className="fill-[#0284C7]/10 dark:fill-[#22E3FF]/10"
            />
            <line
              x1="150"
              y1="150"
              x2="150"
              y2="32"
              stroke="currentColor"
              strokeWidth="1"
              className="text-[#0284C7]/50 dark:text-[#22E3FF]/50"
            />
          </g>

          {/* Core */}
          <circle cx="150" cy="150" r="6" className="fill-[#0284C7] dark:fill-[#22E3FF]" />

          {/* Orbiting Ticket Satellites */}
          {plotted.map(({ ticket, cx, cy, color }) => {
            const isSelected = ticket.id === selectedTicketId;
            return (
              <g
                key={ticket.id}
                role="button"
                tabIndex={0}
                aria-label={`Open ticket ${ticket.id}, ${ticket.priority} priority`}
                onClick={() => onSelectTicket(ticket.id)}
                onMouseEnter={() => setHoveredId(ticket.id)}
                onMouseLeave={() => setHoveredId(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTicket(ticket.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="11"
                    fill="none"
                    stroke={color}
                    strokeWidth="1.5"
                    opacity="0.85"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 6.5 : 5}
                  fill={color}
                  stroke="#05070F"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        {/* Legend & Hover Readout */}
        <div className="mt-2 w-full rounded-lg border border-slate-200 dark:border-[#1A243D] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-xs">
          {hovered ? (
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-slate-900 dark:text-[#EBF2FF]">
                {hovered.ticket.id}
              </span>
              <span className="truncate text-slate-600 dark:text-slate-300">
                {hovered.ticket.welfareRouted
                  ? 'Shielded Welfare Case'
                  : hovered.ticket.category}
              </span>
              <span
                className="font-mono font-semibold"
                style={{ color: hovered.color }}
              >
                {hovered.ticket.priority}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span className="text-[#DC2626] dark:text-[#FF4D5E]">● Critical</span>
              <span className="text-[#D97706] dark:text-[#FFB020]">● High</span>
              <span className="text-[#0284C7] dark:text-[#22E3FF]">● Medium</span>
              <span className="text-[#059669] dark:text-[#4DFFB0]">● Low</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
