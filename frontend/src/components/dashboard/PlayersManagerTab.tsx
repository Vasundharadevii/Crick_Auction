import React, { useState } from "react";
import {
  Plus,
  Check,
  X,
  Trash2,
  Search,
  Upload,
  FileSpreadsheet,
  Download,
  Pencil,
  Crop,
} from "lucide-react";
import {
  api,
  extractErrorMessage,
  formatCurrency,
  resolveApiUrl,
  resolveMediaUrl,
} from "../../services/api";
import { Player, Tournament } from "../../types";
import { ImageCropModal } from "../ImageCropModal";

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
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [rawCropFile, setRawCropFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const emptyForm = {
    player_code: "",
    full_name: "",
    age: "",
    city: "",
    phone: "",
    email: "",
    role: "",
    batting_style: "",
    bowling_style: "",
    category: "",
    base_price: String(Math.round(tournament.settings?.default_base_price || 10000)),
    is_overseas: false,
  };
  const [form, setForm] = useState(emptyForm);

  const sym = tournament.currency_symbol;

  const filtered = players.filter((p) => {
    if (statusFilter && p.registration_status !== statusFilter) return false;
    if (roleFilter && p.role !== roleFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.player_code.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        (p.payment_transaction_id || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openAddForm = () => {
    setEditingPlayer(null);
    setForm(emptyForm);
    setPhotoFile(null);
    setPhotoPreview(null);
    setError("");
    setShowAdd(true);
  };

  const openEditForm = (p: Player) => {
    setShowAdd(false);
    setEditingPlayer(p);
    setForm({
      player_code: p.player_code || "",
      full_name: p.full_name || "",
      age: String(p.age || ""),
      city: p.city || "",
      phone: p.phone || "",
      email: p.email || "",
      role: p.role || "",
      batting_style: p.batting_style || "",
      bowling_style: p.bowling_style || "",
      category: p.category ? String(p.category) : "",
      base_price: String(Math.round(p.base_price || 0)),
      is_overseas: Boolean(p.is_overseas),
    });
    setPhotoFile(null);
    setPhotoPreview(resolveMediaUrl(p.photo));
    setError("");
  };

  const closeModal = () => {
    setShowAdd(false);
    setEditingPlayer(null);
    setPhotoFile(null);
    setPhotoPreview(null);
    setError("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.full_name.trim() || !form.role || !form.batting_style || !form.bowling_style) {
      setError("Player Name, Role, Batting Hand, and Bowling Style are mandatory.");
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      if (!editingPlayer) fd.append("tournament", String(tournament.id));
      if (form.player_code.trim()) fd.append("player_code", form.player_code.trim());
      fd.append("full_name", form.full_name.trim());
      if (form.age) fd.append("age", form.age);
      fd.append("city", form.city.trim());
      fd.append("phone", form.phone.trim());
      fd.append("email", form.email.trim());
      fd.append("role", form.role);
      fd.append("batting_style", form.batting_style);
      fd.append("bowling_style", form.bowling_style);
      if (form.category) fd.append("category", form.category);
      if (form.base_price) fd.append("base_price", form.base_price);
      fd.append("is_overseas", String(form.is_overseas));
      if (photoFile) fd.append("photo", photoFile);

      if (editingPlayer) {
        await api.patch(`/players/${editingPlayer.id}/`, fd);
      } else {
        await api.post("/players/", fd);
      }
      closeModal();
      onRefresh();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not save player."));
    } finally {
      setSaving(false);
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
        if (!window.confirm("Delete this player permanently?")) return;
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

  const formModalOpen = showAdd || Boolean(editingPlayer);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, serial, txn ID..."
              className="field-input pl-9 py-2 text-sm w-60"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="field-input py-2 text-sm w-36"
          >
            <option value="">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="field-input py-2 text-sm w-40"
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
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> CSV Template
          </a>
          <label className="px-3 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-xs font-semibold text-teal-800 inline-flex items-center gap-1.5 cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Bulk Import
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleBulkImport}
              className="hidden"
            />
          </label>
          <button
            onClick={openAddForm}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Add Player
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900">
          {importMsg}
        </div>
      )}

      {/* Add / Edit Player Modal */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="surface-elevated rounded-2xl max-w-2xl w-full p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-xl font-bold text-slate-900">
                {editingPlayer ? `Edit Player — ${editingPlayer.full_name}` : "Add Player Manually"}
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

            {/* Player Photo + Crop */}
            <div className="flex items-center gap-4">
              <div className="w-20 aspect-[3/4] rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Player"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-xs font-semibold text-slate-400">No Photo</span>
                )}
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-sm font-semibold text-teal-800 cursor-pointer">
                {photoPreview ? <Crop className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                {photoPreview ? "Change & Crop Photo" : "Upload & Crop Photo"}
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
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Player Serial / Code</label>
                <input
                  value={form.player_code}
                  onChange={(e) => setForm({ ...form, player_code: e.target.value })}
                  placeholder="Auto if empty"
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Age</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={2}
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value.replace(/[^\d]/g, "") })}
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
                <label className="field-label">City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">
                  Playing Role <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="field-input"
                >
                  <option value="">Select Player Role</option>
                  <option value="BATTER">Batter</option>
                  <option value="BOWLER">Bowler</option>
                  <option value="ALL_ROUNDER">All-Rounder</option>
                  <option value="WICKETKEEPER">Wicketkeeper</option>
                  <option value="WICKETKEEPER_BATTER">Wicketkeeper-Batter</option>
                </select>
              </div>
              <div>
                <label className="field-label">
                  Batting Hand <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={form.batting_style}
                  onChange={(e) => setForm({ ...form, batting_style: e.target.value })}
                  className="field-input"
                >
                  <option value="">Select Batting Hand</option>
                  <option value="RIGHT_HAND">Right-Hand Bat</option>
                  <option value="LEFT_HAND">Left-Hand Bat</option>
                </select>
              </div>
              <div>
                <label className="field-label">
                  Bowling Style <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={form.bowling_style}
                  onChange={(e) => setForm({ ...form, bowling_style: e.target.value })}
                  className="field-input"
                >
                  <option value="">Select Bowling Style</option>
                  <option value="NONE">Does Not Bowl</option>
                  <option value="RIGHT_ARM_FAST">Right-Arm Fast</option>
                  <option value="RIGHT_ARM_MEDIUM">Right-Arm Medium</option>
                  <option value="RIGHT_ARM_OFFBREAK">Right-Arm Offbreak</option>
                  <option value="RIGHT_ARM_LEGBREAK">Right-Arm Legbreak</option>
                  <option value="LEFT_ARM_FAST">Left-Arm Fast</option>
                  <option value="LEFT_ARM_MEDIUM">Left-Arm Medium</option>
                  <option value="LEFT_ARM_ORTHODOX">Left-Arm Orthodox</option>
                  <option value="LEFT_ARM_CHINAMAN">Left-Arm Wrist Spin</option>
                </select>
              </div>
              <div>
                <label className="field-label">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => {
                    const cat = tournament.categories.find((c) => String(c.id) === e.target.value);
                    setForm({
                      ...form,
                      category: e.target.value,
                      base_price: cat ? String(Math.round(cat.base_price)) : form.base_price,
                    });
                  }}
                  className="field-input"
                >
                  <option value="">General</option>
                  {tournament.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Base Price ({sym})</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.base_price}
                  onChange={(e) =>
                    setForm({ ...form, base_price: e.target.value.replace(/[^\d]/g, "") })
                  }
                  className="field-input"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_overseas}
                    onChange={(e) => setForm({ ...form, is_overseas: e.target.checked })}
                    className="rounded accent-teal-700"
                  />
                  Overseas Player
                </label>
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
                {saving ? "Saving..." : editingPlayer ? "Save Changes" : "Add Player"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Players Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Role / Hand</th>
                <th className="px-4 py-3.5">Base Price</th>
                <th className="px-4 py-3.5">Registration & Transaction ID</th>
                <th className="px-4 py-3.5">Auction</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No players found.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const photo = resolveMediaUrl(p.photo);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                            {photo ? (
                              <img
                                src={photo}
                                alt={p.full_name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs font-bold text-teal-800">
                                {p.full_name[0]}
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">
                              <span className="font-mono text-xs text-teal-700 mr-1.5">
                                {p.player_code}
                              </span>
                              {p.full_name}
                            </div>
                            <div className="text-xs text-slate-500">
                              Age {p.age} • {p.city || "—"} • {p.phone}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-semibold text-slate-800">{p.role_display}</div>
                        <div className="text-xs text-slate-500">
                          {p.batting_style_display} • {p.category_name || "General"}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {formatCurrency(p.base_price, sym)}
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              p.registration_status === "APPROVED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : p.registration_status === "PENDING"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-red-50 text-red-700 border border-red-200"
                            }`}
                          >
                            {p.registration_status}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              p.payment_status === "PAID" ||
                              p.payment_status === "MANUALLY_VERIFIED"
                                ? "bg-teal-50 text-teal-800 border border-teal-200"
                                : "bg-amber-50 text-amber-800 border border-amber-200"
                            }`}
                          >
                            Pay: {p.payment_status}
                          </span>
                        </div>
                        {p.payment_transaction_id ? (
                          <div className="text-xs font-mono text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 inline-block">
                            Txn ID: {p.payment_transaction_id}
                          </div>
                        ) : (
                          <div className="text-xs text-slate-400">No Txn ID</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            p.auction_status === "SOLD"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : p.auction_status === "UNSOLD"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {p.auction_status}
                        </span>
                        {p.sold_to_team_name && (
                          <div className="text-xs text-emerald-700 font-semibold mt-1">
                            {p.sold_to_team_name} ({formatCurrency(p.sold_price, sym)})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            title="Edit Player"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          {(p.registration_status !== "APPROVED" ||
                            p.payment_status === "PENDING") && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(p.id, "verify_and_approve", p.payment_id)
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {p.payment_status === "PENDING" ? "Verify & Approve" : "Approve"}
                            </button>
                          )}
                          {p.registration_status !== "REJECTED" && (
                            <button
                              type="button"
                              onClick={() => handleAction(p.id, "reject")}
                              title="Reject Player"
                              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 transition"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAction(p.id, "delete")}
                            title="Delete Player"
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
        aspectRatio={3 / 4}
        outputWidth={600}
        outputHeight={800}
        shape="rect"
        title="Crop Player Photo"
        onCancel={() => setRawCropFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setPhotoFile(croppedFile);
          setPhotoPreview(previewUrl);
          setRawCropFile(null);
        }}
      />
    </div>
  );
};
