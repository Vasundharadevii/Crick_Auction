import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Trophy, TrendingUp } from "lucide-react";
import {
  api,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  formatPlayerSerial,
  resolveApiUrl,
  resolveMediaUrl,
} from "../../services/api";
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
    return <div className="py-10 text-center text-slate-600 text-sm">Generating reports...</div>;
  }

  const { summary, team_reports, role_summary } = report;

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900">
            Auction Summary & Official Reports
          </h3>
          <p className="text-sm text-slate-500">
            Download complete team purses, squads, sold players, and unsold lists.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={resolveApiUrl(`/tournaments/${tournament.id}/report/csv/`)}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-blue-700" /> Export CSV
          </a>
          <a
            href={resolveApiUrl(`/tournaments/${tournament.id}/report/excel/`)}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel (.xlsx)
          </a>
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/players/pdf/`,
                `${tournament.slug || "tournament"}-registered-players.pdf`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download Players PDF.")))
            }
            className="px-4 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-semibold text-blue-900 inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" /> Registered Players PDF
          </button>
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/teams/pdf/`,
                `${tournament.slug || "tournament"}-all-teams.pdf`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download All Teams PDF.")))
            }
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Download All Teams PDF
          </button>
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/report/pdf/`,
                `${tournament.slug || "tournament"}-auction-results.pdf`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download Auction Results PDF.")))
            }
            className="px-4 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" /> Auction Results PDF
          </button>
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/tournaments/${tournament.id}/export/zip/`,
                `${tournament.slug || "tournament"}-complete-export.zip`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download ZIP archive.")))
            }
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            title="Download complete ZIP containing player photos, CSVs, PDFs, and Excel"
          >
            <Download className="w-3.5 h-3.5" /> Download ZIP (Data + Photos)
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">Total Expenditure</div>
          <div className="font-display text-2xl font-bold text-slate-900 mt-1">
            {formatCurrency(summary.total_expenditure, sym)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {summary.players_sold} Sold • {summary.players_unsold} Unsold
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-600" /> Highest Purchase
          </div>
          {summary.highest_purchase ? (
            <>
              <div className="font-display text-xl font-bold text-emerald-700 mt-1">
                {formatCurrency(summary.highest_purchase.price, sym)}
              </div>
              <div className="text-xs text-slate-600 truncate">
                {summary.highest_purchase.player_name} → {summary.highest_purchase.team_name}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-400 mt-2">—</div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">Lowest Purchase</div>
          {summary.lowest_purchase ? (
            <>
              <div className="font-display text-xl font-bold text-slate-900 mt-1">
                {formatCurrency(summary.lowest_purchase.price, sym)}
              </div>
              <div className="text-xs text-slate-600 truncate">
                {summary.lowest_purchase.player_name} → {summary.lowest_purchase.team_name}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-400 mt-2">—</div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-blue-700" /> Role Breakdown
          </div>
          <div className="mt-1 space-y-0.5 text-xs">
            {role_summary.length === 0 ? (
              <div className="text-slate-400">No sales yet</div>
            ) : (
              role_summary.map((r: any) => (
                <div key={r.role} className="flex justify-between">
                  <span className="text-slate-600">{r.role}</span>
                  <span className="font-semibold text-slate-900">
                    {r.count} ({formatCurrency(r.total_spent, sym)})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Team-Wise Squads */}
      <div className="space-y-4">
        {team_reports.map((t: any) => (
          <div key={t.team_id} className="surface-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900">
                  {t.team_name}{" "}
                  <span className="text-sm text-blue-700">({t.short_name})</span>
                </h4>
                <div className="text-xs text-slate-500">
                  Bought: <strong className="text-slate-900">{t.players_purchased}</strong> /{" "}
                  {t.squad_size_target} ({t.remaining_slots} open)
                </div>
              </div>
              <div className="flex items-center gap-5 text-xs">
                <div>
                  <span className="text-slate-500 block">Spent</span>
                  <strong className="text-slate-900">{formatCurrency(t.total_spent, sym)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Remaining</span>
                  <strong className="text-blue-800">
                    {formatCurrency(t.remaining_purse, sym)}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadApiFile(
                      `/teams/${t.team_id}/pdf/`,
                      `team-${(t.short_name || String(t.team_id)).toLowerCase()}.pdf`
                    ).catch((err) => alert(extractErrorMessage(err, "Failed to download Team PDF.")))
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-blue-800 inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Team PDF
                </button>
              </div>
            </div>

            {t.players.length === 0 ? (
              <p className="text-xs text-slate-400 pt-3">No players acquired yet.</p>
            ) : (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {t.players.map((p: any) => {
                  const pPhoto = resolveMediaUrl(p.photo);
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 h-20 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 shadow-xs">
                          {pPhoto ? (
                            <img
                              src={pPhoto}
                              alt={p.full_name}
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-bold text-blue-700 text-base">
                              {p.full_name?.[0] || "?"}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate text-sm">
                            <span className="font-mono text-xs text-blue-700 mr-1.5">
                              {formatPlayerSerial(p.player_code, p.id)}
                            </span>
                            {p.full_name}
                          </div>
                          <div className="text-slate-500 truncate">{p.role_display}</div>
                        </div>
                      </div>
                      <div className="font-display font-bold text-slate-900 text-sm shrink-0">
                        {formatCurrency(p.sold_price, sym)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
