import React from "react";
import { CRICKET_TEAM_FALLBACK, resolveMediaUrl } from "../../services/api";
import { AuctionState, TeamAuctionState } from "../../types";

interface TopLogoBarProps {
  teams: TeamAuctionState[];
  compact?: boolean;
}

/**
 * Top Team Logo Scrolling Bar (YouTube Live / Broadcast Display)
 * Displays ONLY participating team logos scrolling smoothly in a seamless infinite loop.
 */
export const TopTeamLogoBar: React.FC<TopLogoBarProps> = ({ teams, compact = false }) => {
  if (!teams || teams.length === 0) return null;

  // Repeat items enough times inside a half-track so even 2-4 teams fill 1920px smoothly with zero gaps
  const repeatFactor = teams.length >= 8 ? 2 : teams.length >= 4 ? 3 : 5;
  const halfTrack: TeamAuctionState[] = [];
  for (let i = 0; i < repeatFactor; i += 1) {
    halfTrack.push(...teams);
  }
  const fullTrack = [...halfTrack, ...halfTrack];
  const durationSec = Math.max(18, halfTrack.length * 2.6);

  return (
    <div
      data-testid="top-team-logo-bar"
      style={{
        background:
          "linear-gradient(90deg, rgba(6, 18, 48, 0.94) 0%, rgba(12, 33, 84, 0.92) 50%, rgba(6, 18, 48, 0.94) 100%)",
      }}
      className={`w-full border-b-2 border-[#e5b732]/85 shadow-[0_8px_24px_rgba(2,8,24,0.55)] ${
        compact ? "h-[54px] py-1.5" : "h-[56px] py-1.5 rounded-b-2xl"
      } flex items-center overflow-hidden`}
    >
      <div className="arena-marquee-viewport h-full flex items-center">
        <div
          className="arena-marquee-track"
          style={{ ["--marquee-duration" as any]: `${durationSec}s` }}
        >
          {fullTrack.map((t, idx) => {
            const logoUrl = resolveMediaUrl(t.logo) || CRICKET_TEAM_FALLBACK;
            return (
              <div
                key={`${t.team_id}-${idx}`}
                className={`shrink-0 flex items-center justify-center ${
                  compact ? "mx-4" : "mx-5"
                }`}
              >
                <div
                  className={`${
                    compact ? "w-10 h-10 p-0.5" : "w-[42px] h-[42px] p-0.5"
                  } rounded-full bg-white border-2 border-[#f2c43c] shadow-[0_4px_14px_rgba(2,8,24,0.5)] flex items-center justify-center overflow-hidden`}
                >
                  <img
                    src={logoUrl}
                    alt=""
                    aria-label={t.team_name}
                    className="w-full h-full object-contain rounded-full"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== CRICKET_TEAM_FALLBACK) {
                        img.src = CRICKET_TEAM_FALLBACK;
                      }
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface BottomSoldTickerProps {
  soldPlayers: NonNullable<AuctionState["sold_players_ticker"]>;
  tournamentName: string;
  compact?: boolean;
}

/**
 * Bottom Sold Player Scrolling Footer (YouTube Live / Broadcast Display)
 * Scrolls right-to-left continuously showing every sold player in "Player Name (Team Name)" format.
 */
export const BottomSoldPlayerTicker: React.FC<BottomSoldTickerProps> = ({
  soldPlayers,
  tournamentName,
  compact = false,
}) => {
  const hasSales = soldPlayers && soldPlayers.length > 0;
  const entries: Array<{ key: string; text: string; teamName: string; logo: string | null }> =
    hasSales
      ? soldPlayers.map((sp) => ({
          key: String(sp.id),
          text: `${sp.full_name} (${sp.team_short_name || sp.team_name})`,
          teamName: sp.team_name,
          logo: resolveMediaUrl(sp.team_logo) || CRICKET_TEAM_FALLBACK,
        }))
      : [
          {
            key: "standby-1",
            text: `${tournamentName} • Live Cricket Auction`,
            teamName: "",
            logo: null,
          },
          {
            key: "standby-2",
            text: "Sold players will scroll here automatically",
            teamName: "",
            logo: null,
          },
        ];

  const repeatFactor = entries.length >= 8 ? 1 : entries.length >= 4 ? 2 : 4;
  const halfTrack: typeof entries = [];
  for (let i = 0; i < repeatFactor; i += 1) {
    halfTrack.push(...entries);
  }
  const fullTrack = [...halfTrack, ...halfTrack];
  const durationSec = Math.max(22, halfTrack.length * 4.2);

  return (
    <div
      data-testid="bottom-sold-ticker"
      style={{
        background:
          "linear-gradient(90deg, rgba(5, 15, 42, 0.97) 0%, rgba(11, 31, 78, 0.96) 50%, rgba(5, 15, 42, 0.97) 100%)",
      }}
      className={`w-full border-t-2 border-[#e5b732] shadow-[0_-8px_24px_rgba(2,8,24,0.65)] ${
        compact ? "h-[40px]" : "h-[40px] rounded-t-xl"
      } flex items-center overflow-hidden`}
    >
      {/* Left Fixed Broadcast Tag */}
      <div
        className={`shrink-0 h-full flex items-center gap-2 bg-gradient-to-r from-[#c88f12] via-[#f0c43d] to-[#d89e18] text-[#071330] font-display font-black uppercase tracking-[0.16em] ${
          compact ? "px-3 text-[11px]" : "px-4 text-[13px]"
        } shadow-md z-10`}
      >
        <span className="w-2 h-2 rounded-full bg-emerald-700 animate-pulse" />
        SOLD PLAYERS
      </div>

      {/* Seamless Right-to-Left Marquee */}
      <div className="arena-marquee-viewport flex-1 h-full flex items-center">
        <div
          className="arena-marquee-track"
          style={{ ["--marquee-duration" as any]: `${durationSec}s` }}
        >
          {fullTrack.map((item, idx) => (
            <div
              key={`${item.key}-${idx}`}
              className={`shrink-0 inline-flex items-center ${
                compact ? "gap-2 mx-4 text-xs" : "gap-2 mx-5 text-[16px]"
              } font-display font-bold text-white tracking-wide`}
            >
              {item.logo && (
                <img
                  src={item.logo}
                  alt=""
                  className={`${
                    compact ? "w-5 h-5" : "w-6 h-6"
                  } rounded-full bg-white p-0.5 object-contain border border-[#f2c43c]/80 shrink-0`}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== CRICKET_TEAM_FALLBACK) {
                      img.src = CRICKET_TEAM_FALLBACK;
                    }
                  }}
                />
              )}
              <span className="whitespace-nowrap">{item.text}</span>
              <span className="text-[#f4ca44] ml-3 opacity-80">◆</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
