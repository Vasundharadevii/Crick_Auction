import React, { useState } from "react";
import { Plus, Check, X, Trash2, Search, Upload, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../../services/api";
import { Team, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  teams: Team[];
  onRefresh: () => void;
}

export const TeamsManagerTab: React.FC<Props> = ({ tournament, teams, onRefresh }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    short_name: "",
    owner_name: "",
    captain_name: "",
    phone: "",
    email: "",
    city: "",
    total_purse: String(tournament.settings?.team_purse || 1500000),
    primary_color: "#00e5ff",
  });

  const sym = tournament.currency_symbol;

  const filtered = teams.filter((t) => {
    if (statusFilter && t.registration_status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.owner_name.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q)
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
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (logoFile) fd.append("logo", logoFile);
      await api.post("/teams/", fd);
      setShowAdd(false);
      setForm({ ...form, name: "", short_name: "", owner_name: "", captain_name: "" });
      setLogoFile(null);
      onRefresh();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not add team."));
    }
  };

  const handleAction = async (id: number, action: "approve" | "reject" | "delete") => {
    if (action === "delete") {
      if (!window.confirm("Delete this team?")) return;
      await api.delete(`/teams/${id}/`);
    } else {
      await api.post(`/teams/${id}/${action}/`);
    }
    onRefresh();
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
              placeholder="Search teams..."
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
        </div>

        <button
          onClick={() => setShowAdd(!showAdd)}
          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-xs font-bold uppercase inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Team Manually
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="glass-card rounded-2xl p-5 border-cyan-400/40 space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-cyan-300">Add New Team</h3>
          {error && <div className="text-xs text-red-300">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Team Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <input
              placeholder="Short Name (e.g. MI)"
              value={form.short_name}
              onChange={(e) => setForm({ ...form, short_name: e.target.value.toUpperCase() })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <input
              type="number"
              placeholder="Team Purse"
              value={form.total_purse}
              onChange={(e) => setForm({ ...form, total_purse: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <input
              placeholder="Owner Name"
              value={form.owner_name}
              onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <input
              placeholder="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
            <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#040c22] border border-dashed border-cyan-400/40 text-xs text-cyan-200 cursor-pointer">
              <Upload className="w-4 h-4" /> {logoFile ? logoFile.name : "Upload Logo"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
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
              Save Team
            </button>
          </div>
        </form>
      )}

      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#051232] text-xs uppercase text-cyan-300">
              <tr>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Owner / City</th>
                <th className="px-4 py-3">Purse</th>
                <th className="px-4 py-3">Squad</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-400/10">
              {filtered.map((t) => {
                const logo = resolveMediaUrl(t.logo);
                return (
                  <tr key={t.id} className="hover:bg-white/5">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#040c22] border border-cyan-400/30 flex items-center justify-center overflow-hidden shrink-0">
                          {logo ? (
                            <img src={logo} alt={t.short_name} className="w-full h-full object-contain" />
                          ) : (
                            <span className="text-xs font-bold text-cyan-300">{t.short_name}</span>
                          )}
                        </div>
                        <div>
                          <Link
                            to={`/teams/${t.id}`}
                            className="font-bold text-white hover:text-cyan-300 inline-flex items-center gap-1"
                          >
                            {t.name} <ExternalLink className="w-3 h-3" />
                          </Link>
                          <div className="text-[11px] text-slate-400">{t.registration_code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-blue-100">
                      <div>{t.owner_name || "-"}</div>
                      <div className="text-slate-400">{t.city}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-bold text-emerald-300">
                        {formatCurrency(t.remaining_purse, sym)}
                      </div>
                      <div className="text-slate-400">
                        of {formatCurrency(t.total_purse, sym)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold">
                      {t.players_purchased} / {t.squad_size_target}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          t.registration_status === "APPROVED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : t.registration_status === "PENDING"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-red-500/20 text-red-300"
                        }`}
                      >
                        {t.registration_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {t.registration_status !== "APPROVED" && (
                          <button
                            onClick={() => handleAction(t.id, "approve")}
                            title="Approve Team"
                            className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 transition"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                        {t.registration_status !== "REJECTED" && (
                          <button
                            onClick={() => handleAction(t.id, "reject")}
                            title="Reject Team"
                            className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 transition"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleAction(t.id, "delete")}
                          title="Delete Team"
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
