import React, { useEffect, useState } from "react";
import {
  CRICKET_PLAYER_FALLBACK,
  formatCurrency,
  formatPlayerSerial,
  resolveMediaUrl,
} from "../../services/api";

export const PLAYER_GRID_CLASS = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4";

export interface PlayerCardData {
  id: number;
  player_code?: string;
  full_name: string;
  photo?: string | null;
  role_display?: string;
  role?: string;
  batting_style_display?: string;
  category_tier?: string;
  base_price?: number;
  sold_price?: number | null;
  sold_to_team_name?: string | null;
  sold_to_team_short_name?: string | null;
  auction_status?: string;
  registration_status?: string;
  payment_status?: string | null;
  is_pre_purchased?: boolean;
  age?: number | null;
  city?: string;
  phone?: string;
  tshirt_size?: string;
  jersey_number?: string;
}

interface PlayerCardProps {
  player: PlayerCardData;
  currencySymbol?: string;
  theme?: "dark" | "light";
  highlighted?: boolean;
  showSerial?: boolean;
  showCategory?: boolean;
  showRole?: boolean;
  showBasePrice?: boolean;
  showMeta?: boolean;
  showSalePriceInFooter?: boolean;
  onPhotoClick?: (photoUrl: string, title: string) => void;
  extraBody?: React.ReactNode;
  actions?: React.ReactNode;
}

const SafeCardImage: React.FC<{
  src: string | null;
  alt: string;
  className?: string;
}> = ({ src, alt, className }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  return (
    <img
      src={!src || failed ? CRICKET_PLAYER_FALLBACK : src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
};

const TIER_STYLES_DARK: Record<string, { short: string; cls: string }> = {
  STAR: { short: "STAR", cls: "bg-amber-400/25 text-amber-200 border border-amber-300/60" },
  GOLD: { short: "GOLD", cls: "bg-yellow-400/20 text-yellow-200 border border-yellow-300/50" },
  SILVER: { short: "SILVER", cls: "bg-blue-400/20 text-blue-100 border border-blue-300/45" },
};

const TIER_STYLES_LIGHT: Record<string, { short: string; cls: string }> = {
  STAR: { short: "STAR", cls: "bg-sky-50/95 text-sky-900 border border-sky-300" },
  GOLD: { short: "GOLD", cls: "bg-amber-50/95 text-amber-900 border border-amber-300" },
  SILVER: { short: "SILVER", cls: "bg-slate-100/95 text-slate-700 border border-slate-300" },
};

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  currencySymbol = "₹",
  theme = "light",
  highlighted = false,
  showSerial = true,
  showCategory = true,
  showRole = true,
  showBasePrice = true,
  showMeta = false,
  showSalePriceInFooter = true,
  onPhotoClick,
  extraBody,
  actions,
}) => {
  const isDark = theme === "dark";
  const serial = formatPlayerSerial(player.player_code, player.id);
  const photoUrl = resolveMediaUrl(player.photo);
  const tierKey = (player.category_tier || "SILVER").toUpperCase();
  const tierInfo = isDark
    ? TIER_STYLES_DARK[tierKey] || TIER_STYLES_DARK.SILVER
    : TIER_STYLES_LIGHT[tierKey] || TIER_STYLES_LIGHT.SILVER;

  const auctionStatus = (player.auction_status || "UPCOMING").toUpperCase();
  const statusLabel = player.is_pre_purchased
    ? "PRE-PURCHASED"
    : auctionStatus === "SOLD"
    ? "SOLD"
    : auctionStatus === "UNSOLD"
    ? "UNSOLD"
    : auctionStatus === "ON_BLOCK"
    ? "ON BLOCK"
    : "AVAILABLE";

  const statusPillClass = isDark
    ? player.is_pre_purchased
      ? "bg-amber-500/20 text-amber-200 border-amber-400/50"
      : auctionStatus === "SOLD"
      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/45"
      : auctionStatus === "UNSOLD"
      ? "bg-rose-500/20 text-rose-200 border-rose-400/45"
      : auctionStatus === "ON_BLOCK"
      ? "bg-amber-400/25 text-amber-200 border-amber-300/60"
      : "bg-blue-500/20 text-blue-100 border-blue-300/35"
    : player.is_pre_purchased
    ? "bg-amber-50 text-amber-800 border-amber-200"
    : auctionStatus === "SOLD"
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : auctionStatus === "UNSOLD"
    ? "bg-rose-50 text-rose-700 border-rose-200"
    : auctionStatus === "ON_BLOCK"
    ? "bg-blue-100 text-blue-900 border-blue-300"
    : "bg-slate-100 text-slate-700 border-slate-200";

  const cardShell = isDark
    ? highlighted
      ? "bg-blue-800/75 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.22)] text-white"
      : "bg-[#12295c]/95 border-blue-400/25 hover:border-blue-300/55 text-white"
    : highlighted
    ? "bg-[#cfe2fe] border-2 border-amber-500 ring-2 ring-amber-400/60 shadow-md text-[#0f2147]"
    : "bg-[#dbeafe] border-2 border-[#7aa7e8] hover:border-[#163d8a] shadow-md shadow-[#0f2147]/10 hover:shadow-lg text-[#0f2147]";

  const photoBg = isDark
    ? "bg-[#081533] border-b border-blue-400/25"
    : "bg-white border-b-2 border-[#9ec0f0]";

  const serialCls = isDark
    ? "bg-[#061331]/90 border-amber-400/55 text-amber-200"
    : "bg-white/95 border-slate-300 text-blue-800";

  const roleText = player.role_display || player.role || "";
  const soldTeamLabel = player.sold_to_team_short_name || player.sold_to_team_name || "";

  return (
    <div className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${cardShell}`}>
      <div>
        {/* Full-width portrait photo filling the card (no side gaps) */}
        <div
          onClick={() => photoUrl && onPhotoClick && onPhotoClick(photoUrl, `${serial} — ${player.full_name}`)}
          className={`relative w-full aspect-[4/5] ${photoBg} overflow-hidden flex items-center justify-center ${
            photoUrl && onPhotoClick ? "cursor-pointer group" : ""
          }`}
          title={photoUrl && onPhotoClick ? `Click to view ${player.full_name} full photo` : undefined}
        >
          <SafeCardImage
            src={photoUrl}
            alt={player.full_name}
            className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
          />

          {(showSerial || showCategory) && (
            <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-1.5 pointer-events-none">
              {showSerial ? (
                <span
                  className={`px-2.5 py-0.5 rounded-md border font-mono text-xs font-extrabold shadow-xs ${serialCls}`}
                >
                  {serial}
                </span>
              ) : (
                <span />
              )}
              {showCategory && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide backdrop-blur-sm ${tierInfo.cls}`}
                >
                  {tierInfo.short}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Consistent Player Details Block */}
        <div className="px-3 py-2.5 space-y-1">
          <div
            className={`font-display text-lg sm:text-xl font-extrabold leading-tight truncate ${
              isDark ? "text-white" : "text-slate-900"
            }`}
            title={player.full_name}
          >
            {player.full_name}
          </div>

          {showRole && roleText && (
            <div
              className={`text-sm font-semibold truncate ${isDark ? "text-blue-100" : "text-slate-700"}`}
            >
              {roleText}
              {player.batting_style_display ? ` • ${player.batting_style_display}` : ""}
            </div>
          )}

          {showBasePrice && player.base_price !== undefined && (
            <div
              className={`text-sm font-extrabold ${isDark ? "text-amber-300" : "text-blue-800"}`}
            >
              Base: {formatCurrency(player.base_price, currencySymbol)}
            </div>
          )}

          {showMeta && (
            <div
              className={`text-xs font-medium truncate ${isDark ? "text-blue-200/85" : "text-slate-600"}`}
            >
              {player.age ? `Age ${player.age}` : "Age —"}
              {player.city ? ` • ${player.city}` : ""}
              {player.phone ? ` • ${player.phone}` : ""}
              {player.jersey_number ? ` • #${player.jersey_number}` : ""}
              {player.tshirt_size ? ` • Size ${player.tshirt_size === "XXXL" ? "3XL" : player.tshirt_size}` : ""}
            </div>
          )}

          {extraBody}
        </div>
      </div>

      {/* Consistent Status & Actions Footer */}
      <div
        className={`px-3 py-2 border-t space-y-2 ${
          isDark
            ? "border-blue-400/20 bg-[#0d1f48]/75"
            : "border-[#8ab4ec] bg-[#c5dcfb]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase tracking-wider ${statusPillClass}`}
          >
            {statusLabel}
          </span>
          {showSalePriceInFooter && auctionStatus === "SOLD" && (soldTeamLabel || player.sold_price) && (
            <span
              className={`text-xs font-extrabold truncate ${
                isDark ? "text-amber-200" : "text-emerald-700"
              }`}
              title={`${soldTeamLabel} ${player.sold_price ? formatCurrency(player.sold_price, currencySymbol) : ""}`}
            >
              {soldTeamLabel ? `${soldTeamLabel} • ` : ""}
              {player.sold_price !== undefined && player.sold_price !== null
                ? formatCurrency(player.sold_price, currencySymbol)
                : ""}
            </span>
          )}
        </div>
        {actions && <div className="pt-0.5">{actions}</div>}
      </div>
    </div>
  );
};
