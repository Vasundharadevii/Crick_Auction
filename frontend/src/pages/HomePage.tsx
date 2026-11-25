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
      {/* Subtle Cricket Pavilion Header Banner (Warm Ivory, Sage & Muted Gold) */}
      <section className="bg-gradient-to-br from-[#e4ece7] via-[#f0eadc] to-[#e9dec8] border-b border-[#d8cebc]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-16">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f6eedc] border border-[#dbc495] text-[#785418] text-xs font-bold uppercase tracking-wider">
              Championship Cricket Auction Suite
            </span>
            <h1 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold text-[#1a2621] leading-tight">
              Simple, Reliable Live Cricket Auctions
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#43504a] leading-relaxed">
              Manage team and player registrations, set tournament-wide base prices and bid
              increments, run live keyboard-controlled auctions on a shared stadium screen, and
              export squad reports effortlessly.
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
            <h2 className="font-display text-2xl font-bold text-[#1c2421]">Tournaments</h2>
            <p className="text-sm text-[#5c564b] mt-0.5">
              Open the live auction screen, view squads, or register as a player.
            </p>
          </div>
          <Link
            to="/dashboard/tournaments/new"
            className="px-4 py-2 rounded-lg surface-gold hover:bg-[#efe3c6] text-[#6d4d17] text-sm font-semibold transition"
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
            <Trophy className="w-11 h-11 text-[#b3822c] mx-auto mb-3" />
            <h3 className="font-display text-xl font-bold text-[#1c2421]">No Tournaments Yet</h3>
            <p className="text-sm text-[#5c564b] mt-1">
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
                  className="surface-card rounded-2xl p-6 flex flex-col justify-between hover:border-[#b7c9be] transition"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 rounded-xl surface-muted flex items-center justify-center overflow-hidden shrink-0">
                        {logo ? (
                          <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                        ) : (
                          <Trophy className="w-6 h-6 text-[#1f4d3a]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              isLive
                                ? "bg-[#e3f1e8] text-[#184d37] border-[#b4d6c2]"
                                : "bg-[#eee8db] text-[#554e43] border-[#d9d0be]"
                            }`}
                          >
                            {isLive && <Radio className="w-3 h-3 animate-pulse" />}
                            {t.status.replace("_", " ")}
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-bold text-[#1c2421] mt-1 truncate">
                          {t.name}
                        </h3>
                        <p className="text-sm text-[#635c4f]">{t.season}</p>
                      </div>
                    </div>

                    {t.description && (
                      <p className="text-sm text-[#4a5751] mt-3 line-clamp-2">{t.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-4 text-xs text-[#5d564b]">
                      {t.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#1f4d3a]" /> {t.location}
                        </span>
                      )}
                      {t.auction_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#b3822c]" /> Auction:{" "}
                          {t.auction_date}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2 text-center surface-muted rounded-xl p-3">
                      <div>
                        <div className="text-[11px] font-medium text-[#645d51]">Teams</div>
                        <div className="font-display text-lg font-bold text-[#1c2421]">
                          {t.stats?.approved_teams ?? 0}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-[#645d51]">Base Price</div>
                        <div className="font-display text-sm font-bold text-[#1f4d3a] mt-1">
                          {formatCurrency(t.settings?.default_base_price, t.currency_symbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-[#645d51]">Bid Step</div>
                        <div className="font-display text-sm font-bold text-[#8c6520] mt-1">
                          {formatCurrency(t.settings?.min_bid_increment, t.currency_symbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-[#645d51]">Purse</div>
                        <div className="font-display text-sm font-bold text-[#1c2421] mt-1">
                          {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#e2dacb] flex flex-wrap items-center gap-2.5">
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
                      <Users className="w-4 h-4" /> Teams & Results
                    </Link>
                    <Link
                      to={`/register/player/${t.player_registration_token}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-gold hover:bg-[#efe3c6] text-[#6d4d17] text-sm font-semibold transition"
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
