import React, { useState } from "react";
import { Plus, Check, X, Trash2, Search, Upload, ExternalLink, Pencil, Crop } from "lucide-react";
import { Link } from "react-router-dom";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../../services/api";
import { Team, Tournament } from "../../types";
import { ImageCropModal } from "../ImageCropModal";

interface Props {
  tournament: Tournament;
  teams: Team[];
  onRefresh: () => void;
}

export const TeamsManagerTab: React.FC<Props> = ({ tournament, teams, onRefresh }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [rawCropFile, setRawCropFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const emptyForm = {
    name: "",
    short_name: "",
    owner_name: "",
    captain_name: "",
    representative_name: "",
    phone: "",
    email: "",
    city: "",
    total_purse: String(Math.round(tournament.settings?.team_purse || 1500000)),
    additional_details: "",
  };
  const [form, setForm] = useState(emptyForm);

  const sym = tournament.currency_symbol;

  const filtered = teams.filter((t) => {
    if (statusFilter && t.registration_status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.short_name.toLowerCase().includes(q) ||
        t.owner_name.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openAddForm = () => {
    setEditingTeam(null);
    setForm(emptyForm);
    setLogoFile(null);
    setLogoPreview(null);
    setError("");
    setShowAdd(true);
  };

  const openEditForm = (team: Team) => {
    setShowAdd(false);
    setEditingTeam(team);
    setForm({
      name: team.name || "",
      short_name: team.short_name || "",
      owner_name: team.owner_name || "",
      captain_name: team.captain_name || "",
      representative_name: team.representative_name || "",
      phone: team.phone || "",
      email: team.email || "",
      city: team.city || "",
      total_purse: String(Math.round(team.total_purse || 0)),
      additional_details: team.additional_details || "",
    });
    setLogoFile(null);
    setLogoPreview(resolveMediaUrl(team.logo));
    setError("");
  };

  const closeModal = () => {
    setShowAdd(false);
    setEditingTeam(null);
    setLogoFile(null);
    setLogoPreview(null);
    setError("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !form.short_name.trim()) {
      setError("Team Name and Short Name are mandatory.");
      return;
    }
    if (!editingTeam && !logoFile) {
      setError("Team Logo / Photo is mandatory when creating a team.");
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      if (!editingTeam) fd.append("tournament", String(tournament.id));
      fd.append("name", form.name.trim());
      fd.append("short_name", form.short_name.trim().toUpperCase());
      fd.append("owner_name", form.owner_name.trim());
      fd.append("captain_name", form.captain_name.trim());
      fd.append("representative_name", form.representative_name.trim());
      fd.append("phone", form.phone.trim());
      fd.append("email", form.email.trim());
      fd.append("city", form.city.trim());
      if (form.total_purse) fd.append("total_purse", form.total_purse);
      fd.append("additional_details", form.additional_details.trim());
      if (logoFile) fd.append("logo", logoFile);

      if (editingTeam) {
        await api.patch(`/teams/${editingTeam.id}/`, fd);
      } else {
        await api.post("/teams/", fd);
      }
      closeModal();
      onRefresh();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not save team."));
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (id: number, action: "approve" | "reject" | "delete") => {
    if (action === "delete") {
      if (!window.confirm("Delete this team permanently?")) return;
      await api.delete(`/teams/${id}/`);
    } else {
      await api.post(`/teams/${id}/${action}/`);
    }
    onRefresh();
  };

  const formModalOpen = showAdd || Boolean(editingTeam);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teams..."
              className="field-input pl-9 py-2 text-sm w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="field-input py-2 text-sm w-40"
          >
            <option value="">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        <button
          onClick={openAddForm}
          className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-1.5 transition"
        >
          <Plus className="w-4 h-4" /> Add Team
        </button>
      </div>

      {/* Add / Edit Team Modal */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="surface-elevated rounded-2xl max-w-2xl w-full p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-xl font-bold text-slate-900">
                {editingTeam ? `Edit Team — ${editingTeam.name}` : "Add New Team"}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Logo Upload + Crop */}
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                {logoPreview ? (
                  <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <span className="font-display font-bold text-teal-800 text-sm">
                    {form.short_name || "LOGO"}
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-sm font-semibold text-teal-800 cursor-pointer">
                {logoPreview ? <Crop className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                {logoPreview ? "Change & Crop Logo" : "Upload & Crop Logo *"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = "";
                    if (f) setRawCropFile(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="field-label">
                  Team Name <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Chennai Super Kings"
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">
                  Short Name <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  maxLength={8}
                  value={form.short_name}
                  onChange={(e) => setForm({ ...form, short_name: e.target.value.toUpperCase() })}
                  placeholder="CSK"
                  className="field-input uppercase"
                />
              </div>
              <div>
                <label className="field-label">Total Purse ({sym})</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.total_purse}
                  onChange={(e) =>
                    setForm({ ...form, total_purse: e.target.value.replace(/[^\d]/g, "") })
                  }
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Owner Name</label>
                <input
                  value={form.owner_name}
                  onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Phone</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value.replace(/[^\d+ ]/g, "") })
                  }
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Captain Name</label>
                <input
                  value={form.captain_name}
                  onChange={(e) => setForm({ ...form, captain_name: e.target.value })}
                  className="field-input"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm disabled:opacity-50"
              >
                {saving ? "Saving..." : editingTeam ? "Save Changes" : "Add Team"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teams Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3.5">Team</th>
                <th className="px-4 py-3.5">Owner / City</th>
                <th className="px-4 py-3.5">Purse</th>
                <th className="px-4 py-3.5">Squad</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No teams found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const logo = resolveMediaUrl(t.logo);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                            {logo ? (
                              <img
                                src={logo}
                                alt={t.short_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs font-bold text-teal-800">
                                {t.short_name}
                              </span>
                            )}
                          </div>
                          <div>
                            <Link
                              to={`/teams/${t.id}`}
                              className="font-bold text-slate-900 hover:text-teal-700 inline-flex items-center gap-1"
                            >
                              {t.name}{" "}
                              <span className="text-xs font-semibold text-teal-700">
                                ({t.short_name})
                              </span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </Link>
                            <div className="text-xs text-slate-500">{t.registration_code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-700">
                        <div>{t.owner_name || "—"}</div>
                        <div className="text-xs text-slate-500">{t.city}</div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-bold text-emerald-700">
                          {formatCurrency(t.remaining_purse, sym)}
                        </div>
                        <div className="text-xs text-slate-500">
                          of {formatCurrency(t.total_purse, sym)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-slate-800">
                        {t.players_purchased} / {t.squad_size_target}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            t.registration_status === "APPROVED"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : t.registration_status === "PENDING"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}
                        >
                          {t.registration_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditForm(t)}
                            title="Edit Team"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          {t.registration_status !== "APPROVED" && (
                            <button
                              type="button"
                              onClick={() => handleAction(t.id, "approve")}
                              title="Approve Team"
                              className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 transition"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          {t.registration_status !== "REJECTED" && (
                            <button
                              type="button"
                              onClick={() => handleAction(t.id, "reject")}
                              title="Reject Team"
                              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 transition"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAction(t.id, "delete")}
                            title="Delete Team"
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ImageCropModal
        open={Boolean(rawCropFile)}
        file={rawCropFile}
        aspectRatio={1}
        outputWidth={400}
        outputHeight={400}
        shape="circle"
        title="Crop Team Logo"
        onCancel={() => setRawCropFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setLogoFile(croppedFile);
          setLogoPreview(previewUrl);
          setRawCropFile(null);
        }}
      />
    </div>
  );
};
