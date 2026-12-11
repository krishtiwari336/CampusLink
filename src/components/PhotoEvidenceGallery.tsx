import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, Lock, ShieldCheck } from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';
import type { PhotoAttachment, UserRole } from '../types';
import { getPhotoFromIndexedDB } from '../utils/photoDb';

interface PhotoEvidenceGalleryProps {
  ticketId: string;
  photos?: PhotoAttachment[];
  viewerRole: UserRole;
}

export function PhotoEvidenceGallery({
  ticketId,
  photos = [],
  viewerRole,
}: PhotoEvidenceGalleryProps) {
  const { openQuarantinedPhoto } = useCampusStore();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [confirmOpenId, setConfirmOpenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      const next: Record<string, string> = {};
      for (const p of photos) {
        if (!p.quarantined || (viewerRole === 'welfare' && p.quarantineOpenedByWelfare)) {
          const url = await getPhotoFromIndexedDB(p.id);
          if (url) next[p.id] = url;
        }
      }
      if (active) setUrls(next);
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [photos, viewerRole]);

  if (!photos || photos.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        PHOTO EVIDENCE ({photos.length})
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {photos.map((p) => {
          const canShowQuarantined =
            viewerRole === 'welfare' && Boolean(p.quarantineOpenedByWelfare);
          const lockedForViewer = p.quarantined && !canShowQuarantined;

          const relevanceLabel =
            p.aiCheck.status === 'pending'
              ? 'Pending check'
              : p.aiCheck.status === 'unavailable'
              ? 'Unavailable'
              : p.senderOverrodeMismatch
              ? 'Photo unverified'
              : `Relevance: ${p.aiCheck.relevance ?? 'match'}`;

          const authLabel =
            p.aiCheck.status === 'pending'
              ? 'Authenticity: pending online check'
              : p.aiCheck.status === 'unavailable'
              ? 'Authenticity: manual review'
              : p.aiCheck.aiGeneratedSuspicion === 'medium' ||
                p.aiCheck.aiGeneratedSuspicion === 'high'
              ? 'Authenticity: needs human check'
              : 'Authenticity: low suspicion';

          const safetyLabel = p.quarantined ? 'Restricted (Quarantined)' : 'Safe';

          return (
            <div
              key={p.id}
              className="rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-3 space-y-2"
            >
              {lockedForViewer ? (
                <div className="flex h-32 flex-col items-center justify-center rounded-lg border border-[#FF4D5E]/40 bg-[#FF4D5E]/10 p-3 text-center">
                  <Lock className="h-5 w-5 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
                  <div className="mt-1.5 text-xs font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                    Quarantined Evidence Placeholder
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    Preserved safely. Restricted to Welfare &amp; Grievance Desk only.
                  </div>

                  {viewerRole === 'welfare' && (
                    confirmOpenId === p.id ? (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            openQuarantinedPhoto(ticketId, p.id);
                            setConfirmOpenId(null);
                          }}
                          className="rounded bg-[#FF4D5E] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Confirm Open (Logged)
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmOpenId(null)}
                          className="rounded border border-slate-400 px-2 py-1 text-[11px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmOpenId(p.id)}
                        className="mt-2 inline-flex items-center gap-1 rounded border border-[#FF4D5E] bg-white dark:bg-[#0B1020] px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] dark:text-[#FF4D5E]"
                      >
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        Open with warning
                      </button>
                    )
                  )}
                </div>
              ) : urls[p.id] ? (
                <img
                  src={urls[p.id]}
                  alt={p.fileName}
                  className="h-36 w-full rounded-lg border border-slate-200 dark:border-slate-800 object-cover"
                />
              ) : (
                <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-500">
                  Demo / Seeded Image Placeholder ({p.fileName})
                </div>
              )}

              {/* Small Badge Row: Relevance, Authenticity, Safe/Restricted */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                  {p.aiCheck.status === 'ok' && p.aiCheck.relevance === 'match' ? (
                    <ShieldCheck className="h-3 w-3 text-[#059669] dark:text-[#4DFFB0]" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3 w-3 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
                  )}
                  {relevanceLabel}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-slate-400">{authLabel}</span>
                <span className="text-slate-400">·</span>
                <span
                  className={
                    p.quarantined
                      ? 'font-semibold text-[#DC2626] dark:text-[#FF4D5E]'
                      : 'text-[#059669] dark:text-[#4DFFB0]'
                  }
                >
                  {safetyLabel}
                </span>
              </div>

              {p.aiCheck.summaryNote && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {p.aiCheck.summaryNote}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
