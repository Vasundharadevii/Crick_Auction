import React, { useState } from "react";
import { Search, Shield, User } from "lucide-react";
import { api, extractErrorMessage, formatCurrency } from "../services/api";
import { MainLayout } from "../layouts/MainLayout";

export const RegistrationStatusPage: React.FC = () => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ players: any[]; teams: any[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await api.get(`/public/registration-status/?q=${encodeURIComponent(query.trim())}`);
      setResults(res.data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Lookup failed."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="glass-card rounded-2xl p-6 sm:p-8 border-cyan-400/30">
          <h1 className="font-display text-3xl font-bold text-white">
            Check Registration & Payment Status
          </h1>
          <p className="text-sm text-blue-200/75 mt-1">
            Enter your Registration Code (e.g. PL-... / TM-... / REG-...), Player Code (e.g.
            CPL-001), Email, or Phone number.
          </p>

          <form onSubmit={handleSearch} className="mt-5 flex gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                required
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by code, email, or phone..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#040c22] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold uppercase text-sm transition"
            >
              {loading ? "Checking..." : "Search"}
            </button>
          </form>

          {error && <p className="mt-4 text-xs text-red-300">{error}</p>}

          {results && (
            <div className="mt-6 space-y-5">
              {results.players.length === 0 && results.teams.length === 0 && (
                <div className="text-center py-8 text-sm text-slate-400">
                  No matching team or player registrations found.
                </div>
              )}

              {results.players.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
                    <User className="w-4 h-4" /> Player Registrations
                  </h2>
                  {results.players.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl bg-[#040d24] border border-cyan-400/20 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-white">
                          {p.full_name}{" "}
                          <span className="text-xs font-mono text-cyan-400">({p.player_code})</span>
                        </div>
                        <div className="text-xs text-slate-400">
                          {p.tournament_name} • {p.role} • Reg: {p.registration_code}
                        </div>
                        {p.sold_to_team && (
                          <div className="text-xs text-amber-300 font-semibold mt-1">
                            SOLD to {p.sold_to_team} for {formatCurrency(p.sold_price)}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="px-2.5 py-1 rounded bg-blue-500/20 text-cyan-200">
                          Reg: {p.registration_status}
                        </span>
                        <span className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-200">
                          Pay: {p.payment_status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {results.teams.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" /> Team Registrations
                  </h2>
                  {results.teams.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-[#040d24] border border-cyan-400/20 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-white">{t.name}</div>
                        <div className="text-xs text-slate-400">
                          {t.tournament_name} • Owner: {t.owner_name} • Code: {t.registration_code}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded bg-cyan-500/20 text-cyan-200 text-xs font-bold">
                        {t.registration_status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
};
