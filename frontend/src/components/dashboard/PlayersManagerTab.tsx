import React, { useState } from "react";
import {
  Plus,
  Check,
  X,
  Trash2,
  Search,
  Upload,
  FileSpreadsheet,
  FileText,
  Download,
  Pencil,
  Crop,
  Image as ImageIcon,
} from "lucide-react";
import {
  api,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  formatPlayerSerial,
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

const TIER_BADGE: Record<string, { label: string; cls: string }> = {
  STAR: { label: "Star Player", cls: "bg-sky-50 text-sky-800 border border-sky-300" },
  GOLD: { label: "Gold Player", cls: "bg-amber-50 text-amber-800 border border-amber-300" },
  SILVER: { label: "Silver Player", cls: "bg-slate-100 text-slate-700 border border-slate-300" },
};

export const PlayersManagerTab: React.FC<Props> = ({ tournament, players, onRefresh }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [screenshotModal, setScreenshotModal] = useState<{ url: string; title: string } | null>(
    null
  );

  const [rawCropFile, setRawCropFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const getTierPrice = (tier: "STAR" | "GOLD" | "SILVER"): string => {
    const s = tournament.settings;
    if (tier === "STAR") return String(Math.round(s?.star_base_price ?? 50000));
    if (tier === "GOLD") return String(Math.round(s?.gold_base_price ?? 25000));
    return String(Math.round(s?.silver_base_price ?? s?.default_base_price ?? 10000));
  };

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
    category_tier: "SILVER" as "STAR" | "GOLD" | "SILVER",
    base_price: getTierPrice("SILVER"),
    is_overseas: false,
  };
  const [form, setForm] = useState(emptyForm);

  const sym = tournament.currency_symbol;

  const filtered = players.filter((p) => {
    if (statusFilter && p.registration_status !== statusFilter) return false;
    if (roleFilter && p.role !== roleFilter) return false;
    if (tierFilter && (p.category_tier || "SILVER") !== tierFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const serial = formatPlayerSerial(p.player_code, p.id).toLowerCase();
      return (
        p.full_name.toLowerCase().includes(q) ||
        serial.includes(q) ||
        (p.player_code || "").toLowerCase().includes(q) ||
        (p.sold_to_team_name || "").toLowerCase().includes(q) ||
        (p.sold_to_team_short_name || "").toLowerCase().includes(q) ||
        (p.city || "").toLowerCase().includes(q) ||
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
    const tier = (p.category_tier || "SILVER") as "STAR" | "GOLD" | "SILVER";
    setForm({
      player_code: p.player_code || "",
      full_name: p.full_name || "",
      age: String(p.age || ""),
      city: p.city || "",
      phone: (p.phone || "").replace(/[^\d]/g, "").slice(0, 10),
      email: p.email || "",
      role: p.role || "",
      batting_style: p.batting_style || "",
      bowling_style: p.bowling_style || "",
      category_tier: tier,
      base_price: String(Math.round(p.base_price || Number(getTierPrice(tier)))),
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

  // Allow organizer to crop the existing player photo directly during editing
  const handleCropExistingPhoto = async () => {
    if (!photoPreview) return;
    try {
      const resp = await fetch(photoPreview);
      const blob = await resp.blob();
      const file = new File([blob], "existing-player-photo.jpg", {
        type: blob.type || "image/jpeg",
      });
      setRawCropFile(file);
    } catch {
      setError("Could not load existing image for cropping. Please upload a new photo to crop.");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.full_name.trim() || !form.role || !form.batting_style || !form.bowling_style) {
      setError("Player Name, Role, Batting Hand, and Bowling Style are mandatory.");
      return;
    }
    if (!editingPlayer && !photoFile) {
      setError("Player Photo is mandatory when adding a new player.");
      return;
    }
    if (form.phone.trim() && !/^\d{10}$/.test(form.phone.trim())) {
      setError("Phone number must contain exactly 10 digits (numbers only).");
      return;
    }
    const parsedBase = Number(form.base_price);
    if (form.base_price === "" || Number.isNaN(parsedBase) || parsedBase < 0) {
      setError("Please enter a valid non-negative Base Price.");
      return;
    }

    // Confirm when organizer changes category or base price of an existing un-sold player
    if (
      editingPlayer &&
      editingPlayer.auction_status !== "SOLD" &&
      (form.category_tier !== (editingPlayer.category_tier || "SILVER") ||
        parsedBase !== Math.round(editingPlayer.base_price))
    ) {
      const tierLabel = TIER_BADGE[form.category_tier]?.label || form.category_tier;
      const ok = window.confirm(
        `Confirm updating ${editingPlayer.full_name} to ${tierLabel} with Base Price ${formatCurrency(parsedBase, sym)}?`
      );
      if (!ok) return;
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
      fd.append("category_tier", form.category_tier);
      fd.append("base_price", String(parsedBase));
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
              placeholder="Search by Player Name, Player ID or Team Name"
              className="field-input pl-9 py-2 text-sm w-72 sm:w-80"
            />
          </div>
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="field-input py-2 text-sm w-40"
          >
            <option value="">All Categories</option>
            <option value="STAR">Star Player</option>
            <option value="GOLD">Gold Player</option>
            <option value="SILVER">Silver Player</option>
          </select>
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
            className="field-input py-2 text-sm w-36"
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
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/players/pdf/`,
                `${tournament.slug || "tournament"}-registered-players.pdf`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download Players PDF.")))
            }
            className="px-3 py-2 rounded-lg surface-gold hover:bg-amber-100 text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" /> Download Players PDF
          </button>
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/export/zip/`,
                `${tournament.slug || "tournament"}-complete-export.zip`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download ZIP archive.")))
            }
            className="px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5"
            title="Download complete ZIP containing player photos, PDFs, Excel, and CSV data"
          >
            <Download className="w-3.5 h-3.5" /> Download ZIP (Data + Photos)
          </button>
          <a
            href={resolveApiUrl("/players/csv-template/")}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-lg btn-secondary text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> CSV Template
          </a>
          <label className="px-3 py-2 rounded-lg surface-blue hover:bg-blue-100 text-xs font-semibold text-blue-800 inline-flex items-center gap-1.5 cursor-pointer">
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
            className="px-4 py-2 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Player
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="p-3 rounded-xl surface-blue text-sm text-blue-800">{importMsg}</div>
      )}

      {/* Add / Edit Player Modal (Crop Enabled during Editing + Star/Gold/Silver Category) */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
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
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Player Photo + Crop during Editing */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-20 aspect-[3/4] rounded-xl surface-muted border border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Player"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-xs font-semibold text-slate-400">Photo *</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg surface-blue hover:bg-blue-100 text-sm font-semibold text-blue-800 cursor-pointer">
                  {editingPlayer ? <Crop className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                  {editingPlayer
                    ? "Upload & Crop New Photo"
                    : photoPreview
                    ? "Change & Crop Photo"
                    : "Upload Photo *"}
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
                {editingPlayer && photoPreview && (
                  <button
                    type="button"
                    onClick={handleCropExistingPhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg btn-secondary text-xs"
                  >
                    <Crop className="w-3.5 h-3.5" /> Crop Current Photo
                  </button>
                )}
              </div>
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
                <label className="field-label">Phone (10 Digits)</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.phone}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      phone: e.target.value.replace(/[^\d]/g, "").slice(0, 10),
                    })
                  }
                  placeholder="10-digit mobile"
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

              {/* Organizer-Only Star / Gold / Silver Category + Auto-Calculated Base Price */}
              <div>
                <label className="field-label">
                  Player Category <span className="text-red-600">*</span>
                </label>
                <select
                  value={form.category_tier}
                  disabled={editingPlayer?.auction_status === "SOLD"}
                  onChange={(e) => {
                    const tier = e.target.value as "STAR" | "GOLD" | "SILVER";
                    setForm({
                      ...form,
                      category_tier: tier,
                      base_price: getTierPrice(tier),
                    });
                  }}
                  className="field-input"
                >
                  <option value="STAR">
                    Star Player ({formatCurrency(Number(getTierPrice("STAR")), sym)})
                  </option>
                  <option value="GOLD">
                    Gold Player ({formatCurrency(Number(getTierPrice("GOLD")), sym)})
                  </option>
                  <option value="SILVER">
                    Silver Player ({formatCurrency(Number(getTierPrice("SILVER")), sym)})
                  </option>
                </select>
              </div>
              <div>
                <label className="field-label">Base Price ({sym})</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  disabled={editingPlayer?.auction_status === "SOLD"}
                  value={form.base_price}
                  onChange={(e) =>
                    setForm({ ...form, base_price: e.target.value.replace(/[^\d]/g, "") })
                  }
                  className="field-input disabled:opacity-60"
                />
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Auto-filled from category (editable by organizer).
                </p>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_overseas}
                    onChange={(e) => setForm({ ...form, is_overseas: e.target.checked })}
                    className="rounded accent-blue-700"
                  />
                  Overseas Player
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-lg btn-secondary text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg btn-primary text-sm"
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
            <thead className="bg-slate-100 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Category & Role</th>
                <th className="px-4 py-3.5">Base Price</th>
                <th className="px-4 py-3.5">Registration & Payment Proof</th>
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
                  const ssUrl = resolveMediaUrl(p.payment_screenshot);
                  const tierInfo = TIER_BADGE[p.category_tier || "SILVER"] || TIER_BADGE.SILVER;
                  const serial = formatPlayerSerial(p.player_code, p.id);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            disabled={!photo}
                            onClick={() =>
                              photo &&
                              setScreenshotModal({
                                url: photo,
                                title: `${serial} — ${p.full_name}`,
                              })
                            }
                            title={photo ? `View ${p.full_name} full photo` : undefined}
                            className="w-24 h-28 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-sm hover:border-blue-400 transition disabled:cursor-default"
                          >
                            {photo ? (
                              <img
                                src={photo}
                                alt={p.full_name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-blue-700">
                                {p.full_name[0]}
                              </div>
                            )}
                          </button>
                          <div>
                            <div className="font-bold text-slate-900 text-base">
                              <span className="font-mono text-xs text-blue-700 mr-1.5">
                                {serial}
                              </span>
                              {p.full_name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Age {p.age} • {p.city || "—"} • {p.phone}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm space-y-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${tierInfo.cls}`}
                        >
                          {tierInfo.label}
                        </span>
                        <div className="font-semibold text-slate-900">{p.role_display}</div>
                        <div className="text-xs text-slate-500">{p.batting_style_display}</div>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {formatCurrency(p.base_price, sym)}
                      </td>
                      <td className="px-4 py-3 space-y-1.5">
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
                                ? "surface-blue text-blue-800"
                                : "surface-gold text-amber-800"
                            }`}
                          >
                            Pay: {p.payment_status}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {p.payment_transaction_id ? (
                            <span className="text-xs font-mono text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              Txn: {p.payment_transaction_id}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">No Txn ID</span>
                          )}
                          {ssUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setScreenshotModal({
                                  url: ssUrl,
                                  title: `${p.full_name} — Payment Proof (${p.payment_transaction_id || "N/A"})`,
                                })
                              }
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> Screenshot
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            p.is_pre_purchased
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : p.auction_status === "SOLD"
                              ? "bg-blue-50 text-blue-800 border border-blue-200"
                              : p.auction_status === "UNSOLD"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {p.is_pre_purchased ? "PRE-PURCHASED" : p.auction_status}
                        </span>
                        {p.sold_to_team_name && (
                          <div className="text-xs text-blue-700 font-semibold mt-1">
                            {p.sold_to_team_name} ({formatCurrency(p.sold_price, sym)})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            title="Edit Player & Assign Category"
                            className="px-2.5 py-1.5 rounded-lg btn-secondary text-xs inline-flex items-center gap-1"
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
                              className="px-2.5 py-1.5 rounded-lg btn-primary text-xs inline-flex items-center gap-1"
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

      {/* Payment Screenshot Preview Lightbox */}
      {screenshotModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={() => setScreenshotModal(null)}
        >
          <div
            className="surface-elevated rounded-2xl max-w-2xl w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="font-display text-base font-bold text-slate-900">
                {screenshotModal.title}
              </h4>
              <button
                type="button"
                onClick={() => setScreenshotModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex justify-center bg-[#f4f7fb] rounded-xl p-2">
              <img
                src={screenshotModal.url}
                alt="Payment proof"
                className="max-w-full max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Image Crop Modal for Organizer Player Editing */}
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
