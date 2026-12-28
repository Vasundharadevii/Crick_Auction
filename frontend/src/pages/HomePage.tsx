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
  Settings,
} from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";

export const HomePage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [personalDemo, setPersonalDemo] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    const reqs: Promise<any>[] = [
      api
        .get<Tournament[]>("/tournaments/")
        .then((res) => setTournaments(res.data))
        .catch(() => setTournaments([])),
    ];
    if (user) {
      reqs.push(
        api
          .get<Tournament>("/auction/my-demo/")
          .then((res) => setPersonalDemo(res.data))
          .catch(() => setPersonalDemo(null))
      );
    } else {
      setPersonalDemo(null);
    }
    Promise.all(reqs).finally(() => setLoading(false));
  }, [authLoading, user?.id, user?.role]);

  return (
    <MainLayout>
      {/* Clean Blue + Gold Accent Banner (60% Light Neutral, 30% Royal Blue, 10% Gold) */}
      <section className="bg-gradient-to-br from-white via-[#f1f6fd] to-[#e7effb] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-16">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full surface-gold text-amber-800 text-xs font-bold uppercase tracking-wider">
              Championship Cricket Auction Suite
            </span>
            <h1 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold text-slate-900 leading-tight">
              Professional, Effortless Live Cricket Auctions
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed">
              Manage team and player registrations, configure Star, Gold &amp; Silver categories,
              conduct live stadium-grade auctions with real-time synchronization, and export final
              squad reports.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/dashboard"
                className="px-6 py-3 rounded-xl btn-primary text-sm inline-flex items-center gap-2"
              >
                Organizer Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/registration-status"
                className="px-6 py-3 rounded-xl btn-secondary text-sm"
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
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {!user
                ? "Demo Tournament"
                : user.role === "ADMIN"
                ? "All Platform Tournaments"
                : "Your Tournaments"}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {!user
                ? "Explore the interactive demo auction below, or sign in as an organizer to manage your own tournaments."
                : user.role === "ADMIN"
                ? "Platform administrator overview across all registered organizations and tournaments."
                : "Showing tournaments created by your organization."}
            </p>
          </div>
          {user?.role !== "ADMIN" && (
            <Link
              to="/dashboard/tournaments/new"
              className="px-4 py-2 rounded-lg surface-blue hover:bg-blue-100 text-blue-800 text-sm font-semibold transition"
            >
              + Create Tournament
            </Link>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((n) => (
              <div key={n} className="surface-card rounded-2xl h-56 animate-pulse" />
            ))}
          </div>
        ) : tournaments.length === 0 ? (
          <div className="surface-card rounded-2xl p-12 text-center">
            <Trophy className="w-11 h-11 text-amber-600 mx-auto mb-3" />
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
                  className="rounded-2xl p-5 bg-[#e6f0fe] border-2 border-[#92b7ea] hover:border-[#163d8a] shadow-md shadow-[#0f2147]/10 flex flex-col justify-between transition"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 rounded-xl surface-muted flex items-center justify-center overflow-hidden shrink-0">
                        {logo ? (
                          <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                        ) : (
                          <Trophy className="w-6 h-6 text-blue-700" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              isLive
                                ? "bg-blue-50 text-blue-800 border-blue-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {isLive && <Radio className="w-3 h-3 animate-pulse text-blue-600" />}
                            {t.status.replace("_", " ")}
                          </span>
                          {t.is_demo && (
                            <span className="px-2.5 py-0.5 rounded-full surface-gold text-amber-900 text-[11px] font-bold uppercase tracking-wider">
                              Demo Tournament
                            </span>
                          )}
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

                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                      {t.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-blue-700" /> {t.location}
                        </span>
                      )}
                      {t.auction_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-amber-600" /> Auction:{" "}
                          {t.auction_date}
                        </span>
                      )}
                      {(t.creator_name || t.organizer_name) && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#163d8a]">
                          Creator: <strong className="text-[#0f2147]">{t.creator_name || t.organizer_name}</strong>
                          {(t.creator_phone || t.organizer_phone) && (
                            <span className="font-mono">({t.creator_phone || t.organizer_phone})</span>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2 text-center surface-muted rounded-xl p-3">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Teams</div>
                        <div className="font-display text-lg font-bold text-slate-900">
                          {t.stats?.approved_teams ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Star Base</div>
                        <div className="font-display text-sm font-bold text-amber-700 mt-1">
                          {formatCurrency(t.settings?.star_base_price ?? 50000, t.currency_symbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Bid Step</div>
                        <div className="font-display text-sm font-bold text-blue-700 mt-1">
                          {formatCurrency(t.settings?.min_bid_increment, t.currency_symbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Purse</div>
                        <div className="font-display text-sm font-bold text-slate-900 mt-1">
                          {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2.5">
                    {user?.role === "ADMIN" && (
                      <Link
                        to={`/dashboard/tournaments/${t.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-secondary text-sm"
                      >
                        <Settings className="w-4 h-4 text-blue-800" /> Manage
                      </Link>
                    )}
                    <Link
                      to={`/auction/${t.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-sm"
                    >
                      <Gavel className="w-4 h-4" /> Live Auction
                    </Link>
                    <Link
                      to={`/tournaments/${t.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-secondary text-sm"
                    >
                      <Users className="w-4 h-4" /> Teams &amp; Results
                    </Link>
                    <Link
                      to={`/register/player/${t.player_registration_token}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-gold hover:bg-amber-100 text-amber-900 text-sm font-semibold transition"
                    >
                      <UserPlus className="w-4 h-4" /> Register Player
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Separate Personal Demo Tournament Section for Logged-in Organizers, Operators & Admins */}
        {user && personalDemo && !tournaments.some((t) => t.id === personalDemo.id) && (
          <div className="mt-10 pt-8 border-t border-[#d9cfbd] space-y-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full surface-gold text-amber-900 text-[11px] font-bold uppercase tracking-wider mb-1">
                Personal Isolated Demo Sandbox
              </span>
              <h2 className="font-display text-2xl font-bold text-[#0f2147]">Demo Tournament</h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Practice live auctions, bidding, purse edits, and retentions in your own isolated demo
                (never affects real tournaments or other operators).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {(() => {
                const t = personalDemo;
                const logo = resolveMediaUrl(t.logo);
                return (
                  <div className="rounded-2xl p-5 bg-[#e6f0fe] border-2 border-amber-400 shadow-md flex flex-col justify-between transition">
                    <div>
                      <div className="flex items-start gap-4">
                        <div className="w-16 h-16 rounded-xl bg-white border-2 border-amber-400 p-1 flex items-center justify-center overflow-hidden shrink-0">
                          {logo ? (
                            <img src={logo} alt={t.name} className="w-full h-full object-contain" />
                          ) : (
                            <Trophy className="w-7 h-7 text-blue-700" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full surface-gold text-amber-900 text-[11px] font-extrabold uppercase tracking-wider">
                              Your Demo Sandbox
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200 text-xs font-semibold">
                              {t.status.replace("_", " ")}
                            </span>
                          </div>
                          <h3 className="font-display text-xl font-bold text-[#0f2147] mt-1 truncate">
                            {t.name}
                          </h3>
                          <p className="text-sm text-slate-600">{t.season}</p>
                        </div>
                      </div>

                      {t.description && (
                        <p className="text-sm text-slate-600 mt-3 line-clamp-2">{t.description}</p>
                      )}

                      <div className="mt-4 grid grid-cols-4 gap-2 text-center bg-white border border-[#9ec0f0] rounded-xl p-3">
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Teams</div>
                          <div className="font-display text-lg font-bold text-slate-900">
                            {t.stats?.approved_teams ?? 0}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Star Base</div>
                          <div className="font-display text-sm font-bold text-amber-700 mt-1">
                            {formatCurrency(t.settings?.star_base_price ?? 50000, t.currency_symbol)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Bid Step</div>
                          <div className="font-display text-sm font-bold text-blue-700 mt-1">
                            {formatCurrency(t.settings?.min_bid_increment, t.currency_symbol)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">Purse</div>
                          <div className="font-display text-sm font-bold text-slate-900 mt-1">
                            {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#9ec0f0] flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/auction/${t.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-sm"
                      >
                        <Gavel className="w-4 h-4" /> Open Demo Auction
                      </Link>
                      <Link
                        to={`/dashboard/tournaments/${t.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-secondary text-sm"
                      >
                        Explore Demo
                      </Link>
                      <Link
                        to={`/tournaments/${t.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-sm transition"
                      >
                        <Users className="w-4 h-4" /> Teams &amp; Results
                      </Link>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </section>
    </MainLayout>
  );
};
