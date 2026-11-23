import React, { useState } from "react";
import { Plus, Check, X, Trash2, Search, Upload, FileSpreadsheet, Download } from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveApiUrl, resolveMediaUrl } from "../../services/api";
import { Player, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  players: Player[];
  onRefresh: () => void;
}

export const PlayersManagerTab: React.FC<Props> = ({ tournament, players, onRefresh }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    full_name: "",
    age: "23",
    city: "",
    phone: "",
    email: "",
    role: "BATTER",
    batting_style: "RIGHT_HAND",
    bowling_style: "NONE",
    category: "",
    base_price: String(tournament.settings?.default_base_price || 10000),
    matches: "0",
    runs: "0",
    wickets: "0",
    is_overseas: false,
  });

  const sym = tournament.currency_symbol;

  const filtered = players.filter((p) => {
    if (statusFilter && p.registration_status !== statusFilter) return false;
    if (roleFilter && p.role !== roleFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.player_code.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const fd = new FormData();
      fd.append("tournament", String(tournament.id));
      Object.entries(form).forEach(([k, v]) => {
        if (v !== "") fd.append(k, String(v));
      });
      if (photoFile) fd.append("photo", photoFile);
      await api.post("/players/", fd);
      setShowAdd(false);
      setForm({ ...form, full_name: "", phone: "", email: "" });
      setPhotoFile(null);
      onRefresh();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not add player."));
    }
  };

  const handleBulkImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg("Importing...");
    try {
      const fd = new FormData();
      fd.append("tournament", String(tournament.id));
      fd.append("file", file);
      const res = await api.post("/players/bulk-import/", fd);
      setImportMsg(res.data.detail);
      onRefresh();
    } catch (err: any) {
      setImportMsg(extractErrorMessage(err, "Bulk import failed."));
    }
  };

  const handleAction = async (
    id: number,
    action: "approve" | "reject" | "delete" | "verify_and_approve",
    paymentId?: number | null
  ) => {
    try {
      if (action === "delete") {
        if (!window.confirm("Delete this player?")) return;
        await api.delete(`/players/${id}/`);
      } else if (action === "verify_and_approve") {
        if (paymentId) {
          await api.post(`/payments/${paymentId}/verify-manual/`, {
            status: "MANUALLY_VERIFIED",
          });
        }
        await api.post(`/players/${id}/approve/`);
      } else {
        await api.post(`/players/${id}/${action}/`);
      }
      onRefresh();
    } catch (err: any) {
      alert(extractErrorMessage(err, "Action failed."));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search players..."
              className="pl-9 pr-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-xs text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-xs text-white"
          >
            <option value="">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-xs text-white"
          >
            <option value="">All Roles</option>
            <option value="BATTER">Batter</option>
            <option value="BOWLER">Bowler</option>
            <option value="ALL_ROUNDER">All-Rounder</option>
            <option value="WICKETKEEPER">Wicketkeeper</option>
            <option value="WICKETKEEPER_BATTER">WK-Batter</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={resolveApiUrl("/players/csv-template/")}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-cyan-400/25 text-xs text-cyan-200 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> CSV Template
          </a>
          <label className="px-3 py-2 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/40 text-xs font-bold text-blue-200 inline-flex items-center gap-1.5 cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Bulk Import CSV/Excel
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleBulkImport}
              className="hidden"
            />
          </label>
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-xs font-bold uppercase inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Player
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-xs text-cyan-200">
          {importMsg}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="glass-card rounded-2xl p-5 border-cyan-400/40 space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-cyan-300">Add Player Manually</h3>
          {error && <div className="text-xs text-red-300">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              placeholder="Full Name *"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <input
              type="number"
              placeholder="Age"
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <input
              placeholder="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            >
              <option value="BATTER">Batter</option>
              <option value="BOWLER">Bowler</option>
              <option value="ALL_ROUNDER">All-Rounder</option>
              <option value="WICKETKEEPER">Wicketkeeper</option>
              <option value="WICKETKEEPER_BATTER">Wicketkeeper-Batter</option>
            </select>
            <select
              value={form.category}
              onChange={(e) => {
                const cat = tournament.categories.find((c) => String(c.id) === e.target.value);
                setForm({
                  ...form,
                  category: e.target.value,
                  base_price: cat ? String(cat.base_price) : form.base_price,
                });
              }}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            >
              <option value="">Category (Optional)</option>
              {tournament.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Base Price"
              value={form.base_price}
              onChange={(e) => setForm({ ...form, base_price: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#040c22] border border-dashed border-cyan-400/40 text-xs text-cyan-200 cursor-pointer">
              <Upload className="w-4 h-4" /> {photoFile ? photoFile.name : "Upload Photo"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs"
            >
              Save Player
            </button>
          </div>
        </form>
      )}

      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#051232] text-xs uppercase text-cyan-300">
              <tr>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">Role / Category</th>
                <th className="px-4 py-3">Base Price</th>
                <th className="px-4 py-3">Reg / Payment & Txn ID</th>
                <th className="px-4 py-3">Auction</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-400/10">
              {filtered.map((p) => {
                const photo = resolveMediaUrl(p.photo);
                return (
                  <tr key={p.id} className="hover:bg-white/5">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-10 rounded-lg bg-[#040c22] border border-cyan-400/25 overflow-hidden shrink-0">
                          {photo ? (
                            <img
                              src={photo}
                              alt={p.full_name}
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-cyan-300">
                              {p.full_name[0]}
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-white">
                            <span className="font-mono text-xs text-cyan-400 mr-1.5">
                              {p.player_code}
                            </span>
                            {p.full_name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Age {p.age} • {p.city || "-"} • {p.phone}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="text-blue-100 font-semibold">{p.role_display}</div>
                      <div className="text-slate-400">{p.category_name || "General"}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-cyan-200">
                      {formatCurrency(p.base_price, sym)}
                    </td>
                    <td className="px-4 py-3 text-[10px] font-bold space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`px-2 py-0.5 rounded uppercase ${
                            p.registration_status === "APPROVED"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : p.registration_status === "PENDING"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          {p.registration_status}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded uppercase ${
                            p.payment_status === "PAID" || p.payment_status === "MANUALLY_VERIFIED"
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                              : "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                          }`}
                        >
                          Pay: {p.payment_status}
                        </span>
                      </div>
                      {p.payment_transaction_id ? (
                        <div className="text-[11px] font-mono text-cyan-300 bg-[#040d24] px-2 py-0.5 rounded border border-cyan-400/25 inline-block">
                          Txn ID: {p.payment_transaction_id}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400 font-normal">
                          No Txn ID entered yet
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          p.auction_status === "SOLD"
                            ? "bg-amber-500/20 text-amber-300"
                            : p.auction_status === "UNSOLD"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-blue-500/20 text-cyan-300"
                        }`}
                      >
                        {p.auction_status}
                      </span>
                      {p.sold_to_team_name && (
                        <div className="text-[11px] text-amber-200 mt-0.5">
                          {p.sold_to_team_name} ({formatCurrency(p.sold_price, sym)})
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(p.registration_status !== "APPROVED" ||
                          p.payment_status === "PENDING") && (
                          <button
                            onClick={() =>
                              handleAction(p.id, "verify_and_approve", p.payment_id)
                            }
                            title="Verify Payment & Approve Player"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 transition"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {p.payment_status === "PENDING" ? "Verify Pay & Approve" : "Approve"}
                          </button>
                        )}
                        {p.registration_status !== "REJECTED" && (
                          <button
                            onClick={() => handleAction(p.id, "reject")}
                            title="Reject Player"
                            className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 transition"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleAction(p.id, "delete")}
                          title="Delete Player"
                          className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500 text-red-300 hover:text-white transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
