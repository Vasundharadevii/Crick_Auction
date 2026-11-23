import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Copy,
  Check,
  Monitor,
  Sliders,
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
  const [payPhone, setPayPhone] = useState("");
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
        api.get<PaymentRecord[]>(`/payments/?tournament=${tournamentId}`).catch(() => ({ data: [] })),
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

  const handleSavePaymentDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    const fd = new FormData();
    fd.append("payment_phone", payPhone);
    fd.append("payment_upi_id", payUpi);
    fd.append("payment_instructions", payNote);
    if (qrFile) fd.append("payment_qr_code", qrFile);
    await api.patch(`/tournaments/${tournament.id}/`, fd);
    setQrFile(null);
    setPaySavedMsg("Payment Number & QR Code saved!");
    window.setTimeout(() => setPaySavedMsg(""), 3000);
    loadAll();
  };

  const handleAdminApprove = async () => {
    if (!tournament) return;
    await api.post(`/tournaments/${tournament.id}/approve-tournament/`);
    loadAll();
  };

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
    if (!window.confirm(`Permanently delete "${tournament.name}" and all its teams, players, and bids?`)) {
      return;
    }
    await api.delete(`/tournaments/${tournament.id}/`);
    navigate("/dashboard");
  };

  if (loading || !tournament) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-cyan-300">
          Loading tournament workspace...
        </div>
      </MainLayout>
    );
  }

  const shareLinks = [
    {
      key: "team_reg",
      label: "Team Self-Registration Link",
      path: `/register/team/${tournament.team_registration_token}`,
    },
    {
      key: "player_reg",
      label: "Player Self-Registration Link",
      path: `/register/player/${tournament.player_registration_token}`,
    },
    {
      key: "live_display",
      label: "Public Live LED Display Screen URL",
      path: `/auction/${tournament.id}/display`,
    },
    {
      key: "operator",
      label: "Operator Control Console URL",
      path: `/auction/${tournament.id}/operator`,
    },
  ];

  const tabs: Array<{ key: TabKey; label: string; icon: any }> = [
    { key: "OVERVIEW", label: "Overview & Links", icon: LayoutGrid },
    { key: "TEAMS", label: `Teams (${teams.length})`, icon: Shield },
    { key: "PLAYERS", label: `Players (${players.length})`, icon: Users },
    { key: "PAYMENTS", label: `Payments (${payments.length})`, icon: CreditCard },
    { key: "SETTINGS", label: "Auction Settings", icon: Settings },
    { key: "REPORTS", label: "Reports & Export", icon: BarChart3 },
    { key: "USERS", label: "Operators & Users", icon: UserCog },
  ];

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
            </Link>
            <h1 className="font-display text-3xl font-bold text-white">{tournament.name}</h1>
            <p className="text-xs text-blue-200/75">
              {tournament.season} • {tournament.venue || tournament.location}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={tournament.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-[#040d24] border border-cyan-400/35 text-xs font-bold text-cyan-200 uppercase"
              title="Tournament Status"
            >
              <option value="DRAFT">Draft</option>
              <option value="REGISTRATION_OPEN">Registration Open</option>
              <option value="AUCTION_READY">Auction Ready</option>
              <option value="LIVE">Live Auction</option>
              <option value="COMPLETED">Completed</option>
            </select>
            <Link
              to={`/auction/${tournament.id}/operator`}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xs font-black uppercase inline-flex items-center gap-1.5"
            >
              <Sliders className="w-4 h-4" /> Open Operator Console
            </Link>
            <a
              href={`/auction/${tournament.id}/display`}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-xs font-black uppercase inline-flex items-center gap-1.5 shadow-neon-cyan"
            >
              <Monitor className="w-4 h-4" /> Launch LED Display
            </a>
            <button
              onClick={handleDeleteTournament}
              title="Delete Tournament"
              className="p-2.5 rounded-xl bg-red-500/15 hover:bg-red-600 border border-red-500/35 text-red-300 hover:text-white transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-cyan-400/20 pb-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition ${
                  tab === t.key
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-white/5 text-blue-100 hover:bg-white/10"
                }`}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* Admin Approval Pending Notice */}
        {tournament.approval_status !== "APPROVED" && (
          <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-amber-200">
              <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0" />
              <span>
                <strong>Approval Status: {tournament.approval_status.replace("_", " ")}</strong> —
                The Website Admin must approve this tournament before the live auction can start.
              </span>
            </div>
            {user?.role === "ADMIN" && (
              <button
                onClick={handleAdminApprove}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xs font-black uppercase"
              >
                Approve Tournament Now
              </button>
            )}
          </div>
        )}

        {/* OVERVIEW & SHAREABLE LINKS */}
        {tab === "OVERVIEW" && (
          <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-cyan-300">
                Shareable Registration & Broadcast Links
              </h2>
              <div className="space-y-3">
                {shareLinks.map((item) => (
                  <div
                    key={item.key}
                    className="p-3 rounded-xl bg-[#040d24] border border-cyan-400/20 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{item.label}</div>
                      <div className="text-[11px] font-mono text-cyan-300 truncate">
                        {window.location.origin}
                        {item.path}
                      </div>
                    </div>
                    <button
                      onClick={() => copyLink(item.key, item.path)}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 text-cyan-200 text-xs font-bold shrink-0 inline-flex items-center gap-1 transition"
                    >
                      {copiedKey === item.key ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Copied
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

            <div className="glass-card rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-cyan-300">
                Auction Readiness Checklist
              </h2>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-xl bg-[#040d24] border border-blue-400/15">
                  <div className="text-xs text-slate-400">Approved Teams</div>
                  <div className="font-display text-2xl font-bold text-white mt-0.5">
                    {tournament.stats.approved_teams}
                  </div>
                  <div className="text-[11px] text-amber-300">
                    {tournament.stats.pending_teams} pending approval
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#040d24] border border-blue-400/15">
                  <div className="text-xs text-slate-400">Approved Players</div>
                  <div className="font-display text-2xl font-bold text-cyan-300 mt-0.5">
                    {tournament.stats.approved_players}
                  </div>
                  <div className="text-[11px] text-amber-300">
                    {tournament.stats.pending_players} pending approval
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#040d24] border border-blue-400/15">
                  <div className="text-xs text-slate-400">Sold / Remaining</div>
                  <div className="font-display text-2xl font-bold text-emerald-300 mt-0.5">
                    {tournament.stats.sold_players} / {tournament.stats.upcoming_players}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {tournament.stats.unsold_players} unsold
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#040d24] border border-blue-400/15">
                  <div className="text-xs text-slate-400">Registration Payments</div>
                  <div className="font-display text-2xl font-bold text-white mt-0.5">
                    {tournament.stats.paid_registrations} Paid
                  </div>
                  <div className="text-[11px] text-amber-300">
                    {tournament.stats.pending_payments} pending verification
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Payment Number & QR Code Setup Card */}
          <form
            onSubmit={handleSavePaymentDetails}
            className="glass-card rounded-2xl p-6 border-amber-400/30 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-300">
                <QrCode className="w-5 h-5" />
                <h2 className="font-display text-xl font-bold text-white">
                  Player Registration Payment Number & QR Code
                </h2>
              </div>
              {paySavedMsg && (
                <span className="text-xs font-semibold text-emerald-300">{paySavedMsg}</span>
              )}
            </div>
            <p className="text-xs text-blue-200/75">
              Players opening your registration link will see your QR code and phone/UPI number here
              to pay directly and submit their Transaction ID.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
              <div className="flex flex-col items-center gap-2">
                <div className="w-36 h-36 rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden border-2 border-amber-400/50">
                  {tournament.payment_qr_code ? (
                    <img
                      src={resolveMediaUrl(tournament.payment_qr_code) || ""}
                      alt="Payment QR"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-500 text-center px-2">
                      No QR uploaded yet
                    </span>
                  )}
                </div>
                <label className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-[11px] font-bold text-amber-200 cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> {qrFile ? qrFile.name : "Upload QR Image"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setQrFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-blue-200 mb-1">
                    Payment Phone Number (GPay / PhonePe / Paytm)
                  </label>
                  <input
                    value={payPhone}
                    onChange={(e) => setPayPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">UPI ID</label>
                  <input
                    value={payUpi}
                    onChange={(e) => setPayUpi(e.target.value)}
                    placeholder="yourname@okaxis or 9876543210@ybl"
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-blue-200 mb-1">
                    Payment Instructions (Optional)
                  </label>
                  <input
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="e.g. Pay registration fee via GPay/PhonePe and paste the 12-digit UTR / Transaction ID below."
                    className="w-full px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xs font-black uppercase inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Payment QR & Number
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
