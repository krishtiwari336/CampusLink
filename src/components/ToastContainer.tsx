import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useCampusStore } from '../store/useCampusStore';

export function ToastContainer() {
  const { toasts, removeToast } = useCampusStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 left-5 z-50 flex max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'warning'
            ? AlertTriangle
            : toast.type === 'error'
            ? XCircle
            : Info;

        const accent =
          toast.type === 'success'
            ? 'text-[#059669] dark:text-[#4DFFB0]'
            : toast.type === 'warning'
            ? 'text-[#D97706] dark:text-[#FFB020]'
            : toast.type === 'error'
            ? 'text-[#DC2626] dark:text-[#FF4D5E]'
            : 'text-[#0284C7] dark:text-[#22E3FF]';

        return (
          <div
            key={toast.id}
            role="status"
            className="animate-page-enter flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0B1120] px-3.5 py-2.5 shadow-lg"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${accent}`} aria-hidden="true" />
            <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="ml-auto rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 focus-visible:outline-2 focus-visible:outline-[#22E3FF]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
