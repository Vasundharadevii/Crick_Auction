import React, { useMemo, useState } from "react";
import {
  Plus,
  Check,
  X,
  Trash2,
  Search,
  Upload,
  ExternalLink,
  Pencil,
  Crop,
  UserPlus,
  Download,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  api,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  formatPlayerSerial,
  resolveMediaUrl,
} from "../../services/api";
import { Player, Team, Tournament } from "../../types";
import { ImageCropModal } from "../ImageCropModal";

interface Props {
  tournament: Tournament;
  teams: Team[];
  players: Player[];
  onRefresh: () => void;
}

export const TeamsManagerTab: React.FC<Props> = ({ tournament, teams, players, onRefresh }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Pre-Purchase Player modal state
  const [prePurchaseTeamId, setPrePurchaseTeamId] = useState<number | null>(null);
  const [selectedPrePlayerId, setSelectedPrePlayerId] = useState<string>("");
  const [prePurchaseAmount, setPrePurchaseAmount] = useState<string>("");
  const [prePurchaseSaving, setPrePurchaseSaving] = useState(false);
  const [prePurchaseError, setPrePurchaseError] = useState("");
  const [prePurchaseNotice, setPrePurchaseNotice] = useState("");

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

  const prePurchaseTeam = useMemo(
    () => teams.find((t) => t.id === prePurchaseTeamId) || null,
    [teams, prePurchaseTeamId]
  );

  const availableForPrePurchase = useMemo(
    () =>
      players.filter(
        (p) =>
          p.registration_status === "APPROVED" &&
          p.auction_status !== "SOLD" &&
          p.auction_status !== "ON_BLOCK"
      ),
    [players]
  );

  const prePurchaseTeamOwnedPlayers = useMemo(
    () =>
      prePurchaseTeam
        ? players.filter(
            (p) => p.auction_status === "SOLD" && p.sold_to_team === prePurchaseTeam.id
          )
        : [],
    [players, prePurchaseTeam]
  );

  const filteredWithMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams
      .filter((t) => (!statusFilter ? true : t.registration_status === statusFilter))
      .map((t) => {
        const owned = players.filter((p) => p.auction_status === "SOLD" && p.sold_to_team === t.id);
        if (!q) {
          return { team: t, owned, matchedPlayers: [] as Player[], matched: true };
        }
        const teamMatch =
          t.name.toLowerCase().includes(q) ||
          t.short_name.toLowerCase().includes(q) ||
          (t.owner_name || "").toLowerCase().includes(q) ||
          (t.city || "").toLowerCase().includes(q);
        const matchedPlayers = owned.filter((p) => {
          const serial = formatPlayerSerial(p.player_code, p.id).toLowerCase();
          return (
            p.full_name.toLowerCase().includes(q) ||
            serial.includes(q) ||
            (p.player_code || "").toLowerCase().includes(q)
          );
        });
        return { team: t, owned, matchedPlayers, matched: teamMatch || matchedPlayers.length > 0 };
      })
      .filter((entry) => entry.matched);
  }, [teams, players, statusFilter, search]);

  const openPrePurchaseModal = (team: Team) => {
    setPrePurchaseTeamId(team.id);
    setSelectedPrePlayerId("");
    setPrePurchaseAmount("");
    setPrePurchaseError("");
    setPrePurchaseNotice("");
  };

  const closePrePurchaseModal = () => {
    setPrePurchaseTeamId(null);
    setSelectedPrePlayerId("");
    setPrePurchaseAmount("");
    setPrePurchaseError("");
    setPrePurchaseNotice("");
  };

  const handleSelectPrePlayer = (playerIdStr: string) => {
    setSelectedPrePlayerId(playerIdStr);
    setPrePurchaseError("");
    const found = availableForPrePurchase.find((p) => String(p.id) === playerIdStr);
    if (found) {
      setPrePurchaseAmount(String(Math.round(found.base_price || 0)));
    }
  };

  const handleSubmitPrePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prePurchaseTeam) return;
    setPrePurchaseError("");
    setPrePurchaseNotice("");
    const pid = Number(selectedPrePlayerId);
    const amt = Number(prePurchaseAmount);
    if (!pid) {
      setPrePurchaseError("Please select a player to pre-purchase.");
      return;
    }
    if (Number.isNaN(amt) || amt < 0) {
      setPrePurchaseError("Please enter a valid non-negative purchase amount.");
      return;
    }
    setPrePurchaseSaving(true);
    try {
      const res = await api.post(`/teams/${prePurchaseTeam.id}/pre-purchase/`, {
        player_id: pid,
        amount: amt,
      });
      setSelectedPrePlayerId("");
      setPrePurchaseAmount("");
      setPrePurchaseNotice(res.data?.detail || "Player pre-purchased successfully.");
      onRefresh();
    } catch (err: any) {
      setPrePurchaseError(extractErrorMessage(err, "Could not pre-purchase player."));
    } finally {
      setPrePurchaseSaving(false);
    }
  };

  const handleRemovePrePurchase = async (player: Player) => {
    if (!prePurchaseTeam) return;
    if (
      !window.confirm(
        `Remove pre-purchased player "${player.full_name}" from ${prePurchaseTeam.name} and refund ${formatCurrency(
          player.sold_price,
          sym
        )} to team budget?`
      )
    ) {
      return;
    }
    setPrePurchaseError("");
    setPrePurchaseNotice("");
    setPrePurchaseSaving(true);
    try {
      const res = await api.post(`/teams/${prePurchaseTeam.id}/remove-pre-purchase/`, {
        player_id: player.id,
      });
      setPrePurchaseNotice(res.data?.detail || "Pre-purchased player removed.");
      onRefresh();
    } catch (err: any) {
      setPrePurchaseError(extractErrorMessage(err, "Could not remove pre-purchased player."));
    } finally {
      setPrePurchaseSaving(false);
    }
  };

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
              placeholder="Search by Player Name, Player ID or Team Name"
              className="field-input pl-9 py-2 text-sm w-72 sm:w-80"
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/teams/pdf/`,
                `${tournament.slug || "tournament"}-all-teams.pdf`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download All Teams PDF.")))
            }
            className="px-3.5 py-2 rounded-lg surface-gold hover:bg-amber-100 text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" /> Download All Teams PDF
          </button>
          <button
            onClick={openAddForm}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Add Team
          </button>
        </div>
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
                  <span className="font-display font-bold text-blue-800 text-sm">
                    {form.short_name || "LOGO"}
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-sm font-semibold text-blue-800 cursor-pointer">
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
                className="px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm disabled:opacity-50"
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
              {filteredWithMatches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No teams found.
                  </td>
                </tr>
              ) : (
                filteredWithMatches.map(({ team: t, owned, matchedPlayers }) => {
                  const logo = resolveMediaUrl(t.logo);
                  const preCount = owned.filter((p) => p.is_pre_purchased).length;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                            {logo ? (
                              <img
                                src={logo}
                                alt={t.short_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs font-bold text-blue-800">
                                {t.short_name}
                              </span>
                            )}
                          </div>
                          <div>
                            <Link
                              to={`/teams/${t.id}`}
                              className="font-bold text-slate-900 hover:text-blue-700 inline-flex items-center gap-1"
                            >
                              {t.name}{" "}
                              <span className="text-xs font-semibold text-blue-700">
                                ({t.short_name})
                              </span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </Link>
                            <div className="text-xs text-slate-500">{t.registration_code}</div>
                            {matchedPlayers.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {matchedPlayers.map((mp) => (
                                  <span
                                    key={mp.id}
                                    className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-900"
                                  >
                                    #{formatPlayerSerial(mp.player_code, mp.id)} {mp.full_name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-700">
                        <div>{t.owner_name || "—"}</div>
                        <div className="text-xs text-slate-500">{t.city}</div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-bold text-blue-800">
                          {formatCurrency(t.remaining_purse, sym)}
                        </div>
                        <div className="text-xs text-slate-500">
                          Spent {formatCurrency(t.amount_spent, sym)} of{" "}
                          {formatCurrency(t.total_purse, sym)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-slate-800">
                        <div>
                          {t.players_purchased} / {t.squad_size_target}
                        </div>
                        {preCount > 0 && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            {preCount} Pre-Purchased
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            t.registration_status === "APPROVED"
                              ? "bg-blue-50 text-blue-800 border border-blue-200"
                              : t.registration_status === "PENDING"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}
                        >
                          {t.registration_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => openPrePurchaseModal(t)}
                            title="Pre-Purchase / Add Player before live auction"
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <UserPlus className="w-3.5 h-3.5" /> Pre-Purchase Player
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadApiFile(
                                `/teams/${t.id}/pdf/`,
                                `team-${t.short_name.toLowerCase()}.pdf`
                              ).catch((err) =>
                                alert(extractErrorMessage(err, "Failed to download Team PDF."))
                              )
                            }
                            title={`Download ${t.name} PDF`}
                            className="px-2.5 py-1.5 rounded-lg surface-gold hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>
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

      {/* Pre-Purchase / Add Player Modal */}
      {prePurchaseTeam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={closePrePurchaseModal}
        >
          <div
            className="surface-elevated rounded-2xl max-w-2xl w-full p-6 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Pre-Purchase Player — {prePurchaseTeam.name} ({prePurchaseTeam.short_name})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pre-purchased players are immediately deducted from team purse and excluded from
                  the live auction pool.
                </p>
              </div>
              <button
                type="button"
                onClick={closePrePurchaseModal}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Budget Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-center">
                <div className="text-[11px] uppercase tracking-wider text-slate-500">
                  Total Budget
                </div>
                <div className="font-display text-base font-bold text-slate-900 mt-0.5">
                  {formatCurrency(prePurchaseTeam.total_purse, sym)}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-center">
                <div className="text-[11px] uppercase tracking-wider text-slate-500">Spent</div>
                <div className="font-display text-base font-bold text-amber-700 mt-0.5">
                  {formatCurrency(prePurchaseTeam.amount_spent, sym)}
                </div>
              </div>
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-center">
                <div className="text-[11px] uppercase tracking-wider text-blue-700">
                  Remaining Purse
                </div>
                <div className="font-display text-base font-bold text-blue-900 mt-0.5">
                  {formatCurrency(prePurchaseTeam.remaining_purse, sym)}
                </div>
              </div>
            </div>

            {prePurchaseError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {prePurchaseError}
              </div>
            )}
            {prePurchaseNotice && (
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-800">
                {prePurchaseNotice}
              </div>
            )}

            {/* Add / Pre-Purchase Form */}
            <form
              onSubmit={handleSubmitPrePurchase}
              className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Add / Pre-Purchase Available Player
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="field-label">Select Player</label>
                  <select
                    value={selectedPrePlayerId}
                    onChange={(e) => handleSelectPrePlayer(e.target.value)}
                    className="field-input"
                  >
                    <option value="">Choose an available approved player...</option>
                    {availableForPrePurchase.map((p) => (
                      <option key={p.id} value={p.id}>
                        {formatPlayerSerial(p.player_code, p.id)} — {p.full_name} ({p.role_display},
                        Base {formatCurrency(p.base_price, sym)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Purchase Amount ({sym})</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={prePurchaseAmount}
                    onChange={(e) => setPrePurchaseAmount(e.target.value.replace(/[^\d]/g, ""))}
                    placeholder="e.g. 100000"
                    className="field-input"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-slate-500">
                  {availableForPrePurchase.length} available approved player(s)
                </span>
                <button
                  type="submit"
                  disabled={prePurchaseSaving || !selectedPrePlayerId}
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {prePurchaseSaving ? "Processing..." : "Confirm Pre-Purchase"}
                </button>
              </div>
            </form>

            {/* Current Team Squad (Pre-Purchased & Auction Players) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Team Players ({prePurchaseTeamOwnedPlayers.length})
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    downloadApiFile(
                      `/teams/${prePurchaseTeam.id}/pdf/`,
                      `team-${prePurchaseTeam.short_name.toLowerCase()}.pdf`
                    ).catch((err) =>
                      alert(extractErrorMessage(err, "Failed to download Team PDF."))
                    )
                  }
                  className="px-3 py-1 rounded-lg surface-gold hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Download Team PDF
                </button>
              </div>

              {prePurchaseTeamOwnedPlayers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No players owned by this team yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {prePurchaseTeamOwnedPlayers.map((p) => {
                    const serial = formatPlayerSerial(p.player_code, p.id);
                    const pPhoto = resolveMediaUrl(p.photo);
                    return (
                      <div
                        key={p.id}
                        className="p-3 bg-white flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-20 h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-xs">
                            {pPhoto ? (
                              <img
                                src={pPhoto}
                                alt={p.full_name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-bold text-blue-700 text-lg">
                                {p.full_name[0]}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 truncate">
                              <span className="font-mono text-xs text-blue-700 mr-1.5">
                                {serial}
                              </span>
                              {p.full_name}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-1.5">
                              <span>{p.role_display}</span>
                              <span>•</span>
                              <span
                                className={`font-semibold ${
                                  p.is_pre_purchased ? "text-amber-700" : "text-blue-700"
                                }`}
                              >
                                {p.is_pre_purchased ? "Pre-Purchased" : "Live Auction"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="font-display font-bold text-sm text-slate-900">
                            {formatCurrency(p.sold_price, sym)}
                          </div>
                          {p.is_pre_purchased && (
                            <button
                              type="button"
                              disabled={prePurchaseSaving}
                              onClick={() => handleRemovePrePurchase(p)}
                              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 text-xs font-semibold transition disabled:opacity-40"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
