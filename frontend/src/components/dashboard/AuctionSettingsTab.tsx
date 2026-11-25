import React, { useState } from "react";
import { Save, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { api, extractErrorMessage, formatCurrency } from "../../services/api";
import { Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  onRefresh: () => void;
}

export const AuctionSettingsTab: React.FC<Props> = ({ tournament, onRefresh }) => {
  const s = tournament.settings;
  const [form, setForm] = useState({
    auction_mode: s.auction_mode,
    team_purse: String(Math.round(s.team_purse)),
    squad_size: String(s.squad_size),
    min_squad_size: String(s.min_squad_size),
    max_squad_size: String(s.max_squad_size),
    default_base_price: String(Math.round(s.default_base_price)),
    star_base_price: String(Math.round(s.star_base_price ?? 50000)),
    gold_base_price: String(Math.round(s.gold_base_price ?? 25000)),
    silver_base_price: String(Math.round(s.silver_base_price ?? s.default_base_price ?? 10000)),
    min_bid_increment: String(Math.round(s.min_bid_increment)),
    allow_reauction: s.allow_reauction,
    unsold_rule: s.unsold_rule,
    max_overseas_players: String(s.max_overseas_players || 0),
    payment_required_for_approval: s.payment_required_for_approval,
    custom_rules: s.custom_rules || "",
    sync_team_purses: false,
  });

  const [roleReqs, setRoleReqs] = useState<Record<string, string>>({
    BATTER: String(s.role_requirements?.BATTER || 0),
    BOWLER: String(s.role_requirements?.BOWLER || 0),
    ALL_ROUNDER: String(s.role_requirements?.ALL_ROUNDER || 0),
    WICKETKEEPER: String(s.role_requirements?.WICKETKEEPER || 0),
  });

  const [newCat, setNewCat] = useState({ name: "", base_price: "25000" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const setNum = (key: keyof typeof form, val: string) =>
    setForm({ ...form, [key]: val.replace(/[^\d]/g, "") });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const cleanedRoles: Record<string, number> = {};
      Object.entries(roleReqs).forEach(([k, v]) => {
        const n = Number(v || 0);
        if (n > 0) cleanedRoles[k] = n;
      });
      const res = await api.patch(`/tournaments/${tournament.id}/settings/`, {
        ...form,
        team_purse: Number(form.team_purse),
        squad_size: Number(form.squad_size),
        min_squad_size: Number(form.min_squad_size),
        max_squad_size: Number(form.max_squad_size),
        default_base_price: Number(form.silver_base_price),
        star_base_price: Number(form.star_base_price),
        gold_base_price: Number(form.gold_base_price),
        silver_base_price: Number(form.silver_base_price),
        min_bid_increment: Number(form.min_bid_increment),
        max_overseas_players: Number(form.max_overseas_players || 0),
        role_requirements: cleanedRoles,
      });
      const updatedCount = res.data?.updated_players_count ?? 0;
      setNotice(
        updatedCount > 0
          ? `Settings saved! Base price synced to ${updatedCount} un-auctioned players (sold players unchanged).`
          : "Settings saved!"
      );
      onRefresh();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not save settings."));
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCat.name.trim()) return;
    await api.post("/categories/", {
      tournament: tournament.id,
      name: newCat.name.trim(),
      base_price: Number(tournament.settings?.default_base_price || 10000),
      color_code: "#1f4d3a",
      display_order: tournament.categories.length + 1,
    });
    setNewCat({ name: "", base_price: String(Math.round(tournament.settings?.default_base_price || 10000)) });
    onRefresh();
  };

  const handleDeleteCategory = async (id: number) => {
    await api.delete(`/categories/${id}/`);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900">
              Auction & Budget Rules
            </h3>
            <p className="text-sm text-slate-500">
              Configure team budgets, squad limits, re-auction rules, and minimum role reserves.
            </p>
          </div>
          {notice && (
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700 font-semibold">
              <CheckCircle2 className="w-4 h-4" /> {notice}
            </span>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="field-label">Player Order Mode</label>
            <select
              value={form.auction_mode}
              onChange={(e) => setForm({ ...form, auction_mode: e.target.value as any })}
              className="field-input"
            >
              <option value="LIVE_OPERATOR">Sequential Order</option>
              <option value="CATEGORY_WISE">Category-Wise</option>
              <option value="RANDOM">Random Order</option>
              <option value="MANUAL">Manual Selection</option>
            </select>
          </div>
          <div>
            <label className="field-label">Team Purse ({tournament.currency_symbol})</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.team_purse}
              onChange={(e) => setNum("team_purse", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">
              Star Player Base Price ({tournament.currency_symbol})
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.star_base_price}
              onChange={(e) => setNum("star_base_price", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">
              Gold Player Base Price ({tournament.currency_symbol})
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.gold_base_price}
              onChange={(e) => setNum("gold_base_price", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">
              Silver Player Base Price ({tournament.currency_symbol})
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.silver_base_price}
              onChange={(e) => setNum("silver_base_price", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">
              Bid Increment ({tournament.currency_symbol})
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.min_bid_increment}
              onChange={(e) => setNum("min_bid_increment", e.target.value)}
              className="field-input"
            />
            <p className="text-[11px] text-[#5c564b] mt-1">
              Used for Up/Down Arrow & quick bids.
            </p>
          </div>
          <div>
            <label className="field-label">Min Squad Size</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.min_squad_size}
              onChange={(e) => setNum("min_squad_size", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Target Squad Size</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.squad_size}
              onChange={(e) => setNum("squad_size", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Max Squad Size</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.max_squad_size}
              onChange={(e) => setNum("max_squad_size", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Unsold Player Rule</label>
            <select
              value={form.unsold_rule}
              onChange={(e) => setForm({ ...form, unsold_rule: e.target.value as any })}
              className="field-input"
            >
              <option value="REAUCTION_AT_BASE">Re-auction at Base Price</option>
              <option value="REAUCTION_HALF_BASE">Re-auction at 50% Base</option>
              <option value="NO_REAUCTION">No Re-auction</option>
            </select>
          </div>
          <div>
            <label className="field-label">Max Overseas (0 = Unlimited)</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.max_overseas_players}
              onChange={(e) => setNum("max_overseas_players", e.target.value)}
              className="field-input"
            />
          </div>
        </div>

        {/* Role Requirements */}
        <div className="pt-3 border-t border-slate-200">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
            Minimum Role Requirements per Team (0 = No Restriction)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(["BATTER", "BOWLER", "ALL_ROUNDER", "WICKETKEEPER"] as const).map((r) => (
              <div key={r}>
                <label className="field-label text-xs">{r.replace("_", " ")}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={roleReqs[r]}
                  onChange={(e) =>
                    setRoleReqs({ ...roleReqs, [r]: e.target.value.replace(/[^\d]/g, "") })
                  }
                  className="field-input"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-sm text-slate-700">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.allow_reauction}
              onChange={(e) => setForm({ ...form, allow_reauction: e.target.checked })}
              className="accent-teal-700"
            />
            Allow re-auction of unsold players
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.payment_required_for_approval}
              onChange={(e) =>
                setForm({ ...form, payment_required_for_approval: e.target.checked })
              }
              className="accent-teal-700"
            />
            Require verified payment before player approval
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.sync_team_purses}
              onChange={(e) => setForm({ ...form, sync_team_purses: e.target.checked })}
              className="accent-teal-700"
            />
            Sync purse to teams with ₹0 spent
          </label>
        </div>

        <div>
          <label className="field-label">Custom Rules / Notes</label>
          <textarea
            rows={2}
            value={form.custom_rules}
            onChange={(e) => setForm({ ...form, custom_rules: e.target.value })}
            className="field-input"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Auction Settings"}
        </button>
      </form>

      {/* Player Categories */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-lg font-bold text-slate-900">Player Categories</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {tournament.categories.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
            >
              <div>
                <div className="font-semibold text-slate-900 text-sm">{c.name}</div>
                <div className="text-xs text-teal-700 mt-0.5 font-medium">
                  Base: {formatCurrency(c.base_price, tournament.currency_symbol)}
                </div>
              </div>
              <button
                onClick={() => handleDeleteCategory(c.id)}
                className="p-1.5 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-wrap items-center gap-2.5 pt-2">
          <input
            required
            placeholder="Category Name (e.g. Grade A)"
            value={newCat.name}
            onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
            className="field-input w-64 py-2 text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg surface-sage hover:bg-[#d8e6de] text-[#173c2d] text-sm font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </form>
      </div>
    </div>
  );
};
