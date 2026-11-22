import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { User, Upload, CheckCircle2, Trophy, CreditCard } from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";

export const PlayerRegisterPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<any>(null);

  const [form, setForm] = useState({
    full_name: "",
    age: "22",
    date_of_birth: "",
    phone: "",
    email: "",
    city: "",
    role: "BATTER",
    batting_style: "RIGHT_HAND",
    bowling_style: "NONE",
    category: "",
    experience_years: "2",
    matches: "0",
    runs: "0",
    wickets: "0",
    batting_avg: "0",
    strike_rate: "0",
    economy_rate: "0",
    highest_score: "",
    best_bowling: "",
    additional_stats: "",
    transaction_id: "",
    is_overseas: false,
  });

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get<Tournament>(`/public/registration/player/${token}/`)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Invalid or expired player registration link."))
      .finally(() => setLoading(false));
  }, [token]);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setPhotoFile(f);
    setPhotoPreview(f ? URL.createObjectURL(f) : null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError("");
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== "" && v !== null && v !== undefined) {
          fd.append(k, String(v));
        }
      });
      if (photoFile) fd.append("photo", photoFile);
      const res = await api.post(`/public/register/player/${token}/`, fd);
      setReceipt(res.data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Player registration failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-3xl mx-auto px-4 py-10">
        {loading ? (
          <div className="text-center py-12 text-cyan-300">Loading player registration form...</div>
        ) : !tournament ? (
          <div className="glass-card rounded-2xl p-8 text-center text-red-300">{error}</div>
        ) : receipt ? (
          <div className="glass-card rounded-2xl p-8 text-center border-emerald-400/40">
            <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
            <h1 className="font-display text-3xl font-bold text-white mt-3">
              Player Registration Submitted!
            </h1>
            <p className="text-sm text-blue-200/80 mt-2">{receipt.detail}</p>
            <div className="mt-6 bg-[#040d24] border border-cyan-400/30 rounded-xl p-5 text-sm space-y-1.5 text-left max-w-md mx-auto">
              <div className="flex justify-between">
                <span className="text-slate-400">Player:</span>
                <strong className="text-white">{receipt.player.full_name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Player Code:</span>
                <strong className="text-cyan-300 font-mono">{receipt.player.player_code}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Registration ID:</span>
                <strong className="text-cyan-300 font-mono">
                  {receipt.payment.registration_id}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fee Amount:</span>
                <strong className="text-amber-300">
                  {formatCurrency(receipt.payment.amount, tournament.currency_symbol)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Payment Status:</span>
                <strong className="text-emerald-300">{receipt.payment.status}</strong>
              </div>
            </div>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                to="/registration-status"
                className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm"
              >
                Track Registration Status
              </Link>
              <Link
                to={`/tournaments/${tournament.id}`}
                className="px-5 py-2.5 rounded-xl bg-slate-800 text-white text-sm"
              >
                Tournament Hub
              </Link>
            </div>
          </div>
        ) : (
          <div className="glass-card rounded-2xl p-6 sm:p-8 border-cyan-400/30">
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-cyan-400/20 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
                  <Trophy className="w-6 h-6 text-cyan-300" />
                </div>
                <div>
                  <div className="text-xs uppercase tracking-widest text-cyan-300 font-bold">
                    Player Auction Registration
                  </div>
                  <h1 className="font-display text-2xl font-bold text-white">{tournament.name}</h1>
                  <p className="text-xs text-slate-400">{tournament.season}</p>
                </div>
              </div>
              <div className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-right">
                <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                  Registration Fee
                </div>
                <div className="font-display text-xl font-bold text-white">
                  {formatCurrency(tournament.registration_fee, tournament.currency_symbol)}
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {/* Portrait Upload */}
              <div className="flex items-center gap-4">
                <div className="w-24 h-28 rounded-xl bg-[#040c22] border-2 border-dashed border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0">
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt="Player"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <User className="w-9 h-9 text-cyan-400/60" />
                  )}
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-xs font-bold text-cyan-200 cursor-pointer">
                    <Upload className="w-4 h-4" /> Upload Player Portrait
                    <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                  </label>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Front-facing portrait or transparent cut-out photo for the live LED stage
                  </p>
                </div>
              </div>

              {/* Personal Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-blue-200 mb-1">Full Name *</label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Age *</label>
                  <input
                    type="number"
                    required
                    min={10}
                    max={65}
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Phone *</label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">City *</label>
                  <input
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
              </div>

              {/* Cricketing Profile */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Playing Role *</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  >
                    <option value="BATTER">Batter</option>
                    <option value="BOWLER">Bowler</option>
                    <option value="ALL_ROUNDER">All-Rounder</option>
                    <option value="WICKETKEEPER">Wicketkeeper</option>
                    <option value="WICKETKEEPER_BATTER">Wicketkeeper-Batter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Batting Style</label>
                  <select
                    value={form.batting_style}
                    onChange={(e) => setForm({ ...form, batting_style: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  >
                    <option value="RIGHT_HAND">Right-Hand Bat</option>
                    <option value="LEFT_HAND">Left-Hand Bat</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Bowling Style</label>
                  <select
                    value={form.bowling_style}
                    onChange={(e) => setForm({ ...form, bowling_style: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  >
                    <option value="NONE">Does Not Bowl</option>
                    <option value="RIGHT_ARM_FAST">Right-Arm Fast</option>
                    <option value="RIGHT_ARM_MEDIUM">Right-Arm Medium</option>
                    <option value="RIGHT_ARM_OFFBREAK">Right-Arm Offbreak</option>
                    <option value="RIGHT_ARM_LEGBREAK">Right-Arm Legbreak</option>
                    <option value="LEFT_ARM_FAST">Left-Arm Fast</option>
                    <option value="LEFT_ARM_ORTHODOX">Left-Arm Orthodox</option>
                    <option value="LEFT_ARM_CHINAMAN">Left-Arm Wrist Spin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Preferred Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  >
                    <option value="">Default Category</option>
                    {tournament.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Base {formatCurrency(c.base_price, tournament.currency_symbol)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Career Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Matches</label>
                  <input
                    type="number"
                    min={0}
                    value={form.matches}
                    onChange={(e) => setForm({ ...form, matches: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Runs</label>
                  <input
                    type="number"
                    min={0}
                    value={form.runs}
                    onChange={(e) => setForm({ ...form, runs: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Wickets</label>
                  <input
                    type="number"
                    min={0}
                    value={form.wickets}
                    onChange={(e) => setForm({ ...form, wickets: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Strike Rate</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.strike_rate}
                    onChange={(e) => setForm({ ...form, strike_rate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Economy</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.economy_rate}
                    onChange={(e) => setForm({ ...form, economy_rate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
              </div>

              {/* Payment QR Code, Phone Number & Transaction ID */}
              {tournament.registration_fee > 0 && (
                <div className="p-4 sm:p-5 rounded-xl bg-[#051232] border border-amber-400/40 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <CreditCard className="w-4 h-4" /> Pay Registration Fee & Enter Transaction ID
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    {tournament.payment_qr_code && (
                      <div className="w-40 h-40 rounded-xl bg-white p-2 border-2 border-amber-400 shrink-0 shadow-lg">
                        <img
                          src={resolveMediaUrl(tournament.payment_qr_code) || ""}
                          alt="Scan QR to Pay"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="space-y-1.5 text-xs text-blue-100 flex-1">
                      <p>
                        Registration Fee:{" "}
                        <strong className="text-amber-300 text-base">
                          {formatCurrency(tournament.registration_fee, tournament.currency_symbol)}
                        </strong>
                      </p>
                      {tournament.payment_phone && (
                        <p>
                          GPay / PhonePe / Paytm Number:{" "}
                          <strong className="text-white font-mono text-sm">
                            {tournament.payment_phone}
                          </strong>
                        </p>
                      )}
                      {tournament.payment_upi_id && (
                        <p>
                          UPI ID:{" "}
                          <strong className="text-cyan-300 font-mono text-sm">
                            {tournament.payment_upi_id}
                          </strong>
                        </p>
                      )}
                      <p className="text-blue-200/80">
                        {tournament.payment_instructions ||
                          "Scan the QR code or pay on the number/UPI above, then enter your Transaction ID / UTR Number below so the organizer can verify and approve you."}
                      </p>
                    </div>
                  </div>
                  <input
                    value={form.transaction_id}
                    onChange={(e) => setForm({ ...form, transaction_id: e.target.value })}
                    placeholder="Enter UPI Transaction ID / UTR Number (e.g. 432198765432)"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#040c22] border border-cyan-400/35 text-sm text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold uppercase tracking-wider shadow-neon-cyan transition disabled:opacity-50"
              >
                {submitting ? "Submitting Registration..." : "Submit Player Registration"}
              </button>
            </form>
          </div>
        )}
      </div>
    </MainLayout>
  );
};
