import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Wallet, Users, MapPin, User, Download } from "lucide-react";
import {
  api,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  formatPlayerSerial,
  resolveMediaUrl,
} from "../services/api";
import { Team } from "../types";
import { MainLayout } from "../layouts/MainLayout";

export const TeamProfilePage: React.FC = () => {
  const { teamId } = useParams<{ teamId: string }>();
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!teamId) return;
    api
      .get<Team>(`/teams/${teamId}/`)
      .then((res) => setTeam(res.data))
      .finally(() => setLoading(false));
  }, [teamId]);

  if (loading) {
    return (
      <MainLayout>
        <div className="max-w-5xl mx-auto px-4 py-16 text-center text-slate-600">
          Loading team profile...
        </div>
      </MainLayout>
    );
  }

  if (!team) {
    return (
      <MainLayout>
        <div className="max-w-5xl mx-auto px-4 py-16 text-center text-red-600">
          Team not found.
        </div>
      </MainLayout>
    );
  }

  const sym = team.currency_symbol || "₹";
  const logo = resolveMediaUrl(team.logo);

  return (
    <MainLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/tournaments/${team.tournament}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800"
          >
            <ArrowLeft className="w-4 h-4" /> Back to {team.tournament_name || "Tournament"}
          </Link>
          <button
            type="button"
            onClick={() =>
              downloadApiFile(
                `/teams/${team.id}/pdf/`,
                `team-${(team.short_name || String(team.id)).toLowerCase()}.pdf`
              ).catch((err) => alert(extractErrorMessage(err, "Failed to download Team PDF.")))
            }
            className="px-4 py-2 rounded-lg btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Download Team PDF
          </button>
        </div>

        <div className="surface-card rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-slate-100 border border-slate-200 p-1 flex items-center justify-center overflow-hidden shrink-0">
              {logo ? (
                <img src={logo} alt={team.short_name} className="w-full h-full object-cover rounded-full" />
              ) : (
                <span className="font-display text-2xl font-bold text-blue-800">
                  {team.short_name}
                </span>
              )}
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                {team.name}{" "}
                <span className="text-lg text-blue-700">({team.short_name})</span>
              </h1>
              <div className="flex flex-wrap gap-4 text-sm text-slate-500 mt-1.5">
                {team.owner_name && (
                  <span className="inline-flex items-center gap-1">
                    <User className="w-4 h-4 text-blue-700" /> Owner: {team.owner_name}
                  </span>
                )}
                {team.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-4 h-4 text-blue-700" /> {team.city}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full md:w-auto">
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-center">
              <div className="text-xs text-slate-500 flex items-center justify-center gap-1">
                <Wallet className="w-3.5 h-3.5 text-blue-700" /> Purse
              </div>
              <div className="font-display text-base font-bold text-slate-900 mt-0.5">
                {formatCurrency(team.total_purse, sym)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-center">
              <div className="text-xs text-slate-500">Spent</div>
              <div className="font-display text-base font-bold text-slate-900 mt-0.5">
                {formatCurrency(team.amount_spent, sym)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-center">
              <div className="text-xs text-slate-500">Remaining</div>
              <div className="font-display text-base font-bold text-emerald-700 mt-0.5">
                {formatCurrency(team.remaining_purse, sym)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-center">
              <div className="text-xs text-slate-500 flex items-center justify-center gap-1">
                <Users className="w-3.5 h-3.5 text-blue-700" /> Squad
              </div>
              <div className="font-display text-base font-bold text-blue-800 mt-0.5">
                {team.players_purchased}/{team.squad_size_target}
              </div>
            </div>
          </div>
        </div>

        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Purchased Squad ({team.squad?.length || 0} Players)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3.5">Player</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Acquisition</th>
                  <th className="px-4 py-3.5">Base Price</th>
                  <th className="px-4 py-3.5 text-right">Purchase Price</th>
                  <th className="px-4 py-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!team.squad || team.squad.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No players purchased by this team yet.
                    </td>
                  </tr>
                ) : (
                  team.squad.map((p) => {
                    const serial = formatPlayerSerial(p.player_code, p.id);
                    const pPhoto = resolveMediaUrl(p.photo);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-3">
                            <div className="w-14 h-16 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                              {pPhoto ? (
                                <img
                                  src={pPhoto}
                                  alt={p.full_name}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center font-bold text-blue-800">
                                  {p.full_name[0]}
                                </div>
                              )}
                            </div>
                            <div>
                              <span className="font-mono text-xs text-blue-700 mr-2">{serial}</span>
                              {p.full_name}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.role_display}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              p.is_pre_purchased
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-blue-50 text-blue-800 border border-blue-200"
                            }`}
                          >
                            {p.is_pre_purchased ? "Pre-Purchased" : "Live Auction"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatCurrency(p.base_price, sym)}
                        </td>
                        <td className="px-4 py-3 text-right font-display font-bold text-slate-900">
                          {formatCurrency(p.sold_price, sym)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              downloadApiFile(
                                `/players/${p.id}/pdf/`,
                                `player-${serial}.pdf`
                              ).catch((err) =>
                                alert(extractErrorMessage(err, "Failed to download Player PDF."))
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-blue-800 inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};
