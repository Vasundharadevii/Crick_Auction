import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Radio,
  Trophy,
  Users,
  UserPlus,
  Calendar,
  MapPin,
  ArrowRight,
  Gavel,
} from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../services/api";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";

export const HomePage: React.FC = () => {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<Tournament[]>("/tournaments/")
      .then((res) => setTournaments(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <MainLayout>
      {/* Clean Peaceful Header Banner */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-16">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold uppercase tracking-wider">
              Cricket Player Auction Platform
            </span>
            <h1 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold text-slate-900 leading-tight">
              Simple, Reliable Live Cricket Auctions
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed">
              Manage team and player registrations, verify payments, run live auctions on a single
              shared display, and export final squad reports effortlessly.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/dashboard"
                className="px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-2 shadow-sm transition"
              >
                Organizer Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/registration-status"
                className="px-6 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-sm transition"
              >
                Check Registration Status
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live & Upcoming Tournaments */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">Tournaments</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Open the live auction screen, view squads, or register as a player.
            </p>
          </div>
          <Link
            to="/dashboard/tournaments/new"
            className="px-4 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-sm font-semibold transition"
          >
            + Create Tournament
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((n) => (
              <div key={n} className="surface-card rounded-2xl h-56 animate-pulse" />
            ))}
          </div>
        ) : tournaments.length === 0 ? (
          <div className="surface-card rounded-2xl p-12 text-center">
            <Trophy className="w-11 h-11 text-teal-700 mx-auto mb-3" />
            <h3 className="font-display text-xl font-bold text-slate-900">No Tournaments Yet</h3>
            <p className="text-sm text-slate-500 mt-1">
              Sign in as an organizer to create your first cricket auction tournament.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {tournaments.map((t) => {
              const logo = resolveMediaUrl(t.logo);
              const isLive = t.status === "LIVE" || t.stats?.auction_status === "LIVE";
              return (
                <div
                  key={t.id}
                  className="surface-card rounded-2xl p-6 flex flex-col justify-between hover:border-teal-300 transition"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                        {logo ? (
                          <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                        ) : (
                          <Trophy className="w-6 h-6 text-teal-700" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              isLive
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {isLive && <Radio className="w-3 h-3 animate-pulse" />}
                            {t.status.replace("_", " ")}
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-bold text-slate-900 mt-1 truncate">
                          {t.name}
                        </h3>
                        <p className="text-sm text-slate-500">{t.season}</p>
                      </div>
                    </div>

                    {t.description && (
                      <p className="text-sm text-slate-600 mt-3 line-clamp-2">{t.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                      {t.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-teal-700" /> {t.location}
                        </span>
                      )}
                      {t.auction_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-teal-700" /> Auction:{" "}
                          {t.auction_date}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Teams</div>
                        <div className="font-display text-lg font-bold text-slate-900">
                          {t.stats?.approved_teams ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Players</div>
                        <div className="font-display text-lg font-bold text-teal-700">
                          {t.stats?.approved_players ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Sold</div>
                        <div className="font-display text-lg font-bold text-emerald-700">
                          {t.stats?.sold_players ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Purse</div>
                        <div className="font-display text-sm font-bold text-slate-800 mt-1">
                          {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/auction/${t.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
                    >
                      <Gavel className="w-4 h-4" /> Live Auction
                    </Link>
                    <Link
                      to={`/tournaments/${t.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
                    >
                      <Users className="w-4 h-4" /> Teams & Results
                    </Link>
                    <Link
                      to={`/register/player/${t.player_registration_token}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-sm font-semibold transition"
                    >
                      <UserPlus className="w-4 h-4" /> Register Player
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </MainLayout>
  );
};
