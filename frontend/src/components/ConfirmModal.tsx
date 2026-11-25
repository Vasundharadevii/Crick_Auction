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
    danger: "bg-red-600 hover:bg-red-700 text-white",
    gold: "bg-[#b3822c] hover:bg-[#976c21] text-white",
    primary: "bg-[#1f4d3a] hover:bg-[#173c2d] text-[#fdfcf9]",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1a16]/55 backdrop-blur-sm p-4">
      <div className="surface-elevated rounded-2xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl surface-gold flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#9a6f1f]" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#1c2421]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-[#787062] hover:text-[#1c2421] transition p-1 rounded-lg hover:bg-[#ebe5d8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-[#4f5853] leading-relaxed">{message}</p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#7a7366]">
            Press <kbd className="px-1 py-0.5 rounded bg-[#eee8db] border border-[#d6ccb8] font-mono">Enter</kbd> or{" "}
            <kbd className="px-1 py-0.5 rounded bg-[#eee8db] border border-[#d6ccb8] font-mono">Esc</kbd>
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
