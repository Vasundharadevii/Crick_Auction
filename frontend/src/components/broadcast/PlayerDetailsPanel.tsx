import React from "react";
import { motion } from "framer-motion";
import {
  User,
  Hash,
  Calendar,
  Shield,
  Tag,
  Activity,
  Target,
  Coins,
  Globe,
  MapPin,
} from "lucide-react";
import { AuctionPlayerSnapshot } from "../../types";
import { formatCurrency } from "../../services/api";

interface Props {
  player: AuctionPlayerSnapshot | null;
  currencySymbol: string;
}

export const PlayerDetailsPanel: React.FC<Props> = ({ player, currencySymbol }) => {
  if (!player) {
    return (
      <div className="broadcast-panel rounded-2xl p-5 flex flex-col justify-center items-center text-center h-full">
        <div className="w-12 h-12 rounded-full bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center mb-3">
          <User className="w-6 h-6 text-cyan-300" />
        </div>
        <div className="font-display text-lg font-bold tracking-wider uppercase text-cyan-200">
          Player Profile Standby
        </div>
        <p className="text-xs text-blue-200/70 mt-1">
          Awaiting next player selection from auction desk
        </p>
      </div>
    );
  }

  const infoRows = [
    { icon: Hash, label: "Player ID", value: player.player_code },
    { icon: Calendar, label: "Age", value: `${player.age} Years` },
    { icon: Shield, label: "Role", value: player.role_display },
    { icon: Activity, label: "Batting", value: player.batting_style_display },
    { icon: Target, label: "Bowling", value: player.bowling_style_display },
    { icon: Tag, label: "Category", value: player.category_name },
  ];

  return (
    <motion.div
      key={player.id}
      initial={{ opacity: 0, x: -28 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="broadcast-panel rounded-2xl p-3 xl:p-5 flex flex-col justify-between h-full relative overflow-hidden"
    >
      <div className="absolute left-0 top-5 bottom-5 w-1 bg-gradient-to-b from-cyan-400 via-blue-500 to-cyan-400 rounded-r-full shadow-[0_0_15px_#00e5ff]" />

      <div className="min-h-0">
        <div className="flex items-center justify-between gap-1.5 pb-2 border-b border-cyan-400/20">
          <span className="text-[10px] xl:text-[11px] font-bold tracking-[0.2em] text-cyan-300 uppercase truncate">
            PLAYER PROFILE
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {player.is_overseas && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[9px] font-bold text-amber-300 uppercase">
                <Globe className="w-2.5 h-2.5" /> OS
              </span>
            )}
            <span
              className="px-2 py-0.5 rounded text-[9px] xl:text-[10px] font-bold uppercase tracking-wider border"
              style={{
                backgroundColor: `${player.category_color || "#00e5ff"}22`,
                borderColor: `${player.category_color || "#00e5ff"}88`,
                color: player.category_color || "#00e5ff",
              }}
            >
              {player.category_name}
            </span>
          </div>
        </div>

        <h2 className="font-display text-lg xl:text-[26px] font-bold uppercase tracking-wide text-white mt-2 leading-tight truncate">
          {player.full_name}
        </h2>
        {player.city && (
          <div className="flex items-center gap-1 text-[11px] text-blue-200/80 mt-0.5">
            <MapPin className="w-3 h-3 text-cyan-400 shrink-0" />
            <span className="truncate">{player.city}</span>
          </div>
        )}

        <div className="mt-2.5 space-y-1 xl:space-y-2">
          {infoRows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.label}
                className="flex items-center justify-between gap-2 px-2.5 py-1 xl:py-1.5 rounded-lg bg-[#081a42]/75 border border-cyan-400/15"
              >
                <div className="flex items-center gap-1.5 text-cyan-300/90 text-[10px] xl:text-xs font-semibold uppercase tracking-wider shrink-0">
                  <Icon className="w-3 h-3 xl:w-3.5 xl:h-3.5 shrink-0" />
                  <span>{row.label}</span>
                </div>
                <span className="font-broadcast text-xs xl:text-base font-bold text-white text-right truncate">
                  {row.value}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-2 pt-2 border-t border-cyan-400/20 space-y-2 shrink-0">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border border-cyan-400/40">
          <div className="flex items-center gap-1.5 text-[10px] xl:text-xs font-bold uppercase tracking-wider text-cyan-200">
            <Coins className="w-3.5 h-3.5 text-cyan-300" />
            Base Price
          </div>
          <div className="font-display text-sm xl:text-lg font-bold text-cyan-300">
            {formatCurrency(player.base_price, currencySymbol)}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 text-center">
          <div className="bg-[#071535]/90 border border-blue-400/20 rounded-lg py-1 px-0.5">
            <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-blue-300/80">Mat</div>
            <div className="font-display text-sm xl:text-base font-bold text-white">{player.matches}</div>
          </div>
          <div className="bg-[#071535]/90 border border-blue-400/20 rounded-lg py-1 px-0.5">
            <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-blue-300/80">Runs</div>
            <div className="font-display text-sm xl:text-base font-bold text-cyan-300">{player.runs}</div>
          </div>
          <div className="bg-[#071535]/90 border border-blue-400/20 rounded-lg py-1 px-0.5">
            <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-blue-300/80">Wkts</div>
            <div className="font-display text-sm xl:text-base font-bold text-amber-300">{player.wickets}</div>
          </div>
          <div className="bg-[#071535]/90 border border-blue-400/20 rounded-lg py-1 px-0.5">
            <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-blue-300/80">
              {player.strike_rate > 0 ? "S/R" : "Econ"}
            </div>
            <div className="font-display text-sm xl:text-base font-bold text-emerald-300">
              {player.strike_rate > 0
                ? Number(player.strike_rate).toFixed(0)
                : Number(player.economy_rate).toFixed(1)}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
