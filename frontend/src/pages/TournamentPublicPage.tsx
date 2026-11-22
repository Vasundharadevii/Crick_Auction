import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Monitor,
  Sliders,
  Trophy,
  Users,
  UserPlus,
  Shield,
  Award,
  ExternalLink,
} from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../services/api";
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
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-cyan-300">
          Loading tournament hub...
        </div>
      </MainLayout>
    );
  }

  if (!tournament) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-red-400">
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
        {/* Header Card */}
        <div className="glass-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-[#040d24] border-2 border-cyan-400/50 flex items-center justify-center overflow-hidden shrink-0">
              {logo ? (
                <img src={logo} alt={tournament.name} className="w-full h-full object-cover" />
              ) : (
                <Trophy className="w-10 h-10 text-cyan-300" />
              )}
            </div>
            <div>
              <span className="px-2.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-xs font-bold uppercase">
                {tournament.season}
              </span>
              <h1 className="font-display text-3xl font-bold text-white mt-1">
                {tournament.name}
              </h1>
              <p className="text-sm text-blue-200/80 mt-1 max-w-2xl">{tournament.description}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to={`/auction/${tournament.id}/display`}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-display text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-neon-cyan"
            >
              <Monitor className="w-4 h-4" /> Live LED Display
            </Link>
            <Link
              to={`/auction/${tournament.id}/operator`}
              className="px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-display text-xs font-bold uppercase inline-flex items-center gap-1.5"
            >
              <Sliders className="w-4 h-4" /> Operator Console
            </Link>
            <Link
              to={`/register/team/${tournament.team_registration_token}`}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-cyan-400/30 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4 text-cyan-300" /> Register Team
            </Link>
            <Link
              to={`/register/player/${tournament.player_registration_token}`}
              className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Register Player
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-cyan-400/20 pb-3">
          {(
            [
              ["TEAMS", `Teams & Squads (${teams.length})`, Users],
              ["PLAYERS", `Player Pool (${players.length})`, Shield],
              ["RESULTS", `Auction Results (${soldPlayers.length} Sold)`, Award],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition ${
                tab === key
                  ? "bg-cyan-500 text-slate-950 font-bold"
                  : "bg-white/5 text-blue-100 hover:bg-white/10"
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {/* TEAMS TAB */}
        {tab === "TEAMS" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {teams.map((t) => {
              const tLogo = resolveMediaUrl(t.logo);
              return (
                <Link
                  key={t.id}
                  to={`/teams/${t.id}`}
                  className="glass-card rounded-2xl p-5 hover:border-cyan-400/50 transition group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-full bg-[#040d24] border border-cyan-400/40 flex items-center justify-center overflow-hidden">
                        {tLogo ? (
                          <img src={tLogo} alt={t.name} className="w-full h-full object-contain" />
                        ) : (
                          <span className="font-display font-bold text-cyan-300">
                            {t.short_name}
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="font-display text-lg font-bold text-white group-hover:text-cyan-300 transition">
                          {t.name}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {t.city || "Franchise"} • Owner: {t.owner_name || "TBD"}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-500 group-hover:text-cyan-300" />
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-center bg-[#040d24]/80 rounded-xl p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">Remaining</div>
                      <div className="font-bold text-emerald-300">
                        {formatCurrency(t.remaining_purse, sym)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Spent</div>
                      <div className="font-bold text-amber-300">
                        {formatCurrency(t.amount_spent, sym)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Squad</div>
                      <div className="font-bold text-white">
                        {t.players_purchased} / {t.squad_size_target}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* PLAYERS TAB */}
        {tab === "PLAYERS" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {players.map((p) => {
              const pPhoto = resolveMediaUrl(p.photo);
              return (
                <div key={p.id} className="glass-card rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-16 rounded-xl bg-[#040d24] border border-cyan-400/30 overflow-hidden shrink-0">
                      {pPhoto ? (
                        <img
                          src={pPhoto}
                          alt={p.full_name}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-display font-bold text-cyan-300">
                          {p.full_name[0]}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-cyan-400">{p.player_code}</div>
                      <h4 className="font-display font-bold text-white truncate">{p.full_name}</h4>
                      <div className="text-xs text-blue-200/80">{p.role_display}</div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-cyan-400/15 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      Base: <b className="text-white">{formatCurrency(p.base_price, sym)}</b>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        p.auction_status === "SOLD"
                          ? "bg-amber-500/20 text-amber-300"
                          : p.auction_status === "UNSOLD"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-blue-500/20 text-cyan-300"
                      }`}
                    >
                      {p.auction_status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* RESULTS TAB */}
        {tab === "RESULTS" && (
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#051232] text-xs uppercase tracking-wider text-cyan-300">
                  <tr>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Base Price</th>
                    <th className="px-4 py-3">Sold To</th>
                    <th className="px-4 py-3 text-right">Sold Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-400/10">
                  {soldPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No players sold yet.
                      </td>
                    </tr>
                  ) : (
                    soldPlayers.map((p) => (
                      <tr key={p.id} className="hover:bg-white/5">
                        <td className="px-4 py-3 font-semibold text-white">
                          <span className="text-cyan-400 font-mono text-xs mr-2">
                            {p.player_code}
                          </span>
                          {p.full_name}
                        </td>
                        <td className="px-4 py-3 text-blue-100">{p.role_display}</td>
                        <td className="px-4 py-3 text-slate-300">{p.category_name}</td>
                        <td className="px-4 py-3 text-slate-300">
                          {formatCurrency(p.base_price, sym)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-cyan-200">
                          {p.sold_to_team_name}
                        </td>
                        <td className="px-4 py-3 text-right font-display font-bold text-amber-300">
                          {formatCurrency(p.sold_price, sym)}
                        </td>
                      </tr>
                    ))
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
