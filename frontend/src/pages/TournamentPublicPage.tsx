import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Gavel, Trophy, Users, UserPlus, Shield, Award, ExternalLink } from "lucide-react";
import { api, formatCurrency, formatPlayerSerial, resolveMediaUrl } from "../services/api";
import { Player, Team, Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";

export const TournamentPublicPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [tab, setTab] = useState<"TEAMS" | "PLAYERS" | "RESULTS">("TEAMS");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tournamentId) return;
    Promise.all([
      api.get<Tournament>(`/tournaments/${tournamentId}/`),
      api.get<Team[]>(`/teams/?tournament=${tournamentId}&status=APPROVED`),
      api.get<Player[]>(`/players/?tournament=${tournamentId}&status=APPROVED`),
    ])
      .then(([tRes, tmRes, pRes]) => {
        setTournament(tRes.data);
        setTeams(tmRes.data);
        setPlayers(pRes.data);
      })
      .finally(() => setLoading(false));
  }, [tournamentId]);

  if (loading) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-600">
          Loading tournament details...
        </div>
      </MainLayout>
    );
  }

  if (!tournament) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-red-600">
          Tournament not found.
        </div>
      </MainLayout>
    );
  }

  const sym = tournament.currency_symbol;
  const soldPlayers = players.filter((p) => p.auction_status === "SOLD");
  const logo = resolveMediaUrl(tournament.logo);

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="surface-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
              {logo ? (
                <img src={logo} alt={tournament.name} className="w-full h-full object-cover" />
              ) : (
                <Trophy className="w-8 h-8 text-blue-700" />
              )}
            </div>
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold">
                {tournament.season}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                {tournament.name}
              </h1>
              {tournament.description && (
                <p className="text-sm text-slate-600 mt-1 max-w-2xl">{tournament.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to={`/auction/${tournament.id}`}
              className="px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm inline-flex items-center gap-1.5"
            >
              <Gavel className="w-4 h-4" /> Open Live Auction
            </Link>
            <Link
              to={`/register/team/${tournament.team_registration_token}`}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4 text-blue-700" /> Register Team
            </Link>
            <Link
              to={`/register/player/${tournament.player_registration_token}`}
              className="px-4 py-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Register Player
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {(
            [
              ["TEAMS", `Teams (${teams.length})`, Users],
              ["PLAYERS", `Players (${players.length})`, Shield],
              ["RESULTS", `Auction Results (${soldPlayers.length} Sold)`, Award],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition ${
                tab === key
                  ? "bg-blue-700 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {tab === "TEAMS" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {teams.length === 0 ? (
              <div className="col-span-full surface-card rounded-2xl p-10 text-center text-slate-500">
                No approved teams yet.
              </div>
            ) : (
              teams.map((t) => {
                const tLogo = resolveMediaUrl(t.logo);
                return (
                  <Link
                    key={t.id}
                    to={`/teams/${t.id}`}
                    className="surface-card rounded-2xl p-5 hover:border-blue-300 transition group"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                          {tLogo ? (
                            <img src={tLogo} alt={t.short_name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="font-display font-bold text-blue-800">
                              {t.short_name}
                            </span>
                          )}
                        </div>
                        <div>
                          <h3 className="font-display text-lg font-bold text-slate-900 group-hover:text-blue-700 transition">
                            {t.name}{" "}
                            <span className="text-xs font-semibold text-blue-700">
                              ({t.short_name})
                            </span>
                          </h3>
                          <p className="text-xs text-slate-500">
                            {t.city || "Team"} • Owner: {t.owner_name || "—"}
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-blue-700" />
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-500">Remaining</div>
                        <div className="font-bold text-emerald-700">
                          {formatCurrency(t.remaining_purse, sym)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Spent</div>
                        <div className="font-bold text-slate-800">
                          {formatCurrency(t.amount_spent, sym)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Squad</div>
                        <div className="font-bold text-slate-900">
                          {t.players_purchased} / {t.squad_size_target}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        )}

        {tab === "PLAYERS" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {players.length === 0 ? (
              <div className="col-span-full surface-card rounded-2xl p-10 text-center text-slate-500">
                No approved players yet.
              </div>
            ) : (
              players.map((p) => {
                const pPhoto = resolveMediaUrl(p.photo);
                const serial = formatPlayerSerial(p.player_code, p.id);
                return (
                  <div
                    key={p.id}
                    className="surface-card rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative w-full h-56 bg-slate-100 border-b border-slate-200 overflow-hidden flex items-center justify-center">
                        {pPhoto ? (
                          <img
                            src={pPhoto}
                            alt={p.full_name}
                            className="w-full h-full object-contain bg-slate-100"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center font-display text-4xl font-bold text-blue-800">
                            {p.full_name[0]}
                          </div>
                        )}
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md bg-white/95 border border-slate-200 font-mono text-xs font-bold text-blue-800 shadow-xs">
                          {serial}
                        </span>
                      </div>
                      <div className="p-4 pb-2 min-w-0">
                        <h4 className="font-display text-base font-bold text-slate-900 truncate">
                          {p.full_name}
                        </h4>
                        <div className="text-xs text-slate-500 mt-0.5">{p.role_display}</div>
                      </div>
                    </div>

                    <div className="mx-4 mb-4 mt-2 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="text-slate-600">
                        Base: <strong className="text-slate-900">{formatCurrency(p.base_price, sym)}</strong>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          p.auction_status === "SOLD"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : p.auction_status === "UNSOLD"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {p.auction_status}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "RESULTS" && (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3.5">Player</th>
                    <th className="px-4 py-3.5">Role</th>
                    <th className="px-4 py-3.5">Base Price</th>
                    <th className="px-4 py-3.5">Sold To</th>
                    <th className="px-4 py-3.5 text-right">Sold Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {soldPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                        No players sold yet.
                      </td>
                    </tr>
                  ) : (
                    soldPlayers.map((p) => {
                      const pPhoto = resolveMediaUrl(p.photo);
                      const serial = formatPlayerSerial(p.player_code, p.id);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            <div className="flex items-center gap-3">
                              <div className="w-16 h-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                                {pPhoto ? (
                                  <img
                                    src={pPhoto}
                                    alt={p.full_name}
                                    className="w-full h-full object-cover object-top"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center font-bold text-blue-800">
                                    {p.full_name[0]}
                                  </div>
                                )}
                              </div>
                              <div>
                                <span className="text-blue-700 font-mono text-xs mr-2">
                                  {serial}
                                </span>
                                {p.full_name}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{p.role_display}</td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCurrency(p.base_price, sym)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {p.sold_to_team_name}
                          </td>
                          <td className="px-4 py-3 text-right font-display font-bold text-emerald-700">
                            {formatCurrency(p.sold_price, sym)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
};
