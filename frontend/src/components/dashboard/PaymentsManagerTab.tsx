import React, { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Info } from "lucide-react";
import { api, formatCurrency } from "../../services/api";
import { PaymentRecord, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  payments: PaymentRecord[];
  onRefresh: () => void;
}

export const PaymentsManagerTab: React.FC<Props> = ({ tournament, payments, onRefresh }) => {
  const [config, setConfig] = useState<{ razorpay_enabled: boolean } | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const sym = tournament.currency_symbol;

  useEffect(() => {
    api.get("/payments/config/").then((res) => setConfig(res.data)).catch(() => {});
  }, []);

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
      <div className="p-4 rounded-2xl bg-[#051232] border border-cyan-400/25 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-blue-100">
          <Info className="w-4 h-4 text-cyan-300 shrink-0" />
          {config?.razorpay_enabled ? (
            <span>
              <strong className="text-emerald-300">Razorpay Gateway Connected</strong> + Manual
              Payment Verification enabled.
            </span>
          ) : (
            <span>
              <strong>Manual Payment Tracking Mode Active</strong> — Configure{" "}
              <code className="text-cyan-300">RAZORPAY_KEY_ID</code> &{" "}
              <code className="text-cyan-300">RAZORPAY_KEY_SECRET</code> in{" "}
              <code className="text-cyan-300">.env</code> to enable online Razorpay checkout.
            </span>
          )}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 rounded-lg bg-[#040c22] border border-cyan-400/25 text-xs text-white"
        >
          <option value="">All Payment Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
          <option value="MANUALLY_VERIFIED">Manually Verified</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#051232] text-xs uppercase text-cyan-300">
              <tr>
                <th className="px-4 py-3">Reg ID</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method / Txn ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-400/10">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-white/5">
                  <td className="px-4 py-3 font-mono text-xs text-cyan-300">{p.registration_id}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-white">{p.player_name}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.player_code} • {p.player_phone}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-display font-bold text-amber-300">
                    {formatCurrency(p.amount, sym)}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="text-blue-100">{p.payment_method}</div>
                    <div className="text-slate-400 font-mono">{p.transaction_id || "—"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        p.status === "PAID" || p.status === "MANUALLY_VERIFIED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : p.status === "PENDING"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {p.status !== "MANUALLY_VERIFIED" && p.status !== "PAID" && (
                      <button
                        onClick={() => updatePayment(p, "MANUALLY_VERIFIED")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 text-xs font-bold transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verify Paid
                      </button>
                    )}
                    {p.status !== "REFUNDED" && (
                      <button
                        onClick={() => updatePayment(p, "REFUNDED")}
                        className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold"
                      >
                        Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-xs">
                    <CreditCard className="w-8 h-8 mx-auto mb-2 text-slate-600" />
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
