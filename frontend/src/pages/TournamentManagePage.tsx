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
  Coins,
  Pencil,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { PaymentRecord, Player, Team, Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { compressImage } from "../utils/imageCompress";
import { HelpContact } from "../types";
import {
  HelpContactsEditor,
  TournamentBanner,
  cleanHelpContacts,
  emptyHelpContact,
  validateHelpContacts,
} from "../components/shared/TournamentInfo";
import { TeamsManagerTab } from "../components/dashboard/TeamsManagerTab";
import { PlayersManagerTab } from "../components/dashboard/PlayersManagerTab";
import { PaymentsManagerTab } from "../components/dashboard/PaymentsManagerTab";
import { AuctionSettingsTab } from "../components/dashboard/AuctionSettingsTab";
import { ResetAuctionButton } from "../components/dashboard/ResetAuctionButton";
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
  const [accessError, setAccessError] = useState("");
  const [copiedKey, setCopiedKey] = useState<string>("");

  // Quick Edit Star / Gold / Silver Category Base Prices & Bid Increment
  const [editingPricing, setEditingPricing] = useState(false);
  const [starPriceInput, setStarPriceInput] = useState("");
  const [goldPriceInput, setGoldPriceInput] = useState("");
  const [silverPriceInput, setSilverPriceInput] = useState("");
  const [bidIncrementInput, setBidIncrementInput] = useState("");
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingNotice, setPricingNotice] = useState("");
  const [pricingError, setPricingError] = useState("");

  // Payment details
  const [payPhone, setPayPhone] = useState("");
  const [payFee, setPayFee] = useState("");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [paySaving, setPaySaving] = useState(false);
  const [payUpi, setPayUpi] = useState("");
  const [payNote, setPayNote] = useState("");
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [paySavedMsg, setPaySavedMsg] = useState("");

  // Tournament Logo upload, Creator details & Demo reset
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoSavedMsg, setLogoSavedMsg] = useState("");
  const [creatorNameInput, setCreatorNameInput] = useState("");
  const [creatorPhoneInput, setCreatorPhoneInput] = useState("");
  const [creatorSaving, setCreatorSaving] = useState(false);
  const [creatorSavedMsg, setCreatorSavedMsg] = useState("");
  const [resettingDemo, setResettingDemo] = useState(false);
  const [helpContacts, setHelpContacts] = useState<HelpContact[]>([emptyHelpContact()]);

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
      if (tRes.data.is_demo && tRes.data.slug === "cricbid-premier-league-2026-demo" && user) {
        try {
          const myDemo = await api.get<{ id: number }>("/auction/my-demo/");
          if (myDemo.data?.id && String(myDemo.data.id) !== String(tournamentId)) {
            navigate(`/dashboard/tournaments/${myDemo.data.id}`, { replace: true });
            return;
          }
        } catch {
          // fallback to current demo
        }
      }
      setTournament(tRes.data);
      setStarPriceInput(String(Math.round(tRes.data.settings?.star_base_price ?? 50000)));
      setGoldPriceInput(String(Math.round(tRes.data.settings?.gold_base_price ?? 25000)));
      setSilverPriceInput(
        String(
          Math.round(
            tRes.data.settings?.silver_base_price ?? tRes.data.settings?.default_base_price ?? 10000
          )
        )
      );
      setBidIncrementInput(String(Math.round(tRes.data.settings?.min_bid_increment || 1000)));
      setPayPhone(tRes.data.payment_phone || "");
      setPayFee(String(Math.round(Number(tRes.data.registration_fee) || 0)));
      setPayUpi(tRes.data.payment_upi_id || "");
      setPayNote(tRes.data.payment_instructions || "");
      setCreatorNameInput(tRes.data.creator_name || tRes.data.organizer_name || "");
      setCreatorPhoneInput(tRes.data.creator_phone || tRes.data.organizer_phone || "");
      setHelpContacts(
        tRes.data.help_contacts && tRes.data.help_contacts.length > 0
          ? tRes.data.help_contacts
          : [emptyHelpContact()]
      );
      setTeams(tmRes.data);
      setPlayers(pRes.data);
      setPayments(payRes.data);
      setAccessError("");
    } catch (err: any) {
      const code = err?.response?.status;
      if (code === 403 || code === 404) {
        setAccessError(
          "You do not have access to this tournament. Organizers can only view and manage their own tournaments and the Demo Tournament."
        );
      } else {
        setAccessError(extractErrorMessage(err, "Could not load tournament workspace."));
      }
      setTournament(null);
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

  const handleSaveTournamentPricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    setPricingError("");
    setPricingNotice("");
    const sp = Number(starPriceInput);
    const gp = Number(goldPriceInput);
    const svp = Number(silverPriceInput);
    const bi = Number(bidIncrementInput);
    if ([sp, gp, svp].some((n) => Number.isNaN(n) || n < 0)) {
      setPricingError("Please enter valid non-negative Star, Gold, and Silver base prices.");
      return;
    }
    if (Number.isNaN(bi) || bi <= 0) {
      setPricingError("Bid increment must be greater than 0.");
      return;
    }
    setPricingSaving(true);
    try {
      const res = await api.patch(`/tournaments/${tournament.id}/settings/`, {
        star_base_price: sp,
        gold_base_price: gp,
        silver_base_price: svp,
        default_base_price: svp,
        min_bid_increment: bi,
      });
      const updatedCount = res.data?.updated_players_count ?? 0;
      setEditingPricing(false);
      setPricingNotice(
        updatedCount > 0
          ? `Category base prices updated (synced to ${updatedCount} un-auctioned players; sold players untouched)!`
          : "Category base prices and bid increment updated!"
      );
      loadAll();
    } catch (err: any) {
      setPricingError(extractErrorMessage(err, "Could not update tournament pricing."));
    } finally {
      setPricingSaving(false);
    }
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
    setPaySaving(true);
    try {
      const fd = new FormData();
      fd.append("payment_phone", payPhone.trim());
      fd.append("payment_upi_id", payUpi.trim());
      fd.append("payment_instructions", payNote.trim());
      fd.append("registration_fee", payFee || "0");
      if (qrFile) fd.append("payment_qr_code", qrFile);
      if (bannerFile) fd.append("banner", await compressImage(bannerFile, 2000, 0.88));
      await api.patch(`/tournaments/${tournament.id}/`, fd);
      setQrFile(null);
      setBannerFile(null);
      setPaySavedMsg("Payment details saved!");
      window.setTimeout(() => setPaySavedMsg(""), 3000);
      loadAll();
    } catch (err: any) {
      alert(extractErrorMessage(err, "Could not save payment details."));
    } finally {
      setPaySaving(false);
    }
  };

  const handleAdminApprove = async () => {
    if (!tournament) return;
    await api.post(`/tournaments/${tournament.id}/approve-tournament/`);
    loadAll();
  };

  const handleUploadTournamentLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !tournament) return;
    setLogoUploading(true);
    setLogoSavedMsg("");
    try {
      const fd = new FormData();
      fd.append("logo", file);
      await api.patch(`/tournaments/${tournament.id}/`, fd);
      setLogoSavedMsg("Tournament logo updated!");
      window.setTimeout(() => setLogoSavedMsg(""), 3000);
      await loadAll();
    } catch (err: any) {
      alert(extractErrorMessage(err, "Could not upload tournament logo."));
    } finally {
      setLogoUploading(false);
    }
  };

  const handleSaveCreatorDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    const helpError = validateHelpContacts(helpContacts);
    if (helpError) {
      alert(helpError);
      return;
    }
    setCreatorSaving(true);
    setCreatorSavedMsg("");
    try {
      await api.patch(`/tournaments/${tournament.id}/`, {
        organizer_name: creatorNameInput.trim(),
        organizer_phone: creatorPhoneInput.trim(),
        help_contacts: cleanHelpContacts(helpContacts),
      });
      setCreatorSavedMsg("Creator & help contact details saved!");
      window.setTimeout(() => setCreatorSavedMsg(""), 3000);
      await loadAll();
    } catch (err: any) {
      alert(extractErrorMessage(err, "Could not save creator details."));
    } finally {
      setCreatorSaving(false);
    }
  };

  const handleResetDemo = async () => {
    if (!tournament || !tournament.is_demo || resettingDemo) return;
    if (
      !window.confirm(
        "Reset your Demo Tournament back to its fresh starting state? All demo sales, purse edits, and squads will be restored to the original starting setup."
      )
    ) {
      return;
    }
    setResettingDemo(true);
    try {
      await api.post(`/auction/${tournament.id}/reset-demo/`);
      await loadAll();
      alert("Demo tournament reset to fresh starting state!");
    } catch (err: any) {
      alert(extractErrorMessage(err, "Could not reset demo tournament."));
    } finally {
      setResettingDemo(false);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-16 text-center text-slate-600">
          Loading tournament workspace...
        </div>
      </MainLayout>
    );
  }

  if (!tournament) {
    return (
      <MainLayout>
        <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-16">
          <div className="surface-card rounded-2xl p-8 max-w-xl mx-auto text-center space-y-4">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Tournament Access Restricted
            </h2>
            <p className="text-sm text-slate-600">
              {accessError || "This tournament could not be found or you do not have permission to manage it."}
            </p>
            <Link
              to={user?.role === "ADMIN" ? "/admin-portal" : "/dashboard"}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl btn-primary text-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Dashboard
            </Link>
          </div>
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
    {
      key: "obs_overlay",
      label: "OBS Studio Live Broadcast Overlay (1920×1080 YouTube Live)",
      path: `/auction/${tournament.id}/live-overlay`,
    },
  ];

  const tabs: Array<{ key: TabKey; label: string; icon: any }> = [
    { key: "OVERVIEW", label: "Overview & Links", icon: LayoutGrid },
    { key: "TEAMS", label: `Teams (${teams.length})`, icon: Shield },
    { key: "PLAYERS", label: `Players (${players.length})`, icon: Users },
    { key: "PAYMENTS", label: `Payments (${payments.length})`, icon: CreditCard },
    { key: "SETTINGS", label: "Auction Settings", icon: Settings },
    { key: "REPORTS", label: "Reports & Export", icon: BarChart3 },
    { key: "USERS", label: "Co-Organizers", icon: UserCog },
  ];

  const sym = tournament.currency_symbol;

  return (
    <MainLayout>
      <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-6 space-y-6">
        <TournamentBanner
          tournament={tournament}
          maxHeightClass="max-h-[45vh]"
          className="rounded-2xl border border-slate-200 bg-white"
        />
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative group shrink-0 flex flex-col items-center">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shadow-sm">
                {resolveMediaUrl(tournament.logo) ? (
                  <img
                    src={resolveMediaUrl(tournament.logo) || ""}
                    alt={tournament.name}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Trophy className="w-8 h-8 text-[#163d8a]" />
                )}
              </div>
              <label
                title="Upload or edit tournament logo"
                className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold text-blue-800 cursor-pointer transition"
              >
                <Pencil className="w-3 h-3" />
                {logoUploading ? "Saving..." : "Edit Logo"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadTournamentLogo}
                  className="hidden"
                />
              </label>
            </div>
            <div className="min-w-0">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 mb-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
              </Link>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 truncate">
                  {tournament.name}
                </h1>
                {tournament.is_demo && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                    Your Personal Demo
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500">
                {tournament.season}
                {tournament.venue || tournament.location
                  ? ` • ${tournament.venue || tournament.location}`
                  : ""}
                {(tournament.creator_name || tournament.organizer_name) && (
                  <>
                    {" • Creator: "}
                    <strong className="text-[#0f2147]">
                      {tournament.creator_name || tournament.organizer_name}
                    </strong>
                    {(tournament.creator_phone || tournament.organizer_phone) && (
                      <span className="font-mono text-blue-800">
                        {" "}
                        ({tournament.creator_phone || tournament.organizer_phone})
                      </span>
                    )}
                  </>
                )}
              </p>
              {logoSavedMsg && (
                <p className="text-xs font-bold text-emerald-700 mt-0.5">{logoSavedMsg}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tournament.is_demo && (
              <button
                type="button"
                disabled={resettingDemo}
                onClick={handleResetDemo}
                className="px-3.5 py-2 rounded-lg btn-gold text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                title="Reset your personal Demo Tournament back to its original fresh starting state"
              >
                <RotateCcw className={`w-4 h-4 ${resettingDemo ? "animate-spin" : ""}`} />
                {resettingDemo ? "Resetting..." : "Reset Demo"}
              </button>
            )}
            {tournament.approval_status === "APPROVED" && (
              <>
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
                  className="px-4 py-2 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5"
                >
                  <Gavel className="w-4 h-4" /> Open Live Auction
                </Link>

                <a
                  href={`/auction/${tournament.id}/display?view=public`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-lg btn-secondary text-sm inline-flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4 text-blue-700" /> Public Screen
                </a>

                {!tournament.is_demo && (
                  <ResetAuctionButton tournament={tournament} players={players} onReset={loadAll} />
                )}
              </>
            )}

            <button
              onClick={handleDeleteTournament}
              title="Delete Tournament"
              className="p-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mandatory Tournament Approval Gate — Locks Registration & Auction Until Approved */}
        {tournament.approval_status !== "APPROVED" ? (
          <div className="surface-gold rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6 text-amber-800" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0f2147]">
                    {tournament.approval_status === "REJECTED"
                      ? "Tournament Rejected"
                      : "Pending Administrator Approval"}
                  </h2>
                  <p className="text-sm font-medium text-[#5c430c] mt-1 max-w-2xl leading-relaxed">
                    {tournament.approval_status === "REJECTED"
                      ? "This tournament was rejected by the platform administrator and cannot open registrations or live auctions."
                      : "Your tournament is awaiting administrator approval. Player registration and auction features will become available after approval."}
                  </p>
                </div>
              </div>
              {user?.role === "ADMIN" && (
                <button
                  onClick={handleAdminApprove}
                  className="px-5 py-2.5 rounded-xl btn-primary text-sm font-bold shrink-0"
                >
                  Approve Tournament Now
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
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
                    ? "bg-blue-700 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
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
            {/* Common Base Price & Bid Increment Control Card */}
            <div className="surface-blue rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-700 flex items-center justify-center">
                    <Coins className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Tournament Pricing (Common Base Price & Bid Increment)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Applies uniformly to all un-auctioned players. Already sold player records are
                      never modified.
                    </p>
                  </div>
                </div>
                {!editingPricing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPricing(true);
                      setPricingNotice("");
                      setPricingError("");
                    }}
                    className="px-4 py-2 rounded-lg btn-primary text-xs inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Base Price & Increment
                  </button>
                )}
              </div>

              {pricingNotice && (
                <div className="p-3 rounded-xl bg-white border border-blue-200 text-sm text-blue-900 font-medium">
                  {pricingNotice}
                </div>
              )}
              {pricingError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  {pricingError}
                </div>
              )}

              {editingPricing ? (
                <form
                  onSubmit={handleSaveTournamentPricing}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end bg-white border border-blue-200 rounded-xl p-4"
                >
                  <div>
                    <label className="field-label">Star Base ({sym})</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={starPriceInput}
                      onChange={(e) => setStarPriceInput(e.target.value.replace(/[^\d]/g, ""))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">Gold Base ({sym})</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={goldPriceInput}
                      onChange={(e) => setGoldPriceInput(e.target.value.replace(/[^\d]/g, ""))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">Silver Base ({sym})</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={silverPriceInput}
                      onChange={(e) => setSilverPriceInput(e.target.value.replace(/[^\d]/g, ""))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">Bid Step ({sym})</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={bidIncrementInput}
                      onChange={(e) => setBidIncrementInput(e.target.value.replace(/[^\d]/g, ""))}
                      className="field-input"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={pricingSaving}
                      className="px-4 py-2.5 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" /> {pricingSaving ? "Saving..." : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPricing(false)}
                      className="px-3 py-2.5 rounded-lg btn-secondary text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-white border border-blue-200">
                    <div className="text-xs font-medium text-slate-600">Star Player Base</div>
                    <div className="font-display text-2xl font-extrabold text-sky-700 mt-0.5">
                      {formatCurrency(tournament.settings?.star_base_price ?? 50000, sym)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-blue-200">
                    <div className="text-xs font-medium text-slate-600">Gold Player Base</div>
                    <div className="font-display text-2xl font-extrabold text-amber-700 mt-0.5">
                      {formatCurrency(tournament.settings?.gold_base_price ?? 25000, sym)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-blue-200">
                    <div className="text-xs font-medium text-slate-600">Silver Player Base</div>
                    <div className="font-display text-2xl font-extrabold text-blue-700 mt-0.5">
                      {formatCurrency(
                        tournament.settings?.silver_base_price ??
                          tournament.settings?.default_base_price,
                        sym
                      )}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-blue-200">
                    <div className="text-xs font-medium text-slate-600">Bid Increment (↑ / ↓)</div>
                    <div className="font-display text-2xl font-extrabold text-slate-900 mt-0.5">
                      +{formatCurrency(tournament.settings?.min_bid_increment, sym)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="surface-card rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Shareable Registration & Auction Links
                </h2>
                <div className="space-y-3">
                  {shareLinks.map((item) => (
                    <div
                      key={item.key}
                      className="p-3.5 rounded-xl surface-muted flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{item.label}</div>
                        <div className="text-xs font-mono text-blue-700 truncate mt-0.5">
                          {window.location.origin}
                          {item.path}
                        </div>
                      </div>
                      <button
                        onClick={() => copyLink(item.key, item.path)}
                        className="px-3 py-1.5 rounded-lg btn-secondary text-xs shrink-0 inline-flex items-center gap-1"
                      >
                        {copiedKey === item.key ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" /> Copied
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
                  <div className="p-4 rounded-xl surface-muted">
                    <div className="text-xs text-slate-500">Approved Teams</div>
                    <div className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                      {tournament.stats.approved_teams}
                    </div>
                    <div className="text-xs text-amber-700 mt-0.5">
                      {tournament.stats.pending_teams} pending approval
                    </div>
                  </div>
                  <div className="p-4 rounded-xl surface-muted">
                    <div className="text-xs text-slate-500">Approved Players</div>
                    <div className="font-display text-2xl font-bold text-blue-700 mt-0.5">
                      {tournament.stats.approved_players}
                    </div>
                    <div className="text-xs text-amber-700 mt-0.5">
                      {tournament.stats.pending_players} pending approval
                    </div>
                  </div>
                  <div className="p-4 rounded-xl surface-muted">
                    <div className="text-xs text-slate-500">Sold / Remaining</div>
                    <div className="font-display text-2xl font-bold text-blue-800 mt-0.5">
                      {tournament.stats.sold_players} / {tournament.stats.upcoming_players}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {tournament.stats.unsold_players} unsold
                    </div>
                  </div>
                  <div className="p-4 rounded-xl surface-muted">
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

            {/* Tournament Logo & Auction Creator Details (Editable) */}
            <form
              onSubmit={handleSaveCreatorDetails}
              className="surface-card rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-blue-700" />
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Tournament Logo, Creator &amp; Help Contacts
                  </h2>
                </div>
                {(creatorSavedMsg || logoSavedMsg) && (
                  <span className="text-sm font-semibold text-emerald-700">
                    {creatorSavedMsg || logoSavedMsg}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-center">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-28 h-28 rounded-2xl bg-white p-2 flex items-center justify-center overflow-hidden border-2 border-amber-400 shadow-xs">
                    {resolveMediaUrl(tournament.logo) ? (
                      <img
                        src={resolveMediaUrl(tournament.logo) || ""}
                        alt={tournament.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Trophy className="w-10 h-10 text-[#163d8a]" />
                    )}
                  </div>
                  <label className="px-3 py-1.5 rounded-lg surface-blue hover:bg-blue-100 text-xs font-bold text-blue-900 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    {logoUploading ? "Uploading..." : "Edit Tournament Logo"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadTournamentLogo}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="field-label">Auction Tournament Creator Name</label>
                    <input
                      type="text"
                      value={creatorNameInput}
                      onChange={(e) => setCreatorNameInput(e.target.value)}
                      placeholder="Organizer / Creator full name"
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">Creator Phone Number</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={creatorPhoneInput}
                      onChange={(e) =>
                        setCreatorPhoneInput(e.target.value.replace(/[^\d+ -]/g, ""))
                      }
                      placeholder="10-digit phone number"
                      className="field-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="field-label">
                      Help Contact Numbers <span className="text-red-600 font-bold">*</span>
                    </label>
                    <p className="text-[11px] text-slate-600 mb-2">
                      Shown to players and teams on the registration pages. At least one is required.
                    </p>
                    <HelpContactsEditor value={helpContacts} onChange={setHelpContacts} />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={creatorSaving}
                      className="px-5 py-2.5 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      {creatorSaving ? "Saving..." : "Save Creator & Help Contacts"}
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {/* Direct Payment Number & QR Code Card */}
            <form
              onSubmit={handleSavePaymentDetails}
              className="surface-card rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-blue-700" />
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
                  <div className="w-36 h-36 rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden border border-slate-300">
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
                  <label className="px-3 py-1.5 rounded-lg surface-gold hover:bg-amber-100 text-xs font-semibold text-amber-900 cursor-pointer inline-flex items-center gap-1.5">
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
                    <label className="field-label">
                      Player Registration Fee ({tournament.currency_symbol})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={payFee}
                      onChange={(e) => setPayFee(e.target.value.replace(/[^\d]/g, ""))}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">Tournament Banner</label>
                    <div className="flex items-center gap-2">
                      {tournament.banner && (
                        <img
                          src={resolveMediaUrl(tournament.banner) || ""}
                          alt="Banner"
                          className="h-10 w-20 rounded object-contain bg-white border border-slate-300"
                        />
                      )}
                      <label className="px-3 py-2 rounded-lg surface-blue hover:bg-blue-100 text-xs font-semibold text-blue-800 cursor-pointer inline-flex items-center gap-1.5 min-w-0">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {bannerFile ? bannerFile.name : tournament.banner ? "Change Banner" : "Upload Banner"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Payment Phone (GPay / PhonePe / Paytm)</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={payPhone}
                      onChange={(e) => setPayPhone(e.target.value.replace(/[^\d+ ]/g, ""))}
                      placeholder="10-digit payment number"
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">UPI ID</label>
                    <input
                      value={payUpi}
                      onChange={(e) => setPayUpi(e.target.value)}
                      placeholder="yourname@ybl"
                      className="field-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="field-label">Payment Instructions (Optional)</label>
                    <input
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Scan the PhonePe QR, pay the fee, and upload the payment screenshot."
                      className="field-input"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={paySaving}
                      className="px-5 py-2.5 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" /> {paySaving ? "Saving..." : "Save Payment Details"}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        )}

        {tab === "TEAMS" && (
          <TeamsManagerTab
            tournament={tournament}
            teams={teams}
            players={players}
            onRefresh={loadAll}
          />
        )}
        {tab === "PLAYERS" && (
          <PlayersManagerTab
            tournament={tournament}
            players={players}
            teams={teams}
            onRefresh={loadAll}
          />
        )}
        {tab === "PAYMENTS" && (
          <PaymentsManagerTab tournament={tournament} payments={payments} onRefresh={loadAll} />
        )}
        {tab === "SETTINGS" && (
          <AuctionSettingsTab tournament={tournament} onRefresh={loadAll} />
        )}
        {tab === "REPORTS" && <ReportsTab tournament={tournament} />}
        {tab === "USERS" && <UsersOperatorsTab tournament={tournament} />}
          </>
        )}
      </div>
    </MainLayout>
  );
};
