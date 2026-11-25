import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Copy,
  Check,
  Gavel,
  Users,
  Shield,
  CreditCard,
  Settings,
  BarChart3,
  LayoutGrid,
  ArrowLeft,
  UserCog,
  Trash2,
  QrCode,
  Upload,
  Save,
  ShieldAlert,
  Eye,
} from "lucide-react";
import { api, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { PaymentRecord, Player, Team, Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { TeamsManagerTab } from "../components/dashboard/TeamsManagerTab";
import { PlayersManagerTab } from "../components/dashboard/PlayersManagerTab";
import { PaymentsManagerTab } from "../components/dashboard/PaymentsManagerTab";
import { AuctionSettingsTab } from "../components/dashboard/AuctionSettingsTab";
import { ReportsTab } from "../components/dashboard/ReportsTab";
import { UsersOperatorsTab } from "../components/dashboard/UsersOperatorsTab";

type TabKey = "OVERVIEW" | "TEAMS" | "PLAYERS" | "PAYMENTS" | "SETTINGS" | "REPORTS" | "USERS";

export const TournamentManagePage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>("OVERVIEW");
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string>("");
  const [payPhone, setPayPhone] = useState("8919910279");
  const [payUpi, setPayUpi] = useState("");
  const [payNote, setPayNote] = useState("");
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [paySavedMsg, setPaySavedMsg] = useState("");

  const loadAll = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const [tRes, tmRes, pRes, payRes] = await Promise.all([
        api.get<Tournament>(`/tournaments/${tournamentId}/`),
        api.get<Team[]>(`/teams/?tournament=${tournamentId}`),
        api.get<Player[]>(`/players/?tournament=${tournamentId}`),
        api
          .get<PaymentRecord[]>(`/payments/?tournament=${tournamentId}`)
          .catch(() => ({ data: [] })),
      ]);
      setTournament(tRes.data);
      setPayPhone(tRes.data.payment_phone || "8919910279");
      setPayUpi(tRes.data.payment_upi_id || "");
      setPayNote(tRes.data.payment_instructions || "");
      setTeams(tmRes.data);
      setPlayers(pRes.data);
      setPayments(payRes.data);
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login");
      return;
    }
    if (user) loadAll();
  }, [user, authLoading, navigate, loadAll]);

  const copyLink = (key: string, path: string) => {
    const full = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(full).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(""), 2000);
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!tournament) return;
    await api.patch(`/tournaments/${tournament.id}/`, { status: newStatus });
    loadAll();
  };

  const handleDeleteTournament = async () => {
    if (!tournament) return;
    if (
      !window.confirm(
        `Permanently delete "${tournament.name}" and all its teams, players, and bids?`
      )
    ) {
      return;
    }
    await api.delete(`/tournaments/${tournament.id}/`);
    navigate("/dashboard");
  };

  const handleSavePaymentDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    const fd = new FormData();
    fd.append("payment_phone", payPhone.trim());
    fd.append("payment_upi_id", payUpi.trim());
    fd.append("payment_instructions", payNote.trim());
    if (qrFile) fd.append("payment_qr_code", qrFile);
    await api.patch(`/tournaments/${tournament.id}/`, fd);
    setQrFile(null);
    setPaySavedMsg("Payment details saved!");
    window.setTimeout(() => setPaySavedMsg(""), 3000);
    loadAll();
  };

  const handleAdminApprove = async () => {
    if (!tournament) return;
    await api.post(`/tournaments/${tournament.id}/approve-tournament/`);
    loadAll();
  };

  if (loading || !tournament) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-600">
          Loading tournament workspace...
        </div>
      </MainLayout>
    );
  }

  const shareLinks = [
    {
      key: "team_reg",
      label: "Team Registration Link",
      path: `/register/team/${tournament.team_registration_token}`,
    },
    {
      key: "player_reg",
      label: "Player Registration Link",
      path: `/register/player/${tournament.player_registration_token}`,
    },
    {
      key: "live_auction",
      label: "Public Live Auction Link (Viewer Only)",
      path: `/auction/${tournament.id}/display?view=public`,
    },
  ];

  const tabs: Array<{ key: TabKey; label: string; icon: any }> = [
    { key: "OVERVIEW", label: "Overview & Links", icon: LayoutGrid },
    { key: "TEAMS", label: `Teams (${teams.length})`, icon: Shield },
    { key: "PLAYERS", label: `Players (${players.length})`, icon: Users },
    { key: "PAYMENTS", label: `Payments (${payments.length})`, icon: CreditCard },
    { key: "SETTINGS", label: "Auction Settings", icon: Settings },
    { key: "REPORTS", label: "Reports & Export", icon: BarChart3 },
    { key: "USERS", label: "Operators", icon: UserCog },
  ];

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              {tournament.name}
            </h1>
            <p className="text-sm text-slate-500">
              {tournament.season}
              {tournament.venue || tournament.location
                ? ` • ${tournament.venue || tournament.location}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={tournament.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="field-input py-2 text-xs font-semibold w-auto"
              title="Tournament Status"
            >
              <option value="DRAFT">Draft</option>
              <option value="REGISTRATION_OPEN">Registration Open</option>
              <option value="AUCTION_READY">Auction Ready</option>
              <option value="LIVE">Live Auction</option>
              <option value="COMPLETED">Completed</option>
            </select>

            <Link
              to={`/auction/${tournament.id}`}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-1.5 shadow-sm transition"
            >
              <Gavel className="w-4 h-4" /> Open Live Auction
            </Link>

            <a
              href={`/auction/${tournament.id}/display?view=public`}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm inline-flex items-center gap-1.5 transition"
            >
              <Eye className="w-4 h-4 text-teal-700" /> Public Screen
            </a>

            <button
              onClick={handleDeleteTournament}
              title="Delete Tournament"
              className="p-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Admin Approval Pending Banner */}
        {tournament.approval_status !== "APPROVED" && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-amber-900">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0" />
              <span>
                <strong>Approval Status: {tournament.approval_status.replace("_", " ")}</strong> —
                Website Admin approval is required before running the live auction.
              </span>
            </div>
            {user?.role === "ADMIN" && (
              <button
                onClick={handleAdminApprove}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase"
              >
                Approve Tournament
              </button>
            )}
          </div>
        )}

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition ${
                  tab === t.key
                    ? "bg-teal-700 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* OVERVIEW & SHAREABLE LINKS */}
        {tab === "OVERVIEW" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Shareable Registration & Auction Links
                </h2>
                <div className="space-y-3">
                  {shareLinks.map((item) => (
                    <div
                      key={item.key}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{item.label}</div>
                        <div className="text-xs font-mono text-teal-700 truncate mt-0.5">
                          {window.location.origin}
                          {item.path}
                        </div>
                      </div>
                      <button
                        onClick={() => copyLink(item.key, item.path)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700 hover:text-teal-800 text-xs font-semibold shrink-0 inline-flex items-center gap-1 transition"
                      >
                        {copiedKey === item.key ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Tournament Summary
                </h2>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">Approved Teams</div>
                    <div className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                      {tournament.stats.approved_teams}
                    </div>
                    <div className="text-xs text-amber-700 mt-0.5">
                      {tournament.stats.pending_teams} pending approval
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">Approved Players</div>
                    <div className="font-display text-2xl font-bold text-teal-800 mt-0.5">
                      {tournament.stats.approved_players}
                    </div>
                    <div className="text-xs text-amber-700 mt-0.5">
                      {tournament.stats.pending_players} pending approval
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">Sold / Remaining</div>
                    <div className="font-display text-2xl font-bold text-emerald-700 mt-0.5">
                      {tournament.stats.sold_players} / {tournament.stats.upcoming_players}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {tournament.stats.unsold_players} unsold
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">Payments</div>
                    <div className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                      {tournament.stats.paid_registrations} Paid
                    </div>
                    <div className="text-xs text-amber-700 mt-0.5">
                      {tournament.stats.pending_payments} pending verification
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Payment Number & QR Code Card */}
            <form
              onSubmit={handleSavePaymentDetails}
              className="surface-card rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-teal-700" />
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Player Registration Payment Number & QR Code
                  </h2>
                </div>
                {paySavedMsg && (
                  <span className="text-sm font-semibold text-emerald-700">{paySavedMsg}</span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-36 h-36 rounded-xl bg-slate-50 p-2 flex items-center justify-center overflow-hidden border border-slate-300">
                    {tournament.payment_qr_code ? (
                      <img
                        src={resolveMediaUrl(tournament.payment_qr_code) || ""}
                        alt="Payment QR"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-slate-400 text-center px-2">
                        No QR uploaded
                      </span>
                    )}
                  </div>
                  <label className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-xs font-semibold text-teal-800 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" /> {qrFile ? qrFile.name : "Upload QR"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setQrFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="field-label">Payment Phone (GPay / PhonePe / Paytm)</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={payPhone}
                      onChange={(e) => setPayPhone(e.target.value.replace(/[^\d+ ]/g, ""))}
                      placeholder="8919910279"
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">UPI ID</label>
                    <input
                      value={payUpi}
                      onChange={(e) => setPayUpi(e.target.value)}
                      placeholder="8919910279@ybl"
                      className="field-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="field-label">Payment Instructions (Optional)</label>
                    <input
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Pay fee via GPay / PhonePe and enter your Transaction ID."
                      className="field-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm inline-flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" /> Save Payment Details
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        )}

        {tab === "TEAMS" && (
          <TeamsManagerTab tournament={tournament} teams={teams} onRefresh={loadAll} />
        )}
        {tab === "PLAYERS" && (
          <PlayersManagerTab tournament={tournament} players={players} onRefresh={loadAll} />
        )}
        {tab === "PAYMENTS" && (
          <PaymentsManagerTab tournament={tournament} payments={payments} onRefresh={loadAll} />
        )}
        {tab === "SETTINGS" && (
          <AuctionSettingsTab tournament={tournament} onRefresh={loadAll} />
        )}
        {tab === "REPORTS" && <ReportsTab tournament={tournament} />}
        {tab === "USERS" && <UsersOperatorsTab tournament={tournament} />}
      </div>
    </MainLayout>
  );
};
