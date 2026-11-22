import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Trophy,
  Users,
  Shield,
  CreditCard,
  PlusCircle,
  Settings,
  Sliders,
  Monitor,
  Clock,
  CheckCircle2,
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
  active_tournaments: number;
  live_tournaments: number;
  pending_approval_count: number;
  total_tournaments: number;
  total_teams: number;
  approved_teams: number;
  pending_teams: number;
  total_players: number;
  approved_players: number;
  pending_players: number;
  paid_registrations: number;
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

  const handleTournamentApproval = async (id: number, decision: "approve-tournament" | "reject-tournament") => {
    await api.post(`/tournaments/${id}/${decision}/`);
    loadDashboard();
  };

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Organizer Dashboard</h1>
            <p className="text-sm text-blue-200/75 mt-1">
              Manage tournaments, approve team & player registrations, verify payments, and launch
              live auctions.
            </p>
          </div>
          <Link
            to="/dashboard/tournaments/new"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display text-sm font-bold uppercase tracking-wider inline-flex items-center gap-2 shadow-neon-cyan transition"
          >
            <PlusCircle className="w-4 h-4" /> Create Tournament
          </Link>
        </div>

        {loading || !data ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="glass-card rounded-2xl h-28 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* KPI Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card rounded-2xl p-5">
                <div className="flex items-center justify-between text-cyan-300">
                  <span className="text-xs font-bold uppercase tracking-wider">Tournaments</span>
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="font-display text-3xl font-bold text-white mt-2">
                  {data.total_tournaments}
                </div>
                <div className="text-xs text-emerald-300 mt-1">
                  {data.active_tournaments} active • {data.live_tournaments} LIVE
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5">
                <div className="flex items-center justify-between text-cyan-300">
                  <span className="text-xs font-bold uppercase tracking-wider">Teams</span>
                  <Shield className="w-5 h-5" />
                </div>
                <div className="font-display text-3xl font-bold text-white mt-2">
                  {data.total_teams}
                </div>
                <div className="text-xs text-blue-200 mt-1">
                  <span className="text-emerald-300">{data.approved_teams} approved</span> •{" "}
                  <span className="text-amber-300">{data.pending_teams} pending</span>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5">
                <div className="flex items-center justify-between text-cyan-300">
                  <span className="text-xs font-bold uppercase tracking-wider">Players</span>
                  <Users className="w-5 h-5" />
                </div>
                <div className="font-display text-3xl font-bold text-white mt-2">
                  {data.total_players}
                </div>
                <div className="text-xs text-blue-200 mt-1">
                  <span className="text-emerald-300">{data.approved_players} approved</span> •{" "}
                  <span className="text-amber-300">{data.pending_players} pending</span>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5">
                <div className="flex items-center justify-between text-cyan-300">
                  <span className="text-xs font-bold uppercase tracking-wider">Payments</span>
                  <CreditCard className="w-5 h-5" />
                </div>
                <div className="font-display text-3xl font-bold text-white mt-2">
                  {data.paid_registrations}
                </div>
                <div className="text-xs mt-1 flex items-center gap-2">
                  <span className="text-emerald-300 inline-flex items-center gap-0.5">
                    <CheckCircle2 className="w-3 h-3" /> Paid/Verified
                  </span>
                  <span className="text-amber-300 inline-flex items-center gap-0.5">
                    <Clock className="w-3 h-3" /> {data.pending_payments} Pending
                  </span>
                </div>
              </div>
            </div>

            {/* Website Admin Approval Queue */}
            {data.is_platform_admin && data.pending_approval_tournaments.length > 0 && (
              <div className="glass-card rounded-2xl p-5 border-amber-400/50 bg-amber-500/5 space-y-3">
                <div className="flex items-center gap-2 text-amber-300">
                  <ShieldAlert className="w-5 h-5" />
                  <h2 className="font-display text-lg font-bold uppercase tracking-wider">
                    Tournaments Waiting for Your Admin Approval ({data.pending_approval_tournaments.length})
                  </h2>
                </div>
                <div className="space-y-2.5">
                  {data.pending_approval_tournaments.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-[#040d24] border border-amber-400/30 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-display text-lg font-bold text-white">{t.name}</div>
                        <div className="text-xs text-blue-200/80">
                          {t.season} • Organizer: {t.organizer_name || "Organizer"} ({t.organizer_email || t.organizer_phone || "—"}) • {t.location || t.venue || "TBD"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleTournamentApproval(t.id, "approve-tournament")}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xs font-black uppercase inline-flex items-center gap-1"
                        >
                          <Check className="w-4 h-4" /> Approve Tournament
                        </button>
                        <button
                          onClick={() => handleTournamentApproval(t.id, "reject-tournament")}
                          className="px-3.5 py-2 rounded-xl bg-red-600/80 hover:bg-red-500 text-white font-display text-xs font-bold uppercase inline-flex items-center gap-1"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tournaments List */}
            <div>
              <h2 className="font-display text-xl font-bold text-white mb-4">Your Tournaments</h2>
              <div className="space-y-4">
                {data.recent_tournaments.map((t) => {
                  const logo = resolveMediaUrl(t.logo);
                  return (
                    <div
                      key={t.id}
                      className="glass-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-cyan-400/45 transition"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-xl bg-[#040d24] border border-cyan-400/35 flex items-center justify-center overflow-hidden shrink-0">
                          {logo ? (
                            <img src={logo} alt={t.name} className="w-full h-full object-cover" />
                          ) : (
                            <Trophy className="w-7 h-7 text-cyan-300" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-xl font-bold text-white">{t.name}</h3>
                            <span className="px-2 py-0.5 rounded bg-blue-500/20 text-cyan-300 text-[10px] font-bold uppercase">
                              {t.status}
                            </span>
                            {t.approval_status === "PENDING_APPROVAL" && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-bold uppercase">
                                Pending Admin Approval
                              </span>
                            )}
                            {t.approval_status === "REJECTED" && (
                              <span className="px-2 py-0.5 rounded bg-red-500/25 text-red-300 text-[10px] font-bold uppercase">
                                Rejected by Admin
                              </span>
                            )}
                            {t.is_demo && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                DEMO
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-blue-200/80 mt-0.5">
                            {t.season} • Teams: {t.stats?.approved_teams} ({t.stats?.pending_teams}{" "}
                            pending) • Players: {t.stats?.approved_players} (
                            {t.stats?.pending_players} pending) • Purse:{" "}
                            {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/dashboard/tournaments/${t.id}`}
                          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-cyan-400/30 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Settings className="w-3.5 h-3.5 text-cyan-300" /> Manage Tournament
                        </Link>
                        <Link
                          to={`/auction/${t.id}/operator`}
                          className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Sliders className="w-3.5 h-3.5" /> Operator Console
                        </Link>
                        <Link
                          to={`/auction/${t.id}/display`}
                          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5"
                        >
                          <Monitor className="w-3.5 h-3.5" /> Live Display
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
};
