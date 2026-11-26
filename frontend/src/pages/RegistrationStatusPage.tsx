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
      const res = await api.get(
        `/public/registration-status/?q=${encodeURIComponent(query.trim())}`
      );
      setResults(res.data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Lookup failed."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="surface-elevated rounded-2xl p-6 sm:p-8">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Check Registration & Payment Status
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Enter your Registration Code, Player Serial Code, Email, or Phone number.
          </p>

          <form onSubmit={handleSearch} className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                required
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by code, email, or phone..."
                className="field-input pl-10 py-3"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition"
            >
              {loading ? "Checking..." : "Search"}
            </button>
          </form>

          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

          {results && (
            <div className="mt-6 space-y-5">
              {results.players.length === 0 && results.teams.length === 0 && (
                <div className="text-center py-8 text-sm text-slate-500">
                  No matching team or player registrations found.
                </div>
              )}

              {results.players.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                    <User className="w-4 h-4" /> Player Registrations
                  </h2>
                  {results.players.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-slate-900">
                          {p.full_name}{" "}
                          <span className="text-xs font-mono text-blue-700">({p.player_code})</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.tournament_name} • {p.role} • Reg: {p.registration_code}
                        </div>
                        {p.sold_to_team && (
                          <div className="text-xs text-emerald-700 font-semibold mt-1">
                            SOLD to {p.sold_to_team} for {formatCurrency(p.sold_price)}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                          Reg: {p.registration_status}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Pay: {p.payment_status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {results.teams.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" /> Team Registrations
                  </h2>
                  {results.teams.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-slate-900">
                          {t.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {t.tournament_name} • Owner: {t.owner_name} • Code: {t.registration_code}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold">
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
