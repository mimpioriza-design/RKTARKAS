import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { ToastMessage } from '../types/pbd';

interface ToastContainerProps {
  toasts: ToastMessage[];
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none no-print"
    >
      {toasts.map((t) => {
        const bg =
          t.type === 'error'
            ? 'bg-rose-600 text-white'
            : t.type === 'info'
              ? 'bg-blue-600 text-white'
              : 'bg-emerald-600 text-white';
        return (
          <div
            key={t.id}
            className={`${bg} px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{t.message}</span>
          </div>
        );
      })}
    </div>
  );
};
