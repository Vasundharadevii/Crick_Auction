import React from "react";
import { AlertTriangle, X } from "lucide-react";

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: "danger" | "gold" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<Props> = ({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  variant = "primary",
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const btnColors = {
    danger: "bg-rose-600 hover:bg-rose-700 text-white",
    gold: "bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold",
    primary: "bg-blue-700 hover:bg-blue-800 text-white",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="surface-elevated rounded-2xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl surface-gold flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-700 transition p-1 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-600 leading-relaxed">{message}</p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Press{" "}
            <kbd className="px-1 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono">
              Enter
            </kbd>{" "}
            or{" "}
            <kbd className="px-1 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono">
              Esc
            </kbd>
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg btn-secondary text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition ${btnColors[variant]}`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
