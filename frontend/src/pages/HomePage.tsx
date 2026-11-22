import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Radio,
  Monitor,
  Sliders,
  Trophy,
  Users,
  UserPlus,
  Calendar,
  MapPin,
  ArrowRight,
  Sparkles,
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
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-cyan-400/20 bg-gradient-to-b from-[#061437] via-[#040d24] to-[#030a1c]">
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[900px] h-[360px] bg-cyan-500/15 blur-3xl rounded-full" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-20 relative z-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-bold uppercase tracking-[0.22em]">
              <Sparkles className="w-3.5 h-3.5" /> Pro Cricket Auction & LED Broadcast Platform
            </div>
            <h1 className="mt-5 font-display text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.05]">
              Run Live Cricket Auctions Like a{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-400 to-cyan-200">
                Stadium Broadcast
              </span>
            </h1>
            <p className="mt-4 text-base sm:text-lg text-blue-100/80 leading-relaxed">
              Manage unlimited tournaments, team & player self-registrations, registration fee
              tracking, dynamic backend-validated max bid calculations, one-laptop operator control,
              and a separate zero-clutter 16:9 LED screen display synced in real time.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/dashboard"
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold text-sm uppercase tracking-wider shadow-neon-cyan inline-flex items-center gap-2 transition"
              >
                Organizer Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/registration-status"
                className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-cyan-400/30 text-white font-display font-bold text-sm uppercase tracking-wider transition"
              >
                Check Registration Status
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Active & Upcoming Tournaments */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Tournaments & Live Auctions
            </h2>
            <p className="text-sm text-blue-200/75 mt-1">
              Launch the LED Display Screen, open the Operator Console, or explore squads & results.
            </p>
          </div>
          <Link
            to="/dashboard/tournaments/new"
            className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 text-sm font-semibold transition"
          >
            + Host New Tournament
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((n) => (
              <div key={n} className="glass-card rounded-2xl h-64 animate-pulse" />
            ))}
          </div>
        ) : tournaments.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center">
            <Trophy className="w-12 h-12 text-cyan-400 mx-auto mb-3" />
            <h3 className="font-display text-xl font-bold">No Tournaments Yet</h3>
            <p className="text-sm text-blue-200/75 mt-1">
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
                  className="glass-card rounded-2xl p-6 flex flex-col justify-between hover:border-cyan-400/45 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-2xl bg-[#040d24] border border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0">
                          {logo ? (
                            <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                          ) : (
                            <Trophy className="w-7 h-7 text-cyan-300" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                isLive
                                  ? "bg-red-500/20 text-red-300 border border-red-500/50"
                                  : "bg-blue-500/20 text-cyan-300 border border-cyan-400/30"
                              }`}
                            >
                              {isLive && <Radio className="w-3 h-3 animate-pulse" />}
                              {t.status.replace("_", " ")}
                            </span>
                            {t.is_demo && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-bold uppercase">
                                DEMO DATA
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-xl font-bold text-white mt-1">
                            {t.name}
                          </h3>
                          <p className="text-xs text-cyan-300/90">{t.season}</p>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-blue-100/75 mt-3 line-clamp-2">{t.description}</p>

                    <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-300">
                      {t.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-cyan-400" /> {t.location}
                        </span>
                      )}
                      {t.auction_date && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-cyan-400" /> Auction:{" "}
                          {t.auction_date}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2 text-center bg-[#040d24]/80 border border-blue-400/15 rounded-xl p-2.5">
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Teams</div>
                        <div className="font-display text-lg font-bold text-white">
                          {t.stats?.approved_teams ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Players</div>
                        <div className="font-display text-lg font-bold text-cyan-300">
                          {t.stats?.approved_players ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Sold</div>
                        <div className="font-display text-lg font-bold text-amber-300">
                          {t.stats?.sold_players ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Purse</div>
                        <div className="font-display text-sm font-bold text-emerald-300 mt-0.5">
                          {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="mt-5 pt-4 border-t border-cyan-400/15 flex flex-wrap items-center gap-2">
                    <Link
                      to={`/auction/${t.id}/display`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display text-xs font-black uppercase tracking-wider transition"
                    >
                      <Monitor className="w-3.5 h-3.5" /> Live LED Display
                    </Link>
                    <Link
                      to={`/auction/${t.id}/operator`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-display text-xs font-bold uppercase tracking-wider transition"
                    >
                      <Sliders className="w-3.5 h-3.5" /> Operator Console
                    </Link>
                    <Link
                      to={`/tournaments/${t.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-cyan-400/25 text-white text-xs font-semibold transition"
                    >
                      <Users className="w-3.5 h-3.5" /> Hub & Squads
                    </Link>
                    <Link
                      to={`/register/player/${t.player_registration_token}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-semibold transition"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Player Reg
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
