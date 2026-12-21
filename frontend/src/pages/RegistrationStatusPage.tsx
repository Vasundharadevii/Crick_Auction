import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Shield, User, RefreshCw, Trophy, CheckCircle2, XCircle } from "lucide-react";
import { api, extractErrorMessage } from "../services/api";
import { MainLayout } from "../layouts/MainLayout";
import { PLAYER_GRID_CLASS, PlayerCard } from "../components/shared/PlayerCard";

interface SavedLookup {
  q: string;
  token?: string;
  tournamentName?: string;
  playerName?: string;
}

export const RegistrationStatusPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const scopedToken = searchParams.get("token") || "";
  const scopedTournamentId = searchParams.get("tournament") || "";

  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState<{
    scoped_tournament?: { id: number; name: string; season: string } | null;
    players: any[];
    teams: any[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedLookup, setSavedLookup] = useState<SavedLookup | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("cricbid_last_registration");
      if (raw) setSavedLookup(JSON.parse(raw));
    } catch {
      // ignore invalid JSON
    }
  }, []);

  const runLookup = useCallback(
    async (qValue: string, tokenOverride?: string, tournamentOverride?: string) => {
      const cleanQ = qValue.trim();
      if (!cleanQ) return;
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ q: cleanQ });
        const tok = tokenOverride !== undefined ? tokenOverride : scopedToken;
        const tid = tournamentOverride !== undefined ? tournamentOverride : scopedTournamentId;
        if (tok) params.set("token", tok);
        if (tid) params.set("tournament", tid);
        const res = await api.get(`/public/registration-status/?${params.toString()}`);
        setResults(res.data);
      } catch (err: any) {
        setError(extractErrorMessage(err, "Lookup failed."));
      } finally {
        setLoading(false);
      }
    },
    [scopedToken, scopedTournamentId]
  );

  useEffect(() => {
    if (initialQ.trim()) {
      setQuery(initialQ);
      runLookup(initialQ, scopedToken, scopedTournamentId);
    }
  }, [initialQ, scopedToken, scopedTournamentId, runLookup]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    const nextParams = new URLSearchParams();
    nextParams.set("q", query.trim());
    if (scopedToken) nextParams.set("token", scopedToken);
    if (scopedTournamentId) nextParams.set("tournament", scopedTournamentId);
    setSearchParams(nextParams, { replace: true });
    await runLookup(query.trim());
  };

  const renderStatusBadge = (st: string) => {
    const upper = (st || "PENDING").toUpperCase();
    // Players & teams never see "pending" — approval progress is shown only to the organizer.
    if (upper === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-300 text-xs font-extrabold">
          <XCircle className="w-3.5 h-3.5" /> NOT ACCEPTED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-extrabold">
        <CheckCircle2 className="w-3.5 h-3.5" /> REGISTRATION SUCCESSFUL
      </span>
    );
  };

  return (
    <MainLayout>
      <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-8 space-y-6">
        <div className="surface-elevated rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                View My Registration
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Enter your Registration Code, Player Serial Code, Email, or 10-digit Phone number to view your registration details.
              </p>
              {results?.scoped_tournament && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold">
                  <Trophy className="w-3.5 h-3.5 text-amber-600" />
                  Showing registrations for: {results.scoped_tournament.name} ({results.scoped_tournament.season})
                </div>
              )}
            </div>

            {results && query.trim() && (
              <button
                type="button"
                disabled={loading}
                onClick={() => runLookup(query)}
                className="px-4 py-2 rounded-xl btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            )}
          </div>

          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                required
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by registration code, serial, email, or phone..."
                className="field-input pl-10 py-3"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition"
            >
              {loading ? "Checking..." : "Check Status"}
            </button>
          </form>

          {!results && savedLookup?.q && (
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-slate-700">
                Recent registration:{" "}
                <strong className="text-slate-900">{savedLookup.playerName || savedLookup.q}</strong>
                {savedLookup.tournamentName ? ` (${savedLookup.tournamentName})` : ""}
              </span>
              <button
                type="button"
                onClick={() => {
                  setQuery(savedLookup.q);
                  const next = new URLSearchParams({ q: savedLookup.q });
                  if (savedLookup.token) next.set("token", savedLookup.token);
                  setSearchParams(next, { replace: true });
                  runLookup(savedLookup.q, savedLookup.token || "");
                }}
                className="px-3.5 py-1.5 rounded-lg btn-primary text-xs"
              >
                Check My Latest Status
              </button>
            </div>
          )}

          {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

          {results && (
            <div className="pt-2 space-y-6">
              {results.players.length === 0 && results.teams.length === 0 && (
                <div className="text-center py-10 text-sm text-slate-500">
                  No matching team or player registrations found.
                </div>
              )}

              {results.players.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                    <User className="w-4 h-4" /> Player Registrations ({results.players.length})
                  </h2>
                  <div className={PLAYER_GRID_CLASS}>
                    {results.players.map((p) => (
                      <PlayerCard
                        key={p.id}
                        player={{
                          id: p.id,
                          player_code: p.player_code,
                          full_name: p.full_name,
                          photo: p.photo,
                          role_display: p.role,
                          batting_style_display: p.batting_style,
                          category_tier: p.category_tier,
                          base_price: p.base_price,
                          sold_price: p.sold_price,
                          sold_to_team_name: p.sold_to_team,
                          auction_status: p.auction_status,
                          registration_status: p.registration_status,
                          age: p.age,
                          city: p.city,
                        }}
                        currencySymbol={p.currency_symbol || "₹"}
                        theme="light"
                        showMeta
                        extraBody={
                          <div className="pt-2 space-y-2 border-t border-slate-200/80 mt-2">
                            <div className="text-xs font-bold text-slate-800 truncate">
                              {p.tournament_name}
                              {p.tournament_season ? ` (${p.tournament_season})` : ""}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              Reg Code: <strong className="text-slate-800">{p.registration_code}</strong>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {renderStatusBadge(p.registration_status)}
                              {(p.payment_status === "PAID" || p.payment_status === "MANUALLY_VERIFIED") && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-blue-50 text-blue-800 border-blue-200">
                                  Payment Received
                                </span>
                              )}
                            </div>
                            {(p.jersey_number || p.tshirt_size) && (
                              <div className="text-[11px] text-slate-600">
                                Jersey: <strong className="text-slate-800">{p.jersey_number ? `#${p.jersey_number}` : "—"}</strong>
                                {" • "}T-Shirt:{" "}
                                <strong className="text-slate-800">
                                  {p.tshirt_size === "XXXL" ? "3XL" : p.tshirt_size || "—"}
                                </strong>
                              </div>
                            )}
                          </div>
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {results.teams.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" /> Team Registrations ({results.teams.length})
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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
                        {renderStatusBadge(t.registration_status)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
};
