import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Wallet, Users, MapPin, User } from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../services/api";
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
        <div className="max-w-5xl mx-auto px-4 py-16 text-center text-cyan-300">
          Loading team profile...
        </div>
      </MainLayout>
    );
  }

  if (!team) {
    return (
      <MainLayout>
        <div className="max-w-5xl mx-auto px-4 py-16 text-center text-red-400">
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
        <Link
          to={`/tournaments/${team.tournament}`}
          className="inline-flex items-center gap-1.5 text-sm text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft className="w-4 h-4" /> Back to {team.tournament_name || "Tournament"}
        </Link>

        <div className="glass-card rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-24 h-24 rounded-full bg-[#040d24] border-2 border-cyan-400/50 p-2 flex items-center justify-center overflow-hidden shrink-0">
              {logo ? (
                <img src={logo} alt={team.name} className="w-full h-full object-contain" />
              ) : (
                <span className="font-display text-3xl font-bold text-cyan-300">
                  {team.short_name}
                </span>
              )}
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold text-white">{team.name}</h1>
              <div className="flex flex-wrap gap-4 text-xs text-blue-200/80 mt-2">
                {team.owner_name && (
                  <span className="flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-cyan-400" /> Owner: {team.owner_name}
                  </span>
                )}
                {team.city && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400" /> {team.city}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full md:w-auto">
            <div className="bg-[#040d24] border border-cyan-400/20 rounded-xl px-4 py-3 text-center">
              <div className="text-[10px] uppercase text-slate-400 flex items-center justify-center gap-1">
                <Wallet className="w-3 h-3 text-cyan-400" /> Purse
              </div>
              <div className="font-display text-base font-bold text-white mt-0.5">
                {formatCurrency(team.total_purse, sym)}
              </div>
            </div>
            <div className="bg-[#040d24] border border-cyan-400/20 rounded-xl px-4 py-3 text-center">
              <div className="text-[10px] uppercase text-slate-400">Spent</div>
              <div className="font-display text-base font-bold text-amber-300 mt-0.5">
                {formatCurrency(team.amount_spent, sym)}
              </div>
            </div>
            <div className="bg-[#040d24] border border-cyan-400/20 rounded-xl px-4 py-3 text-center">
              <div className="text-[10px] uppercase text-slate-400">Remaining</div>
              <div className="font-display text-base font-bold text-emerald-300 mt-0.5">
                {formatCurrency(team.remaining_purse, sym)}
              </div>
            </div>
            <div className="bg-[#040d24] border border-cyan-400/20 rounded-xl px-4 py-3 text-center">
              <div className="text-[10px] uppercase text-slate-400 flex items-center justify-center gap-1">
                <Users className="w-3 h-3 text-cyan-400" /> Squad
              </div>
              <div className="font-display text-base font-bold text-cyan-300 mt-0.5">
                {team.players_purchased}/{team.squad_size_target}
              </div>
            </div>
          </div>
        </div>

        {/* Squad Table */}
        <div className="glass-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-cyan-400/20">
            <h2 className="font-display text-xl font-bold text-white">
              Purchased Squad ({team.squad?.length || 0} Players)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#051232] text-xs uppercase tracking-wider text-cyan-300">
                <tr>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Base Price</th>
                  <th className="px-4 py-3 text-right">Purchase Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-400/10">
                {!team.squad || team.squad.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No players purchased by this franchise yet.
                    </td>
                  </tr>
                ) : (
                  team.squad.map((p) => (
                    <tr key={p.id} className="hover:bg-white/5">
                      <td className="px-4 py-3 font-semibold text-white">
                        <span className="font-mono text-xs text-cyan-400 mr-2">
                          {p.player_code}
                        </span>
                        {p.full_name}
                      </td>
                      <td className="px-4 py-3 text-blue-100">{p.role_display}</td>
                      <td className="px-4 py-3 text-slate-300">{p.category_name}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {formatCurrency(p.base_price, sym)}
                      </td>
                      <td className="px-4 py-3 text-right font-display font-bold text-amber-300">
                        {formatCurrency(p.sold_price, sym)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};
