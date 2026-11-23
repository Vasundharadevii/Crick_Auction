import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Trophy, TrendingUp } from "lucide-react";
import { api, formatCurrency, resolveApiUrl } from "../../services/api";
import { Tournament } from "../../types";

interface Props {
  tournament: Tournament;
}

export const ReportsTab: React.FC<Props> = ({ tournament }) => {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const sym = tournament.currency_symbol;

  useEffect(() => {
    api
      .get(`/tournaments/${tournament.id}/report/`)
      .then((res) => setReport(res.data))
      .finally(() => setLoading(false));
  }, [tournament.id]);

  if (loading || !report) {
    return <div className="py-10 text-center text-cyan-300 text-sm">Generating reports...</div>;
  }

  const { summary, team_reports, role_summary } = report;

  return (
    <div className="space-y-6">
      {/* Export Bar */}
      <div className="glass-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-bold text-white">
            Final Auction Analytics & Official Reports
          </h3>
          <p className="text-xs text-slate-400">
            Export complete team budgets, squads, sold players, and unsold rosters.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={resolveApiUrl(`/tournaments/${tournament.id}/report/csv/`)}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-cyan-400/30 text-xs font-bold text-white inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-cyan-300" /> Export CSV
          </a>
          <a
            href={resolveApiUrl(`/tournaments/${tournament.id}/report/excel/`)}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel (.xlsx)
          </a>
          <a
            href={resolveApiUrl(`/tournaments/${tournament.id}/report/pdf/`)}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" /> Export PDF Report
          </a>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs uppercase text-slate-400">Total Expenditure</div>
          <div className="font-display text-2xl font-bold text-amber-300 mt-1">
            {formatCurrency(summary.total_expenditure, sym)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {summary.players_sold} Sold • {summary.players_unsold} Unsold
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs uppercase text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-300" /> Highest Purchase
          </div>
          {summary.highest_purchase ? (
            <>
              <div className="font-display text-xl font-bold text-white mt-1">
                {formatCurrency(summary.highest_purchase.price, sym)}
              </div>
              <div className="text-[11px] text-cyan-300 truncate">
                {summary.highest_purchase.player_name} → {summary.highest_purchase.team_name}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 mt-2">—</div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs uppercase text-slate-400">Lowest Purchase</div>
          {summary.lowest_purchase ? (
            <>
              <div className="font-display text-xl font-bold text-white mt-1">
                {formatCurrency(summary.lowest_purchase.price, sym)}
              </div>
              <div className="text-[11px] text-blue-200 truncate">
                {summary.lowest_purchase.player_name} → {summary.lowest_purchase.team_name}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 mt-2">—</div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs uppercase text-slate-400 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-cyan-300" /> Role Breakdown
          </div>
          <div className="mt-1 space-y-0.5 text-xs">
            {role_summary.length === 0 ? (
              <div className="text-slate-500">No sales yet</div>
            ) : (
              role_summary.map((r: any) => (
                <div key={r.role} className="flex justify-between">
                  <span className="text-blue-200">{r.role}</span>
                  <span className="font-bold text-white">
                    {r.count} ({formatCurrency(r.total_spent, sym)})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Team-Wise Spending & Squads */}
      <div className="space-y-4">
        {team_reports.map((t: any) => (
          <div key={t.team_id} className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cyan-400/15">
              <div>
                <h4 className="font-display text-lg font-bold text-white">{t.team_name}</h4>
                <div className="text-xs text-slate-400">
                  Bought: <b className="text-white">{t.players_purchased}</b> / {t.squad_size_target}{" "}
                  ({t.remaining_slots} slots open)
                </div>
              </div>
              <div className="flex gap-5 text-xs">
                <div>
                  <span className="text-slate-400 block">Spent</span>
                  <strong className="text-amber-300">{formatCurrency(t.total_spent, sym)}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Remaining</span>
                  <strong className="text-emerald-300">
                    {formatCurrency(t.remaining_purse, sym)}
                  </strong>
                </div>
              </div>
            </div>

            {t.players.length === 0 ? (
              <p className="text-xs text-slate-500 pt-3">No players acquired yet.</p>
            ) : (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {t.players.map((p: any) => (
                  <div
                    key={p.id}
                    className="px-3 py-2 rounded-lg bg-[#040d24] border border-blue-400/15 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{p.full_name}</div>
                      <div className="text-[10px] text-slate-400">{p.role_display}</div>
                    </div>
                    <div className="font-display font-bold text-amber-300">
                      {formatCurrency(p.sold_price, sym)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
