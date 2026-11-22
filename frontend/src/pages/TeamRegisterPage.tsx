import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Shield, Upload, CheckCircle2, Trophy } from "lucide-react";
import { api, extractErrorMessage, formatCurrency } from "../services/api";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";

export const TeamRegisterPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<any>(null);

  const [form, setForm] = useState({
    name: "",
    short_name: "",
    owner_name: "",
    captain_name: "",
    representative_name: "",
    phone: "",
    email: "",
    city: "",
    primary_color: "#00e5ff",
    additional_details: "",
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get<Tournament>(`/public/registration/team/${token}/`)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Invalid or expired team registration link."))
      .finally(() => setLoading(false));
  }, [token]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setLogoFile(f);
    setLogoPreview(f ? URL.createObjectURL(f) : null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError("");
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (logoFile) fd.append("logo", logoFile);
      const res = await api.post(`/public/register/team/${token}/`, fd);
      setReceipt(res.data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Team registration failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-2xl mx-auto px-4 py-10">
        {loading ? (
          <div className="text-center py-12 text-cyan-300">Loading registration portal...</div>
        ) : !tournament ? (
          <div className="glass-card rounded-2xl p-8 text-center text-red-300">{error}</div>
        ) : receipt ? (
          <div className="glass-card rounded-2xl p-8 text-center border-emerald-400/40">
            <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
            <h1 className="font-display text-3xl font-bold text-white mt-3">
              Team Registration Submitted!
            </h1>
            <p className="text-sm text-blue-200/80 mt-2">{receipt.detail}</p>
            <div className="mt-6 bg-[#040d24] border border-cyan-400/30 rounded-xl p-4 text-sm space-y-1">
              <div>
                Team: <strong className="text-white">{receipt.team.name}</strong>
              </div>
              <div>
                Registration Code:{" "}
                <strong className="text-cyan-300 font-mono">
                  {receipt.team.registration_code}
                </strong>
              </div>
              <div>
                Status: <strong className="text-amber-300">{receipt.team.registration_status}</strong>
              </div>
            </div>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                to="/registration-status"
                className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm"
              >
                Track Status
              </Link>
              <Link
                to={`/tournaments/${tournament.id}`}
                className="px-5 py-2.5 rounded-xl bg-slate-800 text-white text-sm"
              >
                View Tournament
              </Link>
            </div>
          </div>
        ) : (
          <div className="glass-card rounded-2xl p-6 sm:p-8 border-cyan-400/30">
            <div className="flex items-center gap-3 pb-5 border-b border-cyan-400/20">
              <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
                <Trophy className="w-6 h-6 text-cyan-300" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-widest text-cyan-300 font-bold">
                  Team Self-Registration
                </div>
                <h1 className="font-display text-2xl font-bold text-white">{tournament.name}</h1>
                <p className="text-xs text-slate-400">
                  {tournament.season} • Team Purse:{" "}
                  {formatCurrency(tournament.settings?.team_purse, tournament.currency_symbol)}
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Logo Upload */}
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-[#040c22] border-2 border-dashed border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0">
                  {logoPreview ? (
                    <img src={logoPreview} alt="Logo" className="w-full h-full object-contain" />
                  ) : (
                    <Shield className="w-8 h-8 text-cyan-400/60" />
                  )}
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-xs font-bold text-cyan-200 cursor-pointer">
                    <Upload className="w-4 h-4" /> Upload Team Logo
                    <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
                  </label>
                  <p className="text-[11px] text-slate-400 mt-1">
                    PNG with transparent background recommended for LED display
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-blue-200 mb-1">Team Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Pune Super Strikers"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Short Code</label>
                  <input
                    maxLength={8}
                    value={form.short_name}
                    onChange={(e) => setForm({ ...form, short_name: e.target.value.toUpperCase() })}
                    placeholder="PSS"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Owner Name *</label>
                  <input
                    required
                    value={form.owner_name}
                    onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Representative Name</label>
                  <input
                    value={form.representative_name}
                    onChange={(e) => setForm({ ...form, representative_name: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Captain Name (Optional)</label>
                  <input
                    value={form.captain_name}
                    onChange={(e) => setForm({ ...form, captain_name: e.target.value })}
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
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Contact Phone *</label>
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
              </div>

              <div>
                <label className="block text-xs text-blue-200 mb-1">Additional Details</label>
                <textarea
                  rows={3}
                  value={form.additional_details}
                  onChange={(e) => setForm({ ...form, additional_details: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold uppercase tracking-wider shadow-neon-cyan transition disabled:opacity-50"
              >
                {submitting ? "Submitting Registration..." : "Submit Team Registration"}
              </button>
            </form>
          </div>
        )}
      </div>
    </MainLayout>
  );
};
