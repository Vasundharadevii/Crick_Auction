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
  total_players: number;
  approved_players: number;
  pending_players: number;
  pending_payments: number;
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
            <h1 className="font-display text-3xl font-extrabold text-slate-900">
              {data?.is_platform_admin ? "Admin Dashboard" : "Organizer Dashboard"}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Manage your tournaments, approve registrations, and conduct live auctions.
            </p>
          </div>
          {(user?.role === "ADMIN" || user?.role === "ORGANIZER") && (
            <Link
              to="/dashboard/tournaments/new"
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-2 shadow-sm transition"
            >
              <PlusCircle className="w-4 h-4" /> Create Tournament
            </Link>
          )}
        </div>

        {loading || !data ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card rounded-2xl h-28 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Platform Admin Approval Queue (Admin Only) */}
            {data.is_platform_admin && data.pending_approval_tournaments.length > 0 && (
              <div className="surface-card rounded-2xl p-5 border-amber-300 bg-amber-50/70 space-y-3">
                <div className="flex items-center gap-2 text-amber-900">
                  <ShieldAlert className="w-5 h-5 text-amber-700" />
                  <h2 className="font-display text-lg font-bold">
                    Pending Tournament Approvals ({data.pending_approval_tournaments.length})
                  </h2>
                </div>
                <div className="space-y-2.5">
                  {data.pending_approval_tournaments.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-slate-900">
                          {t.name}
                        </div>
                        <div className="text-xs text-slate-600">
                          {t.season} • Organizer: {t.organizer_name || "Organizer"} (
                          {t.organizer_email || t.organizer_phone || "—"})
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleTournamentApproval(t.id, "approve-tournament")}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center gap-1"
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

            {/* Real Database Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="surface-card rounded-2xl p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Tournaments
                </div>
                <div className="font-display text-3xl font-extrabold text-slate-900 mt-1">
                  {data.total_tournaments}
                </div>
              </div>
              <div className="surface-card rounded-2xl p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Registered Teams
                </div>
                <div className="font-display text-3xl font-extrabold text-slate-900 mt-1">
                  {data.total_teams}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {data.approved_teams} approved • {data.pending_teams} pending
                </div>
              </div>
              <div className="surface-card rounded-2xl p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Registered Players
                </div>
                <div className="font-display text-3xl font-extrabold text-slate-900 mt-1">
                  {data.total_players}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {data.approved_players} approved • {data.pending_players} pending
                </div>
              </div>
            </div>

            {/* Tournaments List */}
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 mb-4">Tournaments</h2>
              {data.recent_tournaments.length === 0 ? (
                <div className="surface-card rounded-2xl p-10 text-center text-slate-500">
                  No tournaments created yet. Click <strong>Create Tournament</strong> to begin.
                </div>
              ) : (
                <div className="space-y-4">
                  {data.recent_tournaments.map((t) => {
                    const logo = resolveMediaUrl(t.logo);
                    return (
                      <div
                        key={t.id}
                        className="surface-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-teal-300 transition"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                            {logo ? (
                              <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                            ) : (
                              <Trophy className="w-6 h-6 text-teal-700" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-xl font-bold text-slate-900">
                                {t.name}
                              </h3>
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold">
                                {t.status.replace("_", " ")}
                              </span>
                              {t.approval_status === "PENDING_APPROVAL" && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                                  Pending Admin Approval
                                </span>
                              )}
                              {t.approval_status === "REJECTED" && (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                                  Rejected
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-slate-600 mt-0.5">
                              {t.season} • Teams: {t.stats?.approved_teams ?? 0} • Players:{" "}
                              {t.stats?.approved_players ?? 0} • Purse:{" "}
                              {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/dashboard/tournaments/${t.id}`}
                            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-1.5"
                          >
                            <Settings className="w-4 h-4 text-teal-700" /> Manage
                          </Link>
                          <Link
                            to={`/auction/${t.id}`}
                            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-1.5"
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
