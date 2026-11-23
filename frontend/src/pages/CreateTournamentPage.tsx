import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trophy, Upload } from "lucide-react";
import { api, extractErrorMessage } from "../services/api";
import { MainLayout } from "../layouts/MainLayout";

export const CreateTournamentPage: React.FC = () => {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [qrFile, setQrFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    name: "",
    season: "Season 2026",
    description: "",
    venue: "",
    location: "",
    start_date: "",
    end_date: "",
    auction_date: "",
    auction_time: "",
    organizer_name: "",
    organizer_email: "",
    organizer_phone: "",
    currency: "INR",
    currency_symbol: "₹",
    registration_fee: "500",
    payment_phone: "8919910279",
    payment_upi_id: "",
    payment_instructions: "",
    team_purse: "1500000",
    squad_size: "15",
    min_squad_size: "11",
    max_squad_size: "18",
    default_base_price: "10000",
    min_bid_increment: "5000",
    countdown_seconds: "30",
    auction_mode: "LIVE_OPERATOR",
    custom_rules: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== "") fd.append(k, v);
      });
      if (logoFile) fd.append("logo", logoFile);
      if (bannerFile) fd.append("banner", bannerFile);
      if (qrFile) fd.append("payment_qr_code", qrFile);

      const res = await api.post("/tournaments/", fd);
      navigate(`/dashboard/tournaments/${res.data.id}`);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not create tournament."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="glass-card rounded-2xl p-6 sm:p-8 border-cyan-400/30">
          <div className="flex items-center gap-3 pb-5 border-b border-cyan-400/20">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
              <Trophy className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-white">Create New Tournament</h1>
              <p className="text-xs text-blue-200/75">
                Configure tournament branding, dates, budgets, squad sizes, and auction rules.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            {/* Basic Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs text-blue-200 mb-1">Tournament Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Maharashtra T20 Champions Cup"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Season / Edition</label>
                <input
                  value={form.season}
                  onChange={(e) => setForm({ ...form, season: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-blue-200 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Venue / Stadium</label>
                <input
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Location / City</label>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Player Registration Fee</label>
                <input
                  type="number"
                  min={0}
                  value={form.registration_fee}
                  onChange={(e) => setForm({ ...form, registration_fee: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
            </div>

            {/* Uploads */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#040c22] border border-dashed border-cyan-400/35 cursor-pointer hover:border-cyan-400">
                <Upload className="w-5 h-5 text-cyan-300 shrink-0" />
                <div className="text-xs min-w-0">
                  <div className="font-bold text-white">Tournament Logo</div>
                  <div className="text-slate-400 truncate">{logoFile ? logoFile.name : "Choose PNG/JPG"}</div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#040c22] border border-dashed border-cyan-400/35 cursor-pointer hover:border-cyan-400">
                <Upload className="w-5 h-5 text-cyan-300 shrink-0" />
                <div className="text-xs min-w-0">
                  <div className="font-bold text-white">Tournament Banner</div>
                  <div className="text-slate-400 truncate">
                    {bannerFile ? bannerFile.name : "Choose PNG/JPG"}
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#040c22] border border-dashed border-amber-400/45 cursor-pointer hover:border-amber-400">
                <Upload className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="text-xs min-w-0">
                  <div className="font-bold text-amber-200">Payment QR Code</div>
                  <div className="text-slate-400 truncate">
                    {qrFile ? qrFile.name : "Upload GPay/PhonePe QR"}
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setQrFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            {/* Direct Payment Number & UPI Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-blue-200 mb-1">
                  Payment Phone Number (GPay / PhonePe / Paytm)
                </label>
                <input
                  value={form.payment_phone}
                  onChange={(e) => setForm({ ...form, payment_phone: e.target.value })}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Payment UPI ID</label>
                <input
                  value={form.payment_upi_id}
                  onChange={(e) => setForm({ ...form, payment_upi_id: e.target.value })}
                  placeholder="e.g. yourname@okicici or 9876543210@ybl"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
            </div>

            {/* Dates & Organizer */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-blue-200 mb-1">Start Date</label>
                <input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">End Date</label>
                <input
                  type="date"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Auction Date</label>
                <input
                  type="date"
                  value={form.auction_date}
                  onChange={(e) => setForm({ ...form, auction_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-blue-200 mb-1">Auction Time</label>
                <input
                  type="time"
                  value={form.auction_time}
                  onChange={(e) => setForm({ ...form, auction_time: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>
            </div>

            {/* Auction Purse & Squad Configuration */}
            <div className="pt-4 border-t border-cyan-400/20">
              <h2 className="font-display text-lg font-bold text-cyan-300 mb-3">
                Initial Auction & Budget Rules
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Currency Symbol</label>
                  <input
                    value={form.currency_symbol}
                    onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Team Purse</label>
                  <input
                    type="number"
                    required
                    value={form.team_purse}
                    onChange={(e) => setForm({ ...form, team_purse: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Default Base Price</label>
                  <input
                    type="number"
                    required
                    value={form.default_base_price}
                    onChange={(e) => setForm({ ...form, default_base_price: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Min Bid Increment</label>
                  <input
                    type="number"
                    required
                    value={form.min_bid_increment}
                    onChange={(e) => setForm({ ...form, min_bid_increment: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Min Squad Size</label>
                  <input
                    type="number"
                    required
                    value={form.min_squad_size}
                    onChange={(e) => setForm({ ...form, min_squad_size: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Target Squad Size</label>
                  <input
                    type="number"
                    required
                    value={form.squad_size}
                    onChange={(e) => setForm({ ...form, squad_size: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Max Squad Size</label>
                  <input
                    type="number"
                    required
                    value={form.max_squad_size}
                    onChange={(e) => setForm({ ...form, max_squad_size: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Countdown (Sec)</label>
                  <input
                    type="number"
                    required
                    value={form.countdown_seconds}
                    onChange={(e) => setForm({ ...form, countdown_seconds: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold uppercase tracking-wider shadow-neon-cyan transition disabled:opacity-50"
            >
              {submitting ? "Creating Tournament..." : "Create Tournament & Open Workspace"}
            </button>
          </form>
        </div>
      </div>
    </MainLayout>
  );
};
