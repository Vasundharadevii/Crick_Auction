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
    team_purse: String(s.team_purse),
    squad_size: String(s.squad_size),
    min_squad_size: String(s.min_squad_size),
    max_squad_size: String(s.max_squad_size),
    default_base_price: String(s.default_base_price),
    min_bid_increment: String(s.min_bid_increment),
    countdown_seconds: String(s.countdown_seconds),
    reset_timer_on_bid: s.reset_timer_on_bid,
    allow_reauction: s.allow_reauction,
    unsold_rule: s.unsold_rule,
    max_overseas_players: String(s.max_overseas_players || 0),
    payment_required_for_approval: s.payment_required_for_approval,
    custom_rules: s.custom_rules || "",
    sync_team_purses: false,
  });

  const [roleReqs, setRoleReqs] = useState<Record<string, number>>({
    BATTER: s.role_requirements?.BATTER || 0,
    BOWLER: s.role_requirements?.BOWLER || 0,
    ALL_ROUNDER: s.role_requirements?.ALL_ROUNDER || 0,
    WICKETKEEPER: s.role_requirements?.WICKETKEEPER || 0,
  });

  const [newCat, setNewCat] = useState({ name: "", base_price: "25000", color_code: "#00e5ff" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const cleanedRoles: Record<string, number> = {};
      Object.entries(roleReqs).forEach(([k, v]) => {
        if (v > 0) cleanedRoles[k] = v;
      });
      await api.patch(`/tournaments/${tournament.id}/settings/`, {
        ...form,
        team_purse: Number(form.team_purse),
        squad_size: Number(form.squad_size),
        min_squad_size: Number(form.min_squad_size),
        max_squad_size: Number(form.max_squad_size),
        default_base_price: Number(form.default_base_price),
        min_bid_increment: Number(form.min_bid_increment),
        countdown_seconds: Number(form.countdown_seconds),
        max_overseas_players: Number(form.max_overseas_players),
        role_requirements: cleanedRoles,
      });
      setNotice("Auction rules saved successfully!");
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
      base_price: Number(newCat.base_price),
      color_code: newCat.color_code,
      display_order: tournament.categories.length + 1,
    });
    setNewCat({ name: "", base_price: "25000", color_code: "#00e5ff" });
    onRefresh();
  };

  const handleDeleteCategory = async (id: number) => {
    await api.delete(`/categories/${id}/`);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Auction Rules & Max-Bid Configuration
            </h3>
            <p className="text-xs text-slate-400">
              All changes dynamically govern backend bid validation and maximum bid calculations.
            </p>
          </div>
          {notice && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4" /> {notice}
            </span>
          )}
        </div>

        {error && <div className="text-xs text-red-300">{error}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-blue-200 mb-1">Auction Mode</label>
            <select
              value={form.auction_mode}
              onChange={(e) => setForm({ ...form, auction_mode: e.target.value as any })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            >
              <option value="LIVE_OPERATOR">Sequential / Operator</option>
              <option value="CATEGORY_WISE">Category-Wise</option>
              <option value="RANDOM">Random Order</option>
              <option value="MANUAL">Manual Selection</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">
              Team Purse ({tournament.currency_symbol})
            </label>
            <input
              type="number"
              value={form.team_purse}
              onChange={(e) => setForm({ ...form, team_purse: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Default Base Price</label>
            <input
              type="number"
              value={form.default_base_price}
              onChange={(e) => setForm({ ...form, default_base_price: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Min Bid Increment</label>
            <input
              type="number"
              value={form.min_bid_increment}
              onChange={(e) => setForm({ ...form, min_bid_increment: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Min Squad Size (Required)</label>
            <input
              type="number"
              value={form.min_squad_size}
              onChange={(e) => setForm({ ...form, min_squad_size: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Target Squad Size</label>
            <input
              type="number"
              value={form.squad_size}
              onChange={(e) => setForm({ ...form, squad_size: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Max Squad Size</label>
            <input
              type="number"
              value={form.max_squad_size}
              onChange={(e) => setForm({ ...form, max_squad_size: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Countdown (Seconds)</label>
            <input
              type="number"
              value={form.countdown_seconds}
              onChange={(e) => setForm({ ...form, countdown_seconds: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Unsold Rule</label>
            <select
              value={form.unsold_rule}
              onChange={(e) => setForm({ ...form, unsold_rule: e.target.value as any })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            >
              <option value="REAUCTION_AT_BASE">Re-auction at Base Price</option>
              <option value="REAUCTION_HALF_BASE">Re-auction at 50% Base</option>
              <option value="NO_REAUCTION">No Re-auction</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-blue-200 mb-1">Max Overseas (0 = Unlimited)</label>
            <input
              type="number"
              min={0}
              value={form.max_overseas_players}
              onChange={(e) => setForm({ ...form, max_overseas_players: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
            />
          </div>
        </div>

        {/* Role Requirements (for Max Bid Reserve Calculator) */}
        <div className="pt-3 border-t border-cyan-400/15">
          <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 mb-2">
            Minimum Role Requirements per Team (0 = No Restriction)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(["BATTER", "BOWLER", "ALL_ROUNDER", "WICKETKEEPER"] as const).map((r) => (
              <div key={r}>
                <label className="block text-[11px] text-slate-300 mb-1">{r}</label>
                <input
                  type="number"
                  min={0}
                  value={roleReqs[r]}
                  onChange={(e) => setRoleReqs({ ...roleReqs, [r]: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-xs text-blue-100">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.reset_timer_on_bid}
              onChange={(e) => setForm({ ...form, reset_timer_on_bid: e.target.checked })}
            />
            Reset countdown timer on new bid
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.allow_reauction}
              onChange={(e) => setForm({ ...form, allow_reauction: e.target.checked })}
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
            />
            Require verified payment before player approval
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.sync_team_purses}
              onChange={(e) => setForm({ ...form, sync_team_purses: e.target.checked })}
            />
            Sync purse to teams with ₹0 spent
          </label>
        </div>

        <div>
          <label className="block text-xs text-blue-200 mb-1">Custom Auction Rules / Notes</label>
          <textarea
            rows={2}
            value={form.custom_rules}
            onChange={(e) => setForm({ ...form, custom_rules: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-xs font-bold uppercase inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Auction Settings"}
        </button>
      </form>

      {/* Player Categories */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-xl font-bold text-white">Player Categories</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {tournament.categories.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-xl bg-[#040d24] border border-cyan-400/20 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: c.color_code }}
                  />
                  <span className="font-bold text-white text-sm">{c.name}</span>
                </div>
                <div className="text-xs text-cyan-300 mt-1">
                  Base: {formatCurrency(c.base_price, tournament.currency_symbol)}
                </div>
              </div>
              <button
                onClick={() => handleDeleteCategory(c.id)}
                className="p-1.5 text-slate-500 hover:text-red-400"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-wrap items-center gap-2 pt-2">
          <input
            required
            placeholder="New Category (e.g. Icon)"
            value={newCat.name}
            onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
            className="px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-xs text-white"
          />
          <input
            type="number"
            placeholder="Base Price"
            value={newCat.base_price}
            onChange={(e) => setNewCat({ ...newCat, base_price: e.target.value })}
            className="w-32 px-3 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-xs text-white"
          />
          <input
            type="color"
            value={newCat.color_code}
            onChange={(e) => setNewCat({ ...newCat, color_code: e.target.value })}
            className="w-10 h-9 rounded bg-transparent cursor-pointer"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 border border-cyan-400/40 text-cyan-200 text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Category
          </button>
        </form>
      </div>
    </div>
  );
};
