import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Trophy, PlusCircle, Settings, Gavel, Clock, KeyRound } from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { OrganizerCredentialsCard } from "../components/dashboard/OrganizerCredentialsCard";

interface OverviewData {
  is_platform_admin: boolean;
  total_tournaments: number;
  recent_tournaments: Tournament[];
  demo_tournaments?: Tournament[];
}

export const DashboardPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCredentials, setShowCredentials] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login");
      return;
    }
    if (!authLoading && user?.role === "ADMIN") {
      // Keep platform administrator approvals strictly separate from organizer dashboard
      navigate("/admin-portal", { replace: true });
      return;
    }
    if (!user) return;
    api
      .get<OverviewData>("/dashboard/overview/")
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [user, authLoading, navigate]);

  return (
    <MainLayout>
      <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-6 space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-[#0f2147]">
              Organizer Dashboard
            </h1>
            <p className="text-sm text-[#354c73] mt-1">
              {user?.organization_name ? `${user.organization_name} • ` : ""}
              Create tournaments, manage approved registrations, and run live cricket auctions.
            </p>
          </div>
          {user?.role === "ORGANIZER" && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCredentials((v) => !v)}
                className="px-4 py-2.5 rounded-xl surface-gold hover:bg-amber-100 text-amber-900 font-semibold text-sm inline-flex items-center gap-2"
              >
                <KeyRound className="w-4 h-4" /> Change Email &amp; Password
              </button>
              <Link
                to="/dashboard/tournaments/new"
                className="px-5 py-2.5 rounded-xl btn-primary text-sm inline-flex items-center gap-2"
              >
                <PlusCircle className="w-4 h-4" /> Create Tournament
              </Link>
            </div>
          )}
        </div>

        {showCredentials && user?.role === "ORGANIZER" && (
          <OrganizerCredentialsCard onClose={() => setShowCredentials(false)} />
        )}

        {loading || !data ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="surface-card rounded-2xl h-28 animate-pulse" />
            ))}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-bold text-[#0f2147]">
                Your Tournaments ({data.recent_tournaments.length})
              </h2>
            </div>

            {data.recent_tournaments.length === 0 ? (
              <div className="surface-card rounded-2xl p-10 text-center text-[#354c73]">
                No tournaments created yet. Click <strong>Create Tournament</strong> to get started.
              </div>
            ) : (
              <div className="space-y-4">
                {data.recent_tournaments.map((t) => {
                  const logo = resolveMediaUrl(t.logo);
                  const banner = resolveMediaUrl(t.banner);
                  const isApproved = t.approval_status === "APPROVED";
                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl p-5 bg-[#e6f0fe] border-2 border-[#92b7ea] hover:border-[#163d8a] shadow-sm space-y-3 transition"
                    >
                      {banner && (
                        <div className="-mx-5 -mt-5 mb-1 rounded-t-[14px] overflow-hidden bg-white border-b border-[#92b7ea]">
                          <img
                            src={banner}
                            alt={`${t.name} banner`}
                            className="w-full h-auto max-h-56 object-contain mx-auto"
                            loading="lazy"
                          />
                        </div>
                      )}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center overflow-hidden shrink-0">
                            {logo ? (
                              <img src={logo} alt={t.name} className="w-full h-full object-contain" />
                            ) : (
                              <Trophy className="w-6 h-6 text-[#163d8a]" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-xl font-bold text-[#0f2147]">
                                {t.name}
                              </h3>
                              {isApproved ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                                  Approved • {t.status.replace("_", " ")}
                                </span>
                              ) : t.approval_status === "REJECTED" ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                                  Rejected
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full surface-gold text-amber-900 text-xs font-semibold">
                                  Pending Approval
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-[#354c73] mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>{t.season}</span>
                              <span className="text-[#c5baa5]">•</span>
                              <span>
                                Teams:{" "}
                                <strong className="text-[#0f2147]">
                                  {t.stats?.approved_teams ?? 0}
                                </strong>
                              </span>
                              <span className="text-[#c5baa5]">•</span>
                              <span>
                                Base Price:{" "}
                                <strong className="text-[#163d8a]">
                                  {formatCurrency(t.settings?.default_base_price, t.currency_symbol)}
                                </strong>
                              </span>
                              <span className="text-[#c5baa5]">•</span>
                              <span>
                                Bid Increment:{" "}
                                <strong className="text-[#8a5d07]">
                                  {formatCurrency(t.settings?.min_bid_increment, t.currency_symbol)}
                                </strong>
                              </span>
                              <span className="text-[#c5baa5]">•</span>
                              <span>
                                Purse:{" "}
                                <strong className="text-[#0f2147]">
                                  {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                                </strong>
                              </span>
                              {(t.creator_name || t.organizer_name) && (
                                <>
                                  <span className="text-[#c5baa5]">•</span>
                                  <span>
                                    Creator:{" "}
                                    <strong className="text-[#0f2147]">
                                      {t.creator_name || t.organizer_name}
                                    </strong>
                                    {(t.creator_phone || t.organizer_phone) && (
                                      <span className="font-mono text-[#163d8a]">
                                        {" "}
                                        ({t.creator_phone || t.organizer_phone})
                                      </span>
                                    )}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/dashboard/tournaments/${t.id}`}
                            className="px-4 py-2 rounded-lg btn-secondary text-sm inline-flex items-center gap-1.5"
                          >
                            <Settings className="w-4 h-4 text-[#163d8a]" /> Manage
                          </Link>
                          {isApproved && (
                            <Link
                              to={`/auction/${t.id}`}
                              className="px-4 py-2 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5"
                            >
                              <Gavel className="w-4 h-4" /> Open Live Auction
                            </Link>
                          )}
                        </div>
                      </div>

                      {!isApproved && (
                        <div className="p-3.5 rounded-xl surface-gold flex items-center gap-2.5 text-sm font-medium text-[#5c430c]">
                          <Clock className="w-4 h-4 text-amber-800 shrink-0" />
                          <span>
                            {t.approval_status === "REJECTED"
                              ? "This tournament request was rejected by the platform administrator."
                              : "Your tournament is awaiting administrator approval. Player registration and auction features will become available after approval."}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Separate Demo Tournament Showcase (Never Mixed with Organizer's Real Tournament Data) */}
            {data.demo_tournaments && data.demo_tournaments.length > 0 && (
              <div className="mt-8 pt-6 border-t border-[#d9cfbd] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full surface-gold text-amber-900 text-[11px] font-bold uppercase tracking-wider mb-1">
                      Sandbox / Demo Environment
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#0f2147]">
                      Demo Tournament
                    </h2>
                    <p className="text-xs text-[#4a5d80]">
                      Explore live auction controls, bidding shortcuts, and squad exports using sample demo data. Demo data is strictly isolated from your organization&apos;s tournaments.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {data.demo_tournaments.map((t) => {
                    const logo = resolveMediaUrl(t.logo);
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl p-5 bg-[#fffdf8] border-2 border-amber-300/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-14 h-14 rounded-xl bg-white border-2 border-amber-300 p-1 flex items-center justify-center overflow-hidden shrink-0">
                            {logo ? (
                              <img src={logo} alt={t.name} className="w-full h-full object-contain" />
                            ) : (
                              <Trophy className="w-6 h-6 text-amber-700" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-lg font-bold text-[#0f2147] truncate">
                                {t.name}
                              </h3>
                              <span className="px-2 py-0.5 rounded-full surface-gold text-amber-900 text-[10px] font-extrabold uppercase">
                                DEMO
                              </span>
                            </div>
                            <div className="text-xs text-[#4a5d80] mt-0.5">
                              {t.season} • Teams: {t.stats?.approved_teams ?? 0} • Purse:{" "}
                              {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link
                            to={`/dashboard/tournaments/${t.id}`}
                            className="px-3.5 py-2 rounded-lg btn-secondary text-xs inline-flex items-center gap-1.5"
                          >
                            <Settings className="w-3.5 h-3.5 text-[#163d8a]" /> Explore Demo
                          </Link>
                          <Link
                            to={`/tournaments/${t.id}`}
                            className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5"
                          >
                            Teams &amp; Results
                          </Link>
                          <Link
                            to={`/auction/${t.id}`}
                            className="px-3.5 py-2 rounded-lg btn-primary text-xs inline-flex items-center gap-1.5"
                          >
                            <Gavel className="w-3.5 h-3.5" /> Open Demo Auction
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
};
