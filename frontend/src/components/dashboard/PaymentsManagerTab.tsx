import React, { useState } from "react";
import { CheckCircle2, CreditCard } from "lucide-react";
import { api, formatCurrency } from "../../services/api";
import { PaymentRecord, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  payments: PaymentRecord[];
  onRefresh: () => void;
}

export const PaymentsManagerTab: React.FC<Props> = ({ tournament, payments, onRefresh }) => {
  const [statusFilter, setStatusFilter] = useState("");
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
          Verify player registration fee payments using their submitted Transaction IDs.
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
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3.5">Reg ID</th>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Amount</th>
                <th className="px-4 py-3.5">Transaction ID</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-teal-700">{p.registration_id}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{p.player_name}</div>
                    <div className="text-xs text-slate-500">
                      {p.player_code} • {p.player_phone}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-display font-bold text-slate-900">
                    {formatCurrency(p.amount, sym)}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-700">
                    {p.transaction_id || "—"}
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
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verify Paid
                      </button>
                    )}
                    {p.status !== "REFUNDED" && (
                      <button
                        onClick={() => updatePayment(p, "REFUNDED")}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
                      >
                        Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500 text-sm">
                    <CreditCard className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No payment records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
