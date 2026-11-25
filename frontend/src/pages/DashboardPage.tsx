import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Trophy,
  PlusCircle,
  Settings,
  Gavel,
  ShieldAlert,
  Check,
  X,
} from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";

interface OverviewData {
  is_platform_admin: boolean;
  total_tournaments: number;
  total_teams: number;
  approved_teams: number;
  pending_teams: number;
  pending_approval_tournaments: Tournament[];
  recent_tournaments: Tournament[];
}

export const DashboardPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = () => {
    api
      .get<OverviewData>("/dashboard/overview/")
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login");
      return;
    }
    if (!user) return;
    loadDashboard();
  }, [user, authLoading, navigate]);

  const handleTournamentApproval = async (
    id: number,
    decision: "approve-tournament" | "reject-tournament"
  ) => {
    await api.post(`/tournaments/${id}/${decision}/`);
    loadDashboard();
  };

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-[#1c2421]">
              {data?.is_platform_admin ? "Admin Dashboard" : "Organizer Dashboard"}
            </h1>
            <p className="text-sm text-[#5e574b] mt-1">
              Manage your tournaments, configure pricing rules, and conduct live auctions.
            </p>
          </div>
          {(user?.role === "ADMIN" || user?.role === "ORGANIZER") && (
            <Link
              to="/dashboard/tournaments/new"
              className="px-5 py-2.5 rounded-xl btn-primary text-sm inline-flex items-center gap-2"
            >
              <PlusCircle className="w-4 h-4" /> Create Tournament
            </Link>
          )}
        </div>

        {loading || !data ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="surface-card rounded-2xl h-28 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Platform Admin Approval Queue (Admin Only) */}
            {data.is_platform_admin && data.pending_approval_tournaments.length > 0 && (
              <div className="surface-gold rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#6b4c14]">
                  <ShieldAlert className="w-5 h-5 text-[#9a6f1f]" />
                  <h2 className="font-display text-lg font-bold">
                    Pending Tournament Approvals ({data.pending_approval_tournaments.length})
                  </h2>
                </div>
                <div className="space-y-2.5">
                  {data.pending_approval_tournaments.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-[#fdfcf9] border border-[#e1d0ab] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-[#1c2421]">
                          {t.name}
                        </div>
                        <div className="text-xs text-[#615a4d]">
                          {t.season} • Organizer: {t.organizer_name || "Organizer"} (
                          {t.organizer_email || t.organizer_phone || "—"})
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleTournamentApproval(t.id, "approve-tournament")}
                          className="px-4 py-2 rounded-lg btn-primary text-xs inline-flex items-center gap-1"
                        >
                          <Check className="w-4 h-4" /> Approve
                        </button>
                        <button
                          onClick={() => handleTournamentApproval(t.id, "reject-tournament")}
                          className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs inline-flex items-center gap-1"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Simple, Relevant Tournaments List (No unnecessary combined player totals) */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-xl font-bold text-[#1c2421]">
                  Your Tournaments ({data.recent_tournaments.length})
                </h2>
              </div>

              {data.recent_tournaments.length === 0 ? (
                <div className="surface-card rounded-2xl p-10 text-center text-[#5c564b]">
                  No tournaments created yet. Click <strong>Create Tournament</strong> to begin.
                </div>
              ) : (
                <div className="space-y-4">
                  {data.recent_tournaments.map((t) => {
                    const logo = resolveMediaUrl(t.logo);
                    return (
                      <div
                        key={t.id}
                        className="surface-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-[#b7c9be] transition"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-xl surface-muted flex items-center justify-center overflow-hidden shrink-0">
                            {logo ? (
                              <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                            ) : (
                              <Trophy className="w-6 h-6 text-[#1f4d3a]" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-xl font-bold text-[#1c2421]">
                                {t.name}
                              </h3>
                              <span className="px-2.5 py-0.5 rounded-full bg-[#eee8db] text-[#4c453a] border border-[#d8cebc] text-xs font-semibold">
                                {t.status.replace("_", " ")}
                              </span>
                              {t.approval_status === "PENDING_APPROVAL" && (
                                <span className="px-2.5 py-0.5 rounded-full surface-gold text-[#735116] text-xs font-semibold">
                                  Pending Admin Approval
                                </span>
                              )}
                              {t.approval_status === "REJECTED" && (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                                  Rejected
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-[#5a5347] mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>{t.season}</span>
                              <span className="text-[#c8beaa]">•</span>
                              <span>
                                Teams:{" "}
                                <strong className="text-[#1c2421]">
                                  {t.stats?.approved_teams ?? 0}
                                </strong>
                              </span>
                              <span className="text-[#c8beaa]">•</span>
                              <span>
                                Base Price:{" "}
                                <strong className="text-[#1f4d3a]">
                                  {formatCurrency(t.settings?.default_base_price, t.currency_symbol)}
                                </strong>
                              </span>
                              <span className="text-[#c8beaa]">•</span>
                              <span>
                                Bid Increment:{" "}
                                <strong className="text-[#8c6520]">
                                  {formatCurrency(t.settings?.min_bid_increment, t.currency_symbol)}
                                </strong>
                              </span>
                              <span className="text-[#c8beaa]">•</span>
                              <span>
                                Purse:{" "}
                                <strong className="text-[#1c2421]">
                                  {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/dashboard/tournaments/${t.id}`}
                            className="px-4 py-2 rounded-lg btn-secondary text-sm inline-flex items-center gap-1.5"
                          >
                            <Settings className="w-4 h-4 text-[#1f4d3a]" /> Manage
                          </Link>
                          <Link
                            to={`/auction/${t.id}`}
                            className="px-4 py-2 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5"
                          >
                            <Gavel className="w-4 h-4" /> Open Live Auction
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
};
