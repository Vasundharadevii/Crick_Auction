import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Radio,
  Wifi,
  WifiOff,
  History,
  CheckCircle2,
  AlertCircle,
  Gavel,
  Sparkles,
} from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { Player, PlayerCategory } from "../types";
import { PlayerQueuePanel } from "../components/operator/PlayerQueuePanel";
import { TeamBidCard } from "../components/operator/TeamBidCard";
import { OperatorControlsBar } from "../components/operator/OperatorControlsBar";
import { AuctionTimer } from "../components/broadcast/AuctionTimer";
import { ConfirmModal } from "../components/ConfirmModal";

export const OperatorConsolePage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { state, setState, connected, loading, error, liveTimer, refreshState } =
    useAuctionSocket(tournamentId);

  const [players, setPlayers] = useState<Player[]>([]);
  const [categories, setCategories] = useState<PlayerCategory[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [customBidTeamId, setCustomBidTeamId] = useState<string>("");
  const [customBidAmount, setCustomBidAmount] = useState<string>("");
  const [bidStep, setBidStep] = useState<number>(5000);
  const [exactBidInput, setExactBidInput] = useState<string>("");
  const [nextMode, setNextMode] = useState<string>("");

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "gold" | "primary";
    action: () => Promise<void>;
  } | null>(null);

  const fetchRoster = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const [pRes, cRes] = await Promise.all([
        api.get<Player[]>(`/players/?tournament=${tournamentId}`),
        api.get<PlayerCategory[]>(`/categories/?tournament=${tournamentId}`),
      ]);
      setPlayers(pRes.data);
      setCategories(cRes.data);
    } catch {
      // handled via main state error
    }
  }, [tournamentId]);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster, state?.session.updated_at]);

  const showNotice = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const runAction = async (endpoint: string, payload: Record<string, any> = {}, okMsg?: string) => {
    if (!tournamentId) return;
    setBusy(true);
    try {
      const res = await api.post(`/auction/${tournamentId}/${endpoint}/`, payload);
      setState(res.data);
      await fetchRoster();
      if (okMsg) showNotice("ok", okMsg);
    } catch (err: any) {
      showNotice("err", extractErrorMessage(err, "Action failed."));
    } finally {
      setBusy(false);
    }
  };

  if (!authLoading && (!user || !["ADMIN", "ORGANIZER", "OPERATOR"].includes(user.role))) {
    return (
      <div className="min-h-screen bg-[#030a1c] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="glass-card rounded-2xl p-8 max-w-md w-full">
          <AlertCircle className="w-12 h-12 text-amber-400 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold">Operator Access Required</h1>
          <p className="text-sm text-blue-200/80 mt-2">
            Please sign in with an Organizer or Auction Operator account to control this live
            auction.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => navigate("/login")}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm"
            >
              Sign In
            </button>
            <Link
              to={`/auction/${tournamentId}/display`}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium"
            >
              Open Public Display
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading && !state) {
    return (
      <div className="min-h-screen bg-[#030a1c] flex items-center justify-center text-cyan-300 font-display text-xl">
        Loading Operator Console...
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="min-h-screen bg-[#030a1c] flex flex-col items-center justify-center text-white p-6">
        <p className="text-red-400 font-semibold">{error || "Could not load tournament."}</p>
        <button
          onClick={() => refreshState()}
          className="mt-4 px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const { tournament, session, current_player, highest_bidder, teams, counts } = state;
  const sym = tournament.currency_symbol;
  const photoUrl = resolveMediaUrl(current_player?.photo);

  // Flexible bid calculation: if exactBidInput is typed, use that; otherwise use base price (first bid) or current_bid + flexible bidStep
  const computedTargetBid = (() => {
    if (!current_player) return 0;
    const parsedExact = Number(exactBidInput);
    if (exactBidInput.trim() !== "" && !Number.isNaN(parsedExact) && parsedExact > 0) {
      return parsedExact;
    }
    if (!highest_bidder || session.current_bid <= 0) {
      return current_player.base_price;
    }
    return session.current_bid + bidStep;
  })();

  const handleCustomBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customBidTeamId || !customBidAmount) return;
    await runAction(
      "bid",
      { team_id: Number(customBidTeamId), amount: Number(customBidAmount) },
      "Custom bid accepted & broadcasted!"
    );
    setCustomBidAmount("");
  };

  const openDisplay = (fullscreen: boolean) => {
    const url = `/auction/${tournament.id}/display${fullscreen ? "?fullscreen=1" : ""}`;
    window.open(url, `cricbid_display_${tournament.id}`, "noopener,noreferrer");
  };

  return (
    <div className="min-h-screen lg:h-screen bg-[#030a1c] text-white flex flex-col overflow-x-hidden lg:overflow-hidden">
      {/* Top Operator Bar */}
      <header className="px-4 py-2.5 bg-[#05102b] border-b border-cyan-400/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/dashboard/tournaments/${tournament.id}`}
            className="p-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition"
            title="Back to Tournament Management"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-wide text-white">
                {tournament.name}
              </h1>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase flex items-center gap-1 ${
                  session.status === "LIVE"
                    ? "bg-red-500/25 text-red-300 border border-red-500/50"
                    : "bg-slate-700 text-slate-200"
                }`}
              >
                <Radio className="w-3 h-3" /> {session.status}
              </span>
              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-cyan-300 text-[10px] font-bold">
                Round {session.current_round}
              </span>
            </div>
            <div className="text-[11px] text-blue-200/75">
              Operator Control Console • Sold: {counts.sold_count} • Unsold: {counts.unsold_count} •
              Remaining: {counts.remaining_count}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {feedback && (
            <div
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
                feedback.type === "ok"
                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                  : "bg-red-500/20 border-red-400/50 text-red-200"
              }`}
            >
              {feedback.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
              {feedback.text}
            </div>
          )}

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              connected
                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                : "bg-amber-500/15 border-amber-400/40 text-amber-300"
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {connected ? "Real-Time Sync ON" : "Reconnecting..."}
          </div>
        </div>
      </header>

      {/* Main 3-Column Operator Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-0">
        {/* LEFT COLUMN — Player Queue */}
        <div className="lg:col-span-3 min-h-[380px] lg:min-h-0">
          <PlayerQueuePanel
            players={players}
            categories={categories}
            currentPlayerId={current_player?.id ?? null}
            currencySymbol={sym}
            onSelectPlayer={(pid) =>
              runAction("select-player", { player_id: pid }, "Player brought onto stage!")
            }
            onReauctionPlayer={(pid) =>
              runAction("reauction", { player_id: pid }, "Player moved back to queue!")
            }
            busy={busy}
          />
        </div>

        {/* CENTER COLUMN — Active Player Block, Bid Status, Custom Bid & Live Event Log */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          {/* Active Player Card */}
          <div className="glass-card rounded-2xl p-4 border-cyan-400/35">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-cyan-400/15">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                  On The Block
                </span>
                <select
                  value={nextMode}
                  onChange={(e) => setNextMode(e.target.value)}
                  className="px-2 py-0.5 rounded bg-[#040c22] border border-cyan-400/25 text-[11px] text-blue-100"
                  title="Player selection order for Next Player button"
                >
                  <option value="">Default Order ({state.settings.auction_mode})</option>
                  <option value="LIVE_OPERATOR">Sequential</option>
                  <option value="CATEGORY_WISE">Category-Wise</option>
                  <option value="RANDOM">Random</option>
                </select>
              </div>
              <AuctionTimer
                seconds={liveTimer}
                maxSeconds={state.settings.countdown_seconds}
                running={session.timer_running}
                compact
              />
            </div>

            {current_player ? (
              <div className="mt-3">
                <div className="flex items-center gap-4">
                  <div className="w-24 h-28 rounded-xl overflow-hidden bg-[#040d24] border-2 border-cyan-400/50 shrink-0">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={current_player.full_name}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-display text-3xl font-bold text-cyan-300">
                        {current_player.full_name[0]}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                        {current_player.player_code}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-200 text-[10px] font-bold">
                        {current_player.category_name}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white truncate mt-1">
                      {current_player.full_name}
                    </h2>
                    <div className="text-xs text-blue-200/80">
                      {current_player.role_display} • Age {current_player.age} •{" "}
                      {current_player.city || "India"}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">
                      {current_player.batting_style_display} • {current_player.bowling_style_display}
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-cyan-200">
                      <span>Mat: <b>{current_player.matches}</b></span>
                      <span>Runs: <b>{current_player.runs}</b></span>
                      <span>Wkts: <b>{current_player.wickets}</b></span>
                    </div>
                  </div>
                </div>

                {/* Big Current Bid Box */}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#040d24] border border-blue-400/20 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Base Price
                    </div>
                    <div className="font-display text-xl font-bold text-blue-100">
                      {formatCurrency(current_player.base_price, sym)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/25 border border-cyan-400/50 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">
                      {highest_bidder ? "Current Bid" : "Next Bid"}
                    </div>
                    <div className="font-display text-2xl font-black text-white">
                      {formatCurrency(
                        highest_bidder ? session.current_bid : current_player.base_price,
                        sym
                      )}
                    </div>
                    <div className="text-[11px] text-cyan-200 truncate">
                      {highest_bidder ? `Leader: ${highest_bidder.team_name}` : "No bids yet"}
                    </div>
                  </div>
                </div>

                {/* Optional Custom Bid Amount Input (Any Amount Allowed) */}
                <form onSubmit={handleCustomBid} className="mt-3 flex items-center gap-2">
                  <select
                    value={customBidTeamId}
                    onChange={(e) => setCustomBidTeamId(e.target.value)}
                    className="flex-1 px-2.5 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-xs text-white"
                  >
                    <option value="">Any Exact Bid — Select Team</option>
                    {teams.map((t) => (
                      <option key={t.team_id} value={t.team_id} disabled={highest_bidder?.team_id === t.team_id}>
                        {t.team_name} (Max {formatCurrency(t.max_bid_allowed, sym)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={highest_bidder ? session.current_bid + 1 : current_player.base_price}
                    step={1}
                    value={customBidAmount}
                    onChange={(e) => setCustomBidAmount(e.target.value)}
                    placeholder={`Any > ${highest_bidder ? session.current_bid : current_player.base_price}`}
                    className="w-36 px-2.5 py-2 rounded-lg bg-[#040c22] border border-cyan-400/25 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy || !customBidTeamId || !customBidAmount}
                    className="px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Gavel className="w-3.5 h-3.5" /> Bid
                  </button>
                </form>
              </div>
            ) : (
              <div className="py-8 text-center">
                <Sparkles className="w-10 h-10 text-cyan-400 mx-auto mb-2" />
                <div className="font-display text-lg font-bold text-white">
                  {session.last_action_type === "SOLD"
                    ? "Last Player SOLD!"
                    : session.last_action_type === "UNSOLD"
                    ? "Last Player UNSOLD"
                    : "No Player Selected"}
                </div>
                <p className="text-xs text-blue-200/75 mt-1">
                  Click <strong>NEXT PLAYER</strong> below or choose a player from the queue on the
                  left.
                </p>
                {(session.last_action_type === "SOLD" || session.last_action_type === "UNSOLD") && (
                  <button
                    onClick={() => runAction("clear-overlay", {}, "Display overlay dismissed.")}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-200 border border-cyan-400/30"
                  >
                    Dismiss Display Overlay
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Live Auction Event Audit Feed */}
          <div className="glass-card rounded-2xl p-3 flex-1 min-h-[160px] flex flex-col overflow-hidden">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-300 pb-2 border-b border-cyan-400/15">
              <History className="w-3.5 h-3.5" /> Live Action Log
            </div>
            <div className="flex-1 overflow-y-auto mt-2 space-y-1.5 pr-1">
              {state.recent_events.map((ev) => (
                <div
                  key={ev.id}
                  className="text-[11px] bg-[#040d24]/80 border border-blue-400/10 rounded-lg px-2.5 py-1.5 flex items-start justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-cyan-300 mr-1.5">[{ev.event_type}]</span>
                    <span className="text-blue-100">{ev.note}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN — Teams with Automatic Max Bid Calculator & Flexible Bid Increments */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-3 flex flex-col min-h-[380px] lg:min-h-0 overflow-hidden">
          <div className="pb-2.5 border-b border-cyan-400/20 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-widest text-cyan-300">
                  Participating Teams & Flexible Bidding
                </h3>
                <p className="text-[11px] text-slate-400">
                  Choose any increment or type any exact amount — click a team to bid
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 text-xs font-bold text-cyan-200">
                {teams.length} Teams
              </span>
            </div>

            {/* Flexible Bid Increment Selector + Direct Exact Bid Box */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[1000, 2000, 5000, 10000, 25000].map((inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => {
                    setBidStep(inc);
                    setExactBidInput("");
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                    exactBidInput === "" && bidStep === inc
                      ? "bg-cyan-500 text-slate-950 border-cyan-300"
                      : "bg-[#040c22] text-cyan-200 border-cyan-400/25 hover:border-cyan-400"
                  }`}
                >
                  +{formatCurrency(inc, sym)}
                </button>
              ))}
              <input
                type="number"
                step={1}
                min={1}
                value={exactBidInput}
                onChange={(e) => setExactBidInput(e.target.value)}
                placeholder="Or exact ₹ amount..."
                className="flex-1 min-w-[130px] px-2.5 py-1 rounded-lg bg-[#040c22] border border-amber-400/45 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto mt-2.5 space-y-2 pr-1">
            {teams.map((t) => (
              <TeamBidCard
                key={t.team_id}
                team={t}
                isLeading={highest_bidder?.team_id === t.team_id}
                currencySymbol={sym}
                hasCurrentPlayer={Boolean(current_player)}
                busy={busy}
                targetBidAmount={computedTargetBid}
                onBid={(teamId, amount) => {
                  setExactBidInput("");
                  runAction(
                    "bid",
                    { team_id: teamId, amount },
                    `Bid ${formatCurrency(amount, sym)} accepted for ${t.team_name}!`
                  );
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM CONTROL BAR */}
      <div className="px-3 pb-3">
        <OperatorControlsBar
          state={state}
          busy={busy}
          onStartAuction={() => runAction("start", {}, "Auction is now LIVE!")}
          onNextPlayer={() =>
            runAction(
              "next-player",
              nextMode ? { mode: nextMode } : {},
              "Next player brought onto stage!"
            )
          }
          onAdjustBid={(dir) => runAction("adjust-bid", { direction: dir, step: bidStep })}
          onTimer={(action) => runAction("timer", { action })}
          onSold={() => {
            if (!current_player || !highest_bidder) return;
            setConfirmState({
              open: true,
              title: "Confirm SOLD Hammer",
              message: `Sell ${current_player.full_name} to ${highest_bidder.team_name} for ${formatCurrency(
                session.current_bid,
                sym
              )}? Team purse and squad count will update immediately.`,
              confirmLabel: "Confirm SOLD",
              variant: "gold",
              action: async () => {
                setConfirmState(null);
                await runAction("sold", {}, `SOLD! ${current_player.full_name} -> ${highest_bidder.team_name}`);
              },
            });
          }}
          onUnsold={() => {
            if (!current_player) return;
            setConfirmState({
              open: true,
              title: "Mark Player UNSOLD",
              message: `Mark ${current_player.full_name} as UNSOLD? They will be saved to the unsold pool.`,
              confirmLabel: "Mark Unsold",
              variant: "danger",
              action: async () => {
                setConfirmState(null);
                await runAction("unsold", {}, `${current_player.full_name} marked UNSOLD.`);
              },
            });
          }}
          onSkip={() => runAction("skip", {}, "Player skipped for later.")}
          onReauctionAll={() =>
            setConfirmState({
              open: true,
              title: "Re-Auction All Unsold Players",
              message: `Move all ${counts.unsold_count} unsold players back into the active queue and advance to Round ${
                session.current_round + 1
              }?`,
              confirmLabel: "Start Re-Auction Round",
              variant: "primary",
              action: async () => {
                setConfirmState(null);
                await runAction("reauction", {}, "Unsold players restored to queue!");
              },
            })
          }
          onUndo={() =>
            setConfirmState({
              open: true,
              title: "Undo Last Auction Action",
              message:
                "Revert the most recent bid (or reverse the most recent SOLD/UNSOLD transaction and restore team purse)?",
              confirmLabel: "Undo Action",
              variant: "danger",
              action: async () => {
                setConfirmState(null);
                await runAction("undo", {}, "Last action undone cleanly.");
              },
            })
          }
          onEndAuction={() =>
            setConfirmState({
              open: true,
              title: "End & Finalize Auction",
              message:
                "Mark this tournament auction as COMPLETED? Final squads and reports will remain accessible.",
              confirmLabel: "End Auction",
              variant: "danger",
              action: async () => {
                setConfirmState(null);
                await runAction("end", {}, "Auction finalized and marked COMPLETED.");
              },
            })
          }
          onOpenDisplay={openDisplay}
        />
      </div>

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ""}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        onConfirm={() => confirmState?.action()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
