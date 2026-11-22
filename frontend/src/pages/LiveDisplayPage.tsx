import React, { useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import stadiumBg from "../assets/stadium-arena-bg.jpg";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { TournamentHeader } from "../components/broadcast/TournamentHeader";
import { PlayerDetailsPanel } from "../components/broadcast/PlayerDetailsPanel";
import { PlayerSpotlight } from "../components/broadcast/PlayerSpotlight";
import { BiddingTeamPanel } from "../components/broadcast/BiddingTeamPanel";
import { CurrentBidDisplay } from "../components/broadcast/CurrentBidDisplay";
import { TeamBudgetStrip } from "../components/broadcast/TeamBudgetStrip";
import { SoldOverlay } from "../components/broadcast/SoldOverlay";
import { UnsoldOverlay } from "../components/broadcast/UnsoldOverlay";

export const LiveDisplayPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const [searchParams] = useSearchParams();
  const { state, connected, loading, error, liveTimer } = useAuctionSocket(tournamentId);

  // Double-click anywhere on the LED display to toggle browser fullscreen (zero visible admin buttons!)
  useEffect(() => {
    if (searchParams.get("fullscreen") === "1" && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {
        // Browser may require user gesture for fullscreen
      });
    }
  }, [searchParams]);

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  if (loading && !state) {
    return (
      <div className="h-screen w-screen bg-[#030a1c] flex flex-col items-center justify-center text-white">
        <div className="w-16 h-16 rounded-full border-4 border-cyan-400/30 border-t-cyan-400 animate-spin" />
        <p className="mt-4 font-display text-lg uppercase tracking-[0.25em] text-cyan-300">
          Connecting to Live Broadcast Feed...
        </p>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="h-screen w-screen bg-[#030a1c] flex flex-col items-center justify-center text-white p-8 text-center">
        <h1 className="font-display text-3xl font-bold text-red-400 uppercase tracking-wider">
          Broadcast Signal Unavailable
        </h1>
        <p className="mt-2 text-blue-200/80">{error || "Tournament not found."}</p>
      </div>
    );
  }

  const { tournament, settings, session, current_player, highest_bidder } = state;
  const showSold = session.last_action_type === "SOLD" && !current_player;
  const showUnsold = session.last_action_type === "UNSOLD" && !current_player;

  return (
    <div
      onDoubleClick={handleToggleFullscreen}
      className="relative h-screen w-screen overflow-hidden flex flex-col justify-between bg-[#020818] text-white select-none"
    >
      {/* Locally Stored Futuristic Stadium Arena Background */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat scale-[1.02]"
        style={{ backgroundImage: `url(${stadiumBg})` }}
      />

      {/* Atmospheric Contrast Vignettes & Animated Stadium Light Beams */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020817]/80 via-[#03102d]/35 to-[#020817]/92" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#020817]/75 via-transparent to-[#020817]/75" />
      <div className="pointer-events-none absolute -top-24 left-[12%] w-64 h-[75vh] bg-gradient-to-b from-cyan-400/25 via-blue-500/5 to-transparent blur-3xl origin-top animate-beam-left" />
      <div className="pointer-events-none absolute -top-24 right-[12%] w-64 h-[75vh] bg-gradient-to-b from-cyan-400/25 via-blue-500/5 to-transparent blur-3xl origin-top animate-beam-right" />

      {/* TOP HEADER */}
      <TournamentHeader state={state} connected={connected} />

      {/* MAIN 3-COLUMN ARENA STAGE: Left Player Details | Center Player Spotlight | Right Bidding Team */}
      <main className="relative z-10 flex-1 grid grid-cols-12 gap-3 xl:gap-5 px-3 xl:px-6 py-2 xl:py-3 min-h-0 items-stretch overflow-hidden">
        {/* Left Panel — Player Details */}
        <section className="col-span-3 min-w-0 min-h-0 flex flex-col">
          <PlayerDetailsPanel
            player={current_player}
            currencySymbol={tournament.currency_symbol}
          />
        </section>

        {/* Center — Player Spotlight + Bottom Center Current Bid */}
        <section className="col-span-6 min-w-0 min-h-0 flex flex-col justify-between overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <PlayerSpotlight
              player={current_player}
              tournamentName={tournament.name}
            />
          </div>
          <div className="pt-1 pb-0.5 shrink-0">
            <CurrentBidDisplay
              currentBid={session.current_bid}
              basePrice={current_player?.base_price ?? settings.default_base_price}
              latestIncrement={session.current_bid_increment}
              currencySymbol={tournament.currency_symbol}
              hasBidder={Boolean(highest_bidder)}
            />
          </div>
        </section>

        {/* Right Panel — Current Bidding Team */}
        <section className="col-span-3 min-w-0 min-h-0 flex flex-col">
          <BiddingTeamPanel
            highestBidder={highest_bidder}
            currentBid={session.current_bid}
            basePrice={current_player?.base_price ?? settings.default_base_price}
            currencySymbol={tournament.currency_symbol}
            timerSeconds={liveTimer}
            maxTimerSeconds={settings.countdown_seconds}
            timerRunning={session.timer_running}
          />
        </section>
      </main>

      {/* BOTTOM STRIP — Teams Budget, Squad Count, Last Sold & Upcoming */}
      <TeamBudgetStrip state={state} />

      {/* CINEMATIC SOLD / UNSOLD BROADCAST OVERLAYS */}
      <AnimatePresence>
        {showSold && (
          <SoldOverlay
            key="sold-overlay"
            payload={session.last_action_payload}
            currencySymbol={tournament.currency_symbol}
          />
        )}
        {showUnsold && (
          <UnsoldOverlay
            key="unsold-overlay"
            payload={session.last_action_payload}
            currencySymbol={tournament.currency_symbol}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
