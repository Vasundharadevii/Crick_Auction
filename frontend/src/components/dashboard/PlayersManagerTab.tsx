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
  Pencil,
  Crop,
  Image as ImageIcon,
  ArrowLeftRight,
} from "lucide-react";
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
import { ChangeResultModal } from "./ChangeResultModal";
import { PLAYER_GRID_CLASS, PlayerCard } from "../shared/PlayerCard";

interface Props {
  tournament: Tournament;
  players: Player[];
  teams: Team[];
  onRefresh: () => void;
}

const TIER_BADGE: Record<string, { label: string; cls: string }> = {
  STAR: { label: "Star Player", cls: "bg-sky-50 text-sky-800 border border-sky-300" },
  GOLD: { label: "Gold Player", cls: "bg-amber-50 text-amber-800 border border-amber-300" },
  SILVER: { label: "Silver Player", cls: "bg-slate-100 text-slate-700 border border-slate-300" },
};

export const PlayersManagerTab: React.FC<Props> = ({ tournament, players, teams, onRefresh }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [resultPlayer, setResultPlayer] = useState<Player | null>(null);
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
    tshirt_size: "",
    jersey_number: "",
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
      tshirt_size: p.tshirt_size || "",
      jersey_number: p.jersey_number || "",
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
      fd.append("tshirt_size", form.tshirt_size);
      fd.append("jersey_number", form.jersey_number.trim());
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
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    setImportMsg("Importing...");
    try {
      const fd = new FormData();
      fd.append("tournament", String(tournament.id));
      fd.append("file", file);
      const res = await api.post("/players/bulk-import/", fd);
      const jobs: { id: number; name: string; url: string }[] = res.data.photo_jobs || [];
      const problems: string[] = [...(res.data.errors || [])];
      const queue = [...jobs];
      let finished = 0;
      const worker = async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          for (let attempt = 1; attempt <= 2; attempt++) {
            try {
              await api.post(`/players/${job.id}/import-photo/`, { url: job.url });
              break;
            } catch (err: any) {
              if (attempt === 2) {
                problems.push(`${job.name}: ${extractErrorMessage(err, "photo could not be saved.")}`);
              }
            }
          }
          finished += 1;
          setImportMsg(`Saving photos ${finished}/${jobs.length}... please keep this page open.`);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      setImportMsg([res.data.detail, ...problems].join("\n"));
      onRefresh();
    } catch (err: any) {
      setImportMsg(extractErrorMessage(err, "Bulk import failed."));
    } finally {
      setImporting(false);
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
          <label className="px-3 py-2 rounded-lg surface-blue hover:bg-blue-100 text-xs font-semibold text-blue-800 inline-flex items-center gap-1.5 cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Bulk Import
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleBulkImport}
              disabled={importing}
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
        <div className="p-3 rounded-xl surface-blue text-sm text-blue-800 whitespace-pre-line">{importMsg}</div>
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
                <label className="field-label">T-Shirt Size</label>
                <select
                  value={form.tshirt_size}
                  onChange={(e) => setForm({ ...form, tshirt_size: e.target.value })}
                  className="field-input"
                >
                  <option value="">Not set</option>
                  <option value="XS">XS</option>
                  <option value="S">S</option>
                  <option value="M">M</option>
                  <option value="L">L</option>
                  <option value="XL">XL</option>
                  <option value="XXL">XXL</option>
                  <option value="XXXL">3XL</option>
                </select>
              </div>
              <div>
                <label className="field-label">Jersey Number</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={form.jersey_number}
                  onChange={(e) =>
                    setForm({ ...form, jersey_number: e.target.value.replace(/[^\d]/g, "").slice(0, 3) })
                  }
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

      {/* Players 4-Column Card Grid (Matches Live Auction Player Cards) */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center text-slate-500">
          No players found.
        </div>
      ) : (
        <div className={PLAYER_GRID_CLASS}>
          {filtered.map((p) => {
            const ssUrl = resolveMediaUrl(p.payment_screenshot);
            return (
              <PlayerCard
                key={p.id}
                player={p}
                currencySymbol={sym}
                theme="light"
                showMeta
                onPhotoClick={(url, title) => setScreenshotModal({ url, title })}
                extraBody={
                  <div className="pt-1.5 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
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
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.payment_status === "PAID" || p.payment_status === "MANUALLY_VERIFIED"
                            ? "surface-blue text-blue-800"
                            : "surface-gold text-amber-800"
                        }`}
                      >
                        Pay: {p.payment_status || "NONE"}
                      </span>
                    </div>
                    {(p.payment_transaction_id || ssUrl) && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {p.payment_transaction_id && (
                          <span className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 truncate max-w-[160px]">
                            Txn: {p.payment_transaction_id}
                          </span>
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
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                          >
                            <ImageIcon className="w-3 h-3" /> Proof
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                }
                actions={
                  <div className="flex flex-wrap items-center gap-1.5">
                    {((p.auction_status === "SOLD" && !p.is_pre_purchased) ||
                      (p.auction_status === "UNSOLD" && p.registration_status === "APPROVED")) && (
                      <button
                        type="button"
                        onClick={() => setResultPlayer(p)}
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 transition ${
                          p.auction_status === "SOLD"
                            ? "bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700"
                            : "bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800"
                        }`}
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        {p.auction_status === "SOLD" ? "Change to Unsold" : "Change to Sold"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(p)}
                      title="Edit Player & Assign Category"
                      className="flex-1 px-2.5 py-1.5 rounded-lg btn-secondary text-xs inline-flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    {(p.registration_status !== "APPROVED" || p.payment_status === "PENDING") && (
                      <button
                        type="button"
                        onClick={() => handleAction(p.id, "verify_and_approve", p.payment_id)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg btn-primary text-xs inline-flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {p.payment_status === "PENDING" ? "Verify" : "Approve"}
                      </button>
                    )}
                    {p.registration_status !== "REJECTED" && (
                      <button
                        type="button"
                        onClick={() => handleAction(p.id, "reject")}
                        title="Reject Player"
                        className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAction(p.id, "delete")}
                      title="Delete Player"
                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      {resultPlayer && (
        <ChangeResultModal
          tournament={tournament}
          player={resultPlayer}
          teams={teams}
          onClose={() => setResultPlayer(null)}
          onChanged={() => {
            setResultPlayer(null);
            onRefresh();
          }}
        />
      )}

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
