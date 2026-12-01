import React, { useState } from "react";
import { CheckCircle2, CreditCard, Image as ImageIcon, X } from "lucide-react";
import {
  api,
  CRICKET_PLAYER_FALLBACK,
  formatCurrency,
  formatPlayerSerial,
  resolveMediaUrl,
} from "../../services/api";
import { PaymentRecord, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  payments: PaymentRecord[];
  onRefresh: () => void;
}

export const PaymentsManagerTab: React.FC<Props> = ({ tournament, payments, onRefresh }) => {
  const [statusFilter, setStatusFilter] = useState("");
  const [previewImg, setPreviewImg] = useState<{ url: string; title: string } | null>(null);
  const sym = tournament.currency_symbol;

  const filtered = payments.filter((p) => !statusFilter || p.status === statusFilter);

  const updatePayment = async (
    payment: PaymentRecord,
    newStatus: "MANUALLY_VERIFIED" | "PAID" | "REFUNDED" | "FAILED"
  ) => {
    const txId =
      newStatus === "MANUALLY_VERIFIED" && !payment.transaction_id
        ? window.prompt("Optional Transaction / Receipt Reference ID:", payment.transaction_id) || ""
        : payment.transaction_id;
    await api.post(`/payments/${payment.id}/verify-manual/`, {
      status: newStatus,
      transaction_id: txId,
    });
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Verify player registration fee payments using their submitted Transaction IDs and payment
          screenshots.
        </p>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="field-input py-2 text-sm w-48"
        >
          <option value="">All Payment Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
          <option value="MANUALLY_VERIFIED">Manually Verified</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3.5">Reg ID</th>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Amount</th>
                <th className="px-4 py-3.5">Transaction ID</th>
                <th className="px-4 py-3.5">Payment Screenshot</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((p) => {
                const ssUrl = resolveMediaUrl(p.screenshot);
                const playerPhotoUrl = resolveMediaUrl(p.player_photo);
                const serial = formatPlayerSerial(p.player_code, p.player);
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-mono text-xs text-blue-700">
                      {p.registration_id}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() =>
                            playerPhotoUrl &&
                            setPreviewImg({
                              url: playerPhotoUrl,
                              title: `${serial} — ${p.player_name}`,
                            })
                          }
                          disabled={!playerPhotoUrl}
                          title={playerPhotoUrl ? "Click to enlarge player photo" : undefined}
                          className="w-20 h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-xs flex items-center justify-center disabled:cursor-default"
                        >
                          <img
                            src={playerPhotoUrl || CRICKET_PLAYER_FALLBACK}
                            alt={p.player_name}
                            className="w-full h-full object-cover object-top"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.src !== CRICKET_PLAYER_FALLBACK) {
                                img.src = CRICKET_PLAYER_FALLBACK;
                              }
                            }}
                          />
                        </button>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-sm">
                            <span className="font-mono text-xs text-blue-700 mr-1.5">{serial}</span>
                            {p.player_name}
                          </div>
                          {p.player_role && (
                            <div className="text-xs font-medium text-slate-600 mt-0.5">
                              {p.player_role}
                            </div>
                          )}
                          <div className="text-xs text-slate-500 mt-0.5">{p.player_phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-display font-bold text-slate-900">
                      {formatCurrency(p.amount, sym)}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700">
                      {p.transaction_id || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {ssUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImg({
                              url: ssUrl,
                              title: `${p.player_name} — Txn: ${p.transaction_id || "N/A"}`,
                            })
                          }
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg surface-blue hover:bg-blue-100 text-xs font-semibold text-blue-800 transition"
                        >
                          <img
                            src={ssUrl}
                            alt="Payment proof"
                            className="w-7 h-7 rounded object-cover border border-blue-200"
                          />
                          View Proof
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <ImageIcon className="w-3.5 h-3.5" /> None
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          p.status === "PAID" || p.status === "MANUALLY_VERIFIED"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : p.status === "PENDING"
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {p.status !== "MANUALLY_VERIFIED" && p.status !== "PAID" && (
                        <button
                          onClick={() => updatePayment(p, "MANUALLY_VERIFIED")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-primary text-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verify Paid
                        </button>
                      )}
                      {p.status !== "REFUNDED" && (
                        <button
                          onClick={() => updatePayment(p, "REFUNDED")}
                          className="px-2.5 py-1.5 rounded-lg btn-secondary text-xs"
                        >
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500 text-sm">
                    <CreditCard className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No payment records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fullscreen Lightbox for Payment Screenshot Proof */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="surface-elevated rounded-2xl max-w-2xl w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h4 className="font-display text-base font-bold text-slate-900">
                {previewImg.title}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex justify-center bg-[#f4f7fb] rounded-xl p-2">
              <img
                src={previewImg.url}
                alt="Payment screenshot"
                className="max-w-full max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
