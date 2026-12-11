import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Lock,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { runPhotoCheckWithGemini } from '../ai/gemini';
import { OrbitalLoader } from './OrbitalLoader';
import { useCampusStore } from '../store/useCampusStore';
import type { PhotoAttachment } from '../types';
import {
  getPhotoFromIndexedDB,
  processAndStripPhoto,
  savePhotoToIndexedDB,
} from '../utils/photoDb';

interface PhotoEvidenceInputProps {
  complaintText: string;
  photos: PhotoAttachment[];
  onChange: (next: PhotoAttachment[]) => void;
  compact?: boolean;
}

export function PhotoEvidenceInput({
  complaintText,
  photos,
  onChange,
  compact = false,
}: PhotoEvidenceInputProps) {
  const { setAiEngineMode, addToast } = useCampusStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [checking, setChecking] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openLiveCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      addToast('warning', 'Camera API unavailable in this browser. Please upload from gallery.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      addToast('warning', 'Camera permission denied or unavailable.');
    }
  };

  const handleFiles = async (fileList: FileList | File[], liveCamera: boolean) => {
    const arr = Array.from(fileList).slice(0, replacingId ? 1 : Math.max(0, 3 - photos.length));
    if (arr.length === 0) return;

    setChecking(true);
    try {
      let nextPhotos = [...photos];

      for (const file of arr) {
        const processed = await processAndStripPhoto(file, liveCamera);
        const photoId = `pho-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await savePhotoToIndexedDB(photoId, processed.dataUrl);

        const aiCheck = await runPhotoCheckWithGemini(
          processed.base64,
          processed.mimeType,
          complaintText
        );
        if (aiCheck.status === 'ok') {
          setAiEngineMode(aiCheck.engine);
        }

        const isExplicit = Boolean(
          aiCheck.status === 'ok' && aiCheck.contentFlags?.explicit
        );

        const attachment: PhotoAttachment = {
          id: photoId,
          fileName:
            file instanceof File
              ? file.name
              : `camera_capture_${new Date().toISOString().slice(11, 19)}.jpg`,
          createdAt: new Date().toISOString(),
          safeSignals: processed.safeSignals,
          aiCheck,
          quarantined: isExplicit,
        };

        if (!isExplicit) {
          setPreviews((prev) => ({ ...prev, [photoId]: processed.dataUrl }));
        } else {
          addToast(
            'info',
            'Image was restricted for safety and preserved for Welfare Desk; your report still goes through.'
          );
        }

        if (replacingId) {
          nextPhotos = nextPhotos.map((p) => (p.id === replacingId ? attachment : p));
          setReplacingId(null);
        } else if (nextPhotos.length < 3) {
          nextPhotos.push(attachment);
        }
      }

      onChange(nextPhotos);
    } catch {
      addToast('error', 'Could not read that image file. You can still send without a photo.');
    } finally {
      setChecking(false);
    }
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);

    // Stamp visible capture timestamp on live camera capture
    const ts = new Date().toLocaleString('en-IN');
    ctx.fillStyle = 'rgba(5, 7, 15, 0.72)';
    ctx.fillRect(8, h - 30, 220, 22);
    ctx.fillStyle = '#22E3FF';
    ctx.font = '12px monospace';
    ctx.fillText(`Captured: ${ts}`, 14, h - 15);

    stopCamera();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85)
    );
    if (blob) {
      await handleFiles([new File([blob], `live_capture_${Date.now()}.jpg`, { type: 'image/jpeg' })], true);
    }
  };

  const removePhoto = (id: string) => {
    onChange(photos.filter((p) => p.id !== id));
  };

  const markMismatchSendAnyway = (id: string) => {
    onChange(
      photos.map((p) => (p.id === id ? { ...p, senderOverrodeMismatch: true } : p))
    );
  };

  // Load preview from IndexedDB if pre-populated
  const ensurePreview = async (id: string) => {
    if (previews[id]) return;
    const url = await getPhotoFromIndexedDB(id);
    if (url) {
      setPreviews((prev) => ({ ...prev, [id]: url }));
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#1E2B48] bg-slate-50/70 dark:bg-[#070B16] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImagePlus className="h-4 w-4 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
          <span className="text-xs font-bold text-slate-900 dark:text-[#EBF2FF]">
            Add photo (Optional · max 3)
          </span>
        </div>
        <span className="font-mono text-[11px] font-medium text-[#059669] dark:text-[#4DFFB0]">
          Bina photo ke bhi bhej sakte ho
        </span>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Photo AI check ke liye Gemini ko bheji jaati hai. GPS EXIF metadata automatically stripped before storage.
      </p>

      {/* Drag and drop / action buttons */}
      {photos.length < 3 && !cameraOpen && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files, false);
            }
          }}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 ${
            compact ? 'py-2.5' : 'py-3.5'
          } transition-colors ${
            dragActive
              ? 'border-[#22E3FF] bg-[#22E3FF]/10'
              : 'border-slate-300 dark:border-[#2A3A5E] bg-white dark:bg-[#0B1020]'
          }`}
        >
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Drag &amp; drop photo here, choose from gallery, or take a live timestamped photo.
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setReplacingId(null);
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#101830] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#22E3FF]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gallery / File</span>
            </button>
            <button
              type="button"
              onClick={() => void openLiveCamera()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-[#0284C7] dark:text-[#22E3FF] hover:bg-cyan-500/20"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Take photo now</span>
            </button>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple={!replacingId}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFiles(e.target.files, false);
          }
          e.target.value = '';
        }}
      />

      {/* Live Camera View */}
      {cameraOpen && (
        <div className="rounded-lg border border-cyan-500/40 bg-black p-3 space-y-2">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-h-56 rounded object-cover"
          />
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-cyan-300">
              Live timestamp will be stamped · {new Date().toLocaleTimeString('en-IN')}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void captureFromCamera()}
                className="rounded-lg bg-[#22E3FF] px-3.5 py-1.5 text-xs font-bold text-[#05070F]"
              >
                Capture Photo
              </button>
            </div>
          </div>
        </div>
      )}

      {checking && <OrbitalLoader compact label="Checking photo advisories…" />}

      {/* Uploaded Photo Cards */}
      {photos.length > 0 && (
        <div className="space-y-2.5">
          {photos.map((p) => {
            if (!p.quarantined && !previews[p.id]) {
              void ensurePreview(p.id);
            }
            const isMismatch =
              p.aiCheck.status === 'ok' &&
              (p.aiCheck.relevance === 'mismatch' || p.aiCheck.relevance === 'partial');
            const isAiSuspicious =
              p.aiCheck.status === 'ok' &&
              (p.aiCheck.aiGeneratedSuspicion === 'medium' ||
                p.aiCheck.aiGeneratedSuspicion === 'high');

            return (
              <div
                key={p.id}
                className="rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-white dark:bg-[#0B1020] p-3"
              >
                <div className="flex flex-wrap items-start gap-3">
                  {p.quarantined ? (
                    <div className="flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded border border-[#FF4D5E]/40 bg-[#FF4D5E]/10 text-[#DC2626] dark:text-[#FF4D5E]">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span className="mt-0.5 font-mono text-[9px]">Restricted</span>
                    </div>
                  ) : previews[p.id] ? (
                    <img
                      src={previews[p.id]}
                      alt={p.fileName}
                      className="h-16 w-20 shrink-0 rounded border border-slate-200 dark:border-slate-700 object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-mono">
                      JPEG
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-[#EBF2FF]">
                        {p.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(p.id)}
                        aria-label="Remove photo"
                        className="text-slate-400 hover:text-[#FF4D5E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {p.safeSignals.compressedSizeKb} KB · GPS stripped
                      {p.safeSignals.capturedLiveCamera ? ' · Live camera capture' : ''}
                    </div>

                    {/* Status Line */}
                    {p.quarantined ? (
                      <div className="text-xs font-medium text-[#DC2626] dark:text-[#FF4D5E]">
                        Image was restricted and preserved safely for Welfare Desk. Your report still goes through.
                      </div>
                    ) : p.aiCheck.status === 'pending' ? (
                      <div className="text-xs font-medium text-[#D97706] dark:text-[#FFB020]">
                        Pending check — saved offline; AI check will run automatically when online
                      </div>
                    ) : p.aiCheck.status === 'unavailable' ? (
                      <div className="text-xs font-medium text-[#D97706] dark:text-[#FFB020]">
                        Photo AI check unavailable, flagged for manual review
                      </div>
                    ) : (
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-semibold ${
                              p.aiCheck.relevance === 'match'
                                ? 'text-[#059669] dark:text-[#4DFFB0]'
                                : 'text-[#D97706] dark:text-[#FFB020]'
                            }`}
                          >
                            {p.aiCheck.relevance === 'match' ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            )}
                            Relevance: {p.aiCheck.relevance}
                          </span>
                          {p.senderOverrodeMismatch && (
                            <span className="font-mono text-[11px] text-[#D97706] dark:text-[#FFB020]">
                              · Photo unverified
                            </span>
                          )}
                          {isAiSuspicious && (
                            <span className="font-mono text-[11px] text-[#D97706] dark:text-[#FFB020]">
                              · Authenticity: needs human check
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {p.aiCheck.relevanceReason}
                        </p>
                      </div>
                    )}

                    {/* Mismatch / Partial Gentle Prompt */}
                    {!p.quarantined && isMismatch && !p.senderOverrodeMismatch && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs">
                        <span className="font-medium text-slate-900 dark:text-[#EBF2FF]">
                          Photo aur description match nahi lag rahe. Sahi photo hai?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReplacingId(p.id);
                            fileInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] px-2 py-1 text-[11px] font-semibold"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => markMismatchSendAnyway(p.id)}
                          className="rounded bg-[#FFB020] px-2.5 py-1 text-[11px] font-bold text-[#05070F]"
                        >
                          Send anyway
                        </button>
                      </div>
                    )}

                    {/* AI-generated suspicion advisory */}
                    {!p.quarantined && isAiSuspicious && (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px]">
                        <span className="text-slate-800 dark:text-slate-200">
                          Tagged <strong>Authenticity: needs human check</strong>. Tip: use live camera for time-stamped capture.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReplacingId(p.id);
                            void openLiveCamera();
                          }}
                          className="rounded border border-cyan-500/40 bg-white dark:bg-[#0B1020] px-2 py-1 font-semibold text-[#0284C7] dark:text-[#22E3FF]"
                        >
                          Take photo now
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
