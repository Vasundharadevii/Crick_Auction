import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Building2,
  Trophy,
  Check,
  X,
  Settings,
  Gavel,
  RefreshCw,
  KeyRound,
  Eye,
  EyeOff,
  Save,
} from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { Tournament, User } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { AdminAccountsSection } from "../components/dashboard/AdminAccountsSection";

interface AdminOverview {
  is_platform_admin: boolean;
  pending_organizer_count: number;
  pending_approval_count: number;
  total_tournaments: number;
  pending_organizers: User[];
  pending_approval_tournaments: Tournament[];
  recent_tournaments: Tournament[];
  demo_tournaments?: Tournament[];
}

export const AdminPortalPage: React.FC = () => {
  const { user, loading: authLoading, updateSession } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string>("");
  const [notice, setNotice] = useState("");

  // Admin Credential Update (Email & Password)
  const [showCredsCard, setShowCredsCard] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credError, setCredError] = useState("");
  const [credSuccess, setCredSuccess] = useState("");

  useEffect(() => {
    if (user?.email) {
      setNewEmail(user.email);
    }
  }, [user?.email]);

  const isAdmin = Boolean(user && user.role === "ADMIN");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<AdminOverview>("/dashboard/overview/");
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      navigate("/admin-login", { replace: true });
      return;
    }
    if (!authLoading && isAdmin) {
      loadOverview();
    }
  }, [authLoading, isAdmin, loadOverview, navigate]);

  const handleOrganizerDecision = async (
    userId: number,
    decision: "approve-organizer" | "reject-organizer"
  ) => {
    setActionBusy(`org-${userId}`);
    setNotice("");
    try {
      const res = await api.post(`/auth/users/${userId}/${decision}/`);
      setNotice(res.data?.detail || "Organizer status updated.");
      await loadOverview();
    } catch (err: any) {
      setNotice(extractErrorMessage(err, "Could not update organizer status."));
    } finally {
      setActionBusy("");
    }
  };

  const handleTournamentDecision = async (
    tournamentId: number,
    decision: "approve-tournament" | "reject-tournament"
  ) => {
    setActionBusy(`trn-${tournamentId}`);
    setNotice("");
    try {
      await api.post(`/tournaments/${tournamentId}/${decision}/`);
      setNotice(
        decision === "approve-tournament"
          ? "Tournament approved! Registration and live auction features are now active."
          : "Tournament rejected."
      );
      await loadOverview();
    } catch (err: any) {
      setNotice(extractErrorMessage(err, "Could not update tournament status."));
    } finally {
      setActionBusy("");
    }
  };

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredError("");
    setCredSuccess("");

    if (!currentPassword) {
      setCredError("Please enter your current password to confirm this change.");
      return;
    }
    if (newPassword && newPassword.length < 6) {
      setCredError("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      setCredError("New password and confirmation password do not match.");
      return;
    }

    setCredSaving(true);
    try {
      const res = await api.post<{ detail: string; token: string; user: User }>(
        "/auth/admin-credentials/",
        {
          current_password: currentPassword,
          new_email: newEmail.trim(),
          new_password: newPassword,
          confirm_password: confirmPassword,
        }
      );
      if (res.data.token && res.data.user) {
        updateSession(res.data.token, res.data.user);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setCredSuccess(res.data.detail || "Admin email and password updated successfully!");
    } catch (err: any) {
      setCredError(extractErrorMessage(err, "Could not update admin credentials."));
    } finally {
      setCredSaving(false);
    }
  };

  if (authLoading || !isAdmin) {
    return (
      <MainLayout>
        <div className="max-w-md mx-auto px-4 py-16 text-center text-[#354c73]">
          Loading administrator portal...
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 mb-1">
              <ShieldCheck className="w-4 h-4" /> Platform Administration
            </div>
            <h1 className="font-display text-3xl font-extrabold text-[#0f2147]">
              Approvals & Platform Oversight
            </h1>
            <p className="text-sm text-[#354c73] mt-1">
              Approve or reject organizer accounts and tournament requests before they go live.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowCredsCard((v) => !v);
                setCredError("");
                setCredSuccess("");
              }}
              className="px-4 py-2.5 rounded-xl surface-gold hover:bg-amber-100 text-amber-900 font-semibold text-sm inline-flex items-center gap-2"
            >
              <KeyRound className="w-4 h-4" /> Change Email & Password
            </button>
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl btn-secondary text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </div>

        {showCredsCard && (
          <section className="surface-card rounded-2xl p-6 space-y-4 border border-amber-300/80">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-amber-800" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0f2147]">
                    Change Admin Email & Password
                  </h2>
                  <p className="text-xs text-[#4a5d80]">
                    Signed in as <strong>{user?.email || user?.username}</strong>. Updates take effect immediately on this database.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCredsCard(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {credError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
                {credError}
              </div>
            )}
            {credSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-semibold">
                {credSuccess}
              </div>
            )}

            <form onSubmit={handleUpdateCredentials} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="field-label">Current Admin Password *</label>
                <div className="relative">
                  <input
                    type={showCurrentPwd ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="field-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                  >
                    {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="field-label">New Admin Email *</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="your-new-admin@email.com"
                  className="field-input"
                />
              </div>

              <div>
                <label className="field-label">New Password (leave blank to keep current)</label>
                <div className="relative">
                  <input
                    type={showNewPwd ? "text" : "password"}
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="field-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                  >
                    {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="field-label">Confirm New Password</label>
                <input
                  type={showNewPwd ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="field-input"
                />
              </div>

              <div className="md:col-span-2 flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCredsCard(false)}
                  className="px-4 py-2.5 rounded-xl btn-secondary text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={credSaving}
                  className="px-5 py-2.5 rounded-xl btn-primary text-sm inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {credSaving ? "Updating..." : "Save New Email & Password"}
                </button>
              </div>
            </form>
          </section>
        )}

        {notice && (
          <div className="p-3.5 rounded-xl surface-blue text-sm font-semibold text-[#0f2147]">
            {notice}
          </div>
        )}

        {/* Queue 1: Pending Organizer Registrations */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-amber-800" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[#0f2147]">
                  Pending Organizer Approvals ({data?.pending_organizers.length ?? 0})
                </h2>
                <p className="text-xs text-[#4a5d80]">
                  Approved organizers can sign in anytime and submit tournaments for review.
                </p>
              </div>
            </div>
          </div>

          {!data || data.pending_organizers.length === 0 ? (
            <div className="p-6 rounded-xl surface-muted text-center text-sm text-[#354c73]">
              No pending organizer registrations right now.
            </div>
          ) : (
            <div className="space-y-3">
              {data.pending_organizers.map((org) => (
                <div
                  key={org.id}
                  className="p-4 rounded-xl bg-[#fffdf8] border border-[#d8cfbe] flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-display text-lg font-bold text-[#0f2147]">
                      {org.organization_name || org.full_name}
                    </div>
                    <div className="text-sm text-[#354c73] mt-0.5">
                      Contact: <strong>{org.full_name}</strong> • Phone:{" "}
                      <strong className="font-mono">{org.phone || "—"}</strong> • Email:{" "}
                      <strong>{org.email || "—"}</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusy === `org-${org.id}`}
                      onClick={() => handleOrganizerDecision(org.id, "approve-organizer")}
                      className="px-4 py-2 rounded-lg btn-primary text-xs inline-flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" /> Approve Organization
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy === `org-${org.id}`}
                      onClick={() => handleOrganizerDecision(org.id, "reject-organizer")}
                      className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs inline-flex items-center gap-1"
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Queue 2: Pending Tournament Approvals */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-blue-800" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#0f2147]">
                Pending Tournament Approvals ({data?.pending_approval_tournaments.length ?? 0})
              </h2>
              <p className="text-xs text-[#4a5d80]">
                Player registration, team registration, and live auctions stay locked until approved.
              </p>
            </div>
          </div>

          {!data || data.pending_approval_tournaments.length === 0 ? (
            <div className="p-6 rounded-xl surface-muted text-center text-sm text-[#354c73]">
              No pending tournament requests right now.
            </div>
          ) : (
            <div className="space-y-3">
              {data.pending_approval_tournaments.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-xl bg-[#fffdf8] border border-[#d8cfbe] flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                  {resolveMediaUrl(t.banner) && (
                    <img
                      src={resolveMediaUrl(t.banner) || ""}
                      alt={`${t.name} banner`}
                      className="h-16 w-32 rounded-lg object-contain bg-white border border-[#d8cfbe] shrink-0"
                      loading="lazy"
                    />
                  )}
                  <div>
                    <div className="font-display text-lg font-bold text-[#0f2147]">{t.name}</div>
                    <div className="text-sm text-[#354c73] mt-0.5">
                      {t.season} • Creator:{" "}
                      <strong>{t.creator_name || t.organizer_name || "Organizer"}</strong> • Phone:{" "}
                      <strong className="font-mono">
                        {t.creator_phone || t.organizer_phone || "—"}
                      </strong>{" "}
                      • Purse:{" "}
                      <strong>{formatCurrency(t.settings?.team_purse, t.currency_symbol)}</strong>
                    </div>
                  </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusy === `trn-${t.id}`}
                      onClick={() => handleTournamentDecision(t.id, "approve-tournament")}
                      className="px-4 py-2 rounded-lg btn-primary text-xs inline-flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" /> Approve Tournament
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy === `trn-${t.id}`}
                      onClick={() => handleTournamentDecision(t.id, "reject-tournament")}
                      className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs inline-flex items-center gap-1"
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* All Platform Tournaments Overview */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#0f2147]">
            All Tournaments ({data?.recent_tournaments.length ?? 0})
          </h2>
          {!data || data.recent_tournaments.length === 0 ? (
            <div className="p-6 rounded-xl surface-muted text-center text-sm text-[#354c73]">
              No tournaments on the platform yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#d8cfbe]">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#eaf2fd] border-b border-[#b6cae8] text-xs uppercase text-[#0f2147] font-extrabold tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Tournament</th>
                    <th className="px-4 py-3">Auction Creator &amp; Phone</th>
                    <th className="px-4 py-3">Teams &amp; Players</th>
                    <th className="px-4 py-3">Purse &amp; Step</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4dccb] bg-[#fffdf8]">
                  {data.recent_tournaments.map((t) => (
                    <tr key={t.id} className="hover:bg-[#f4f8fe] transition">
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-base font-bold text-[#0f2147]">
                            {t.name}
                          </span>
                          {t.is_demo && (
                            <span className="px-2 py-0.5 rounded-full surface-gold text-amber-900 text-[10px] font-extrabold uppercase">
                              DEMO
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              t.approval_status === "APPROVED"
                                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                                : t.approval_status === "REJECTED"
                                ? "bg-red-50 border border-red-200 text-red-800"
                                : "surface-gold text-amber-900"
                            }`}
                          >
                            {t.approval_status.replace("_", " ")}
                          </span>
                        </div>
                        <div className="text-xs text-[#4a5d80] mt-0.5">{t.season}</div>
                        {/* The Actions column is off-screen on phones */}
                        <Link
                          to={`/dashboard/tournaments/${t.id}`}
                          className="md:hidden mt-2 px-3 py-1.5 rounded-lg btn-secondary text-xs inline-flex items-center gap-1"
                        >
                          <Settings className="w-3.5 h-3.5 text-blue-800" /> Manage
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-bold text-[#0f2147]">
                          {t.creator_name || t.organizer_name || "Platform"}
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#163d8a] mt-0.5">
                          {t.creator_phone || t.organizer_phone || "No phone provided"}
                        </div>
                        {t.organizer_email && (
                          <div className="text-[11px] text-[#4a5d80]">{t.organizer_email}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-[#354c73] whitespace-nowrap">
                        <div>
                          Teams: <strong className="text-[#0f2147]">{t.stats?.approved_teams ?? 0}</strong>
                        </div>
                        <div className="mt-0.5">
                          Players:{" "}
                          <strong className="text-[#0f2147]">
                            {t.stats?.approved_players ?? 0} / {t.stats?.total_players ?? 0}
                          </strong>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-[#354c73] whitespace-nowrap">
                        <div>
                          Purse:{" "}
                          <strong className="text-[#0f2147]">
                            {formatCurrency(t.settings?.team_purse, t.currency_symbol)}
                          </strong>
                        </div>
                        <div className="mt-0.5">
                          Step:{" "}
                          <strong className="text-[#8a5d07]">
                            {formatCurrency(t.settings?.min_bid_increment, t.currency_symbol)}
                          </strong>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Link
                            to={`/dashboard/tournaments/${t.id}`}
                            className="px-3 py-1.5 rounded-lg btn-secondary text-xs inline-flex items-center gap-1"
                          >
                            <Settings className="w-3.5 h-3.5 text-blue-800" /> Manage
                          </Link>
                          <Link
                            to={`/tournaments/${t.id}`}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs inline-flex items-center gap-1"
                          >
                            Teams &amp; Results
                          </Link>
                          {t.approval_status === "APPROVED" && (
                            <Link
                              to={`/auction/${t.id}`}
                              className="px-3 py-1.5 rounded-lg btn-primary text-xs inline-flex items-center gap-1"
                            >
                              <Gavel className="w-3.5 h-3.5" /> Live
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <AdminAccountsSection onChanged={loadOverview} />

        {/* Admin Personal Demo Tournament Sandbox */}
        {data?.demo_tournaments && data.demo_tournaments.length > 0 && (
          <section className="surface-card rounded-2xl p-6 space-y-4 border-2 border-amber-300/80">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full surface-gold text-amber-900 text-[11px] font-bold uppercase tracking-wider mb-1">
                Isolated Demo Sandbox
              </div>
              <h2 className="font-display text-xl font-bold text-[#0f2147]">
                Demo Tournament
              </h2>
              <p className="text-xs text-[#4a5d80] mt-0.5">
                Launch or reset your personal Demo Auction anytime without affecting real organization tournaments.
              </p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {data.demo_tournaments.map((t) => {
                const logo = resolveMediaUrl(t.logo);
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl p-5 bg-[#e6f0fe] border-2 border-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-14 h-14 rounded-xl bg-white border-2 border-amber-400 p-1 flex items-center justify-center overflow-hidden shrink-0">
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
                        <div className="text-xs text-[#354c73] mt-0.5">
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
                        <Settings className="w-3.5 h-3.5 text-[#163d8a]" /> Manage Demo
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
          </section>
        )}
      </div>
    </MainLayout>
  );
};
