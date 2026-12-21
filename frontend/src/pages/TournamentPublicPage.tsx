import React, { useEffect, useState } from "react";
import { HelpContactsBox, TournamentBanner } from "../components/shared/TournamentInfo";
import { Link, useParams } from "react-router-dom";
import {
  Gavel,
  Trophy,
  Users,
  UserPlus,
  Shield,
  Award,
  ExternalLink,
  Download,
  FileText,
  User as UserIcon,
  Phone,
} from "lucide-react";
import {
  api,
  CRICKET_TEAM_FALLBACK,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  resolveMediaUrl,
} from "../services/api";
import { Player, Team, Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { PLAYER_GRID_CLASS, PlayerCard } from "../components/shared/PlayerCard";

export const TournamentPublicPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [tab, setTab] = useState<"TEAMS" | "PLAYERS" | "RESULTS">("TEAMS");
  const [loading, setLoading] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string>("");

  useEffect(() => {
    if (!tournamentId) return;
    Promise.all([
      api.get<Tournament>(`/tournaments/${tournamentId}/`),
      api.get<Team[]>(`/teams/?tournament=${tournamentId}&status=APPROVED`),
      api.get<Player[]>(`/players/?tournament=${tournamentId}&status=APPROVED`),
    ])
      .then(([tRes, tmRes, pRes]) => {
        setTournament(tRes.data);
        setTeams(tmRes.data);
        setPlayers(pRes.data);
      })
      .finally(() => setLoading(false));
  }, [tournamentId]);

  if (loading) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-600">
          Loading tournament details...
        </div>
      </MainLayout>
    );
  }

  if (!tournament) {
    return (
      <MainLayout>
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-red-600">
          Tournament not found.
        </div>
      </MainLayout>
    );
  }

  const sym = tournament.currency_symbol;
  const soldPlayers = players.filter((p) => p.auction_status === "SOLD");
  const logo = resolveMediaUrl(tournament.logo);

  return (
    <MainLayout>
      <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-6 space-y-6">
        <TournamentBanner
          tournament={tournament}
          maxHeightClass="max-h-[60vh]"
          className="rounded-2xl border border-slate-200"
        />
        <HelpContactsBox contacts={tournament.help_contacts} />
        <div className="surface-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              {logo ? (
                <img src={logo} alt={tournament.name} className="w-full h-full object-contain" />
              ) : (
                <Trophy className="w-9 h-9 text-blue-700" />
              )}
            </div>
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold">
                {tournament.season}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0f2147] mt-1">
                {tournament.name}
              </h1>
              {tournament.description && (
                <p className="text-sm text-slate-600 mt-1 max-w-2xl">{tournament.description}</p>
              )}
              {(tournament.creator_name || tournament.organizer_name || tournament.creator_phone || tournament.organizer_phone) && (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#1e3a6e]">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#eaf2fd] border border-[#b6cae8]">
                    <UserIcon className="w-3.5 h-3.5 text-[#163d8a]" />
                    Organizer / Creator:{" "}
                    <strong className="text-[#0f2147]">
                      {tournament.creator_name || tournament.organizer_name || "—"}
                    </strong>
                  </span>
                  {(tournament.creator_phone || tournament.organizer_phone) && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#fdf5df] border border-[#dfc179] text-[#5c430c]">
                      <Phone className="w-3.5 h-3.5 text-amber-700" />
                      Phone:{" "}
                      <strong className="font-mono text-[#0f2147]">
                        {tournament.creator_phone || tournament.organizer_phone}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to={`/auction/${tournament.id}`}
              className="px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm inline-flex items-center gap-1.5"
            >
              <Gavel className="w-4 h-4" /> Open Live Auction
            </Link>
            <Link
              to={`/register/team/${tournament.team_registration_token}`}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4 text-blue-700" /> Register Team
            </Link>
            <Link
              to={`/register/player/${tournament.player_registration_token}`}
              className="px-4 py-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Register Player
            </Link>
          </div>
        </div>

        {/* Navigation Tabs + Card-Format Player & Team Downloads */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["TEAMS", `Teams (${teams.length})`, Users],
                ["PLAYERS", `Players (${players.length})`, Shield],
                ["RESULTS", `Auction Results (${soldPlayers.length} Sold)`, Award],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition ${
                  tab === key
                    ? "bg-blue-700 text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingKey === "players-pdf"}
              onClick={async () => {
                setDownloadingKey("players-pdf");
                try {
                  await downloadApiFile(
                    `/tournaments/${tournament.id}/players/pdf/`,
                    `${tournament.slug || "tournament"}-registered-players.pdf`
                  );
                } catch (err: any) {
                  alert(extractErrorMessage(err, "Failed to download Players PDF."));
                } finally {
                  setDownloadingKey("");
                }
              }}
              className="px-3.5 py-2 rounded-lg surface-gold hover:bg-amber-100 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
              title="Download registered players PDF"
            >
              <FileText className="w-3.5 h-3.5" />
              {downloadingKey === "players-pdf" ? "Preparing..." : "Download Players PDF"}
            </button>
            <button
              type="button"
              disabled={downloadingKey === "teams-pdf"}
              onClick={async () => {
                setDownloadingKey("teams-pdf");
                try {
                  await downloadApiFile(
                    `/tournaments/${tournament.id}/teams/pdf/`,
                    `${tournament.slug || "tournament"}-all-teams.pdf`
                  );
                } catch (err: any) {
                  alert(extractErrorMessage(err, "Failed to download Teams PDF."));
                } finally {
                  setDownloadingKey("");
                }
              }}
              className="px-3.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
              title="Download teams & squads PDF"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingKey === "teams-pdf" ? "Preparing..." : "Download Teams PDF"}
            </button>
          </div>
        </div>

        {tab === "TEAMS" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {teams.length === 0 ? (
              <div className="col-span-full surface-card rounded-2xl p-10 text-center text-slate-500">
                No approved teams yet.
              </div>
            ) : (
              teams.map((t) => {
                const tLogo = resolveMediaUrl(t.logo);
                return (
                  <Link
                    key={t.id}
                    to={`/teams/${t.id}`}
                    className="rounded-2xl p-5 bg-[#dbeafe] border-2 border-[#7aa7e8] hover:border-[#163d8a] shadow-md shadow-[#0f2147]/10 hover:shadow-lg transition group"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-full bg-white border-2 border-amber-400/90 p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                          <img
                            src={tLogo || CRICKET_TEAM_FALLBACK}
                            alt={t.short_name}
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.src !== CRICKET_TEAM_FALLBACK) {
                                img.src = CRICKET_TEAM_FALLBACK;
                              }
                            }}
                            className="w-full h-full object-contain rounded-full"
                          />
                        </div>
                        <div>
                          <h3 className="font-display text-lg font-extrabold text-[#0f2147] group-hover:text-blue-800 transition">
                            {t.name}{" "}
                            <span className="text-xs font-extrabold text-[#163d8a]">
                              ({t.short_name})
                            </span>
                          </h3>
                          <p className="text-xs font-medium text-[#354c73]">
                            {t.city || "Team"} • Owner: {t.owner_name || "—"}
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#163d8a]/70 group-hover:text-[#163d8a]" />
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 text-center bg-white border border-[#9ec0f0] rounded-xl p-2.5 text-xs">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">Remaining</div>
                        <div className="font-bold text-emerald-700">
                          {formatCurrency(t.remaining_purse, sym)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">Spent</div>
                        <div className="font-bold text-[#0f2147]">
                          {formatCurrency(t.amount_spent, sym)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">Squad</div>
                        <div className="font-bold text-[#163d8a]">
                          {t.players_purchased} / {t.squad_size_target}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        )}

        {tab === "PLAYERS" && (
          <div className={PLAYER_GRID_CLASS}>
            {players.length === 0 ? (
              <div className="col-span-full surface-card rounded-2xl p-10 text-center text-slate-500">
                No approved players yet.
              </div>
            ) : (
              players.map((p) => (
                <PlayerCard key={p.id} player={p} currencySymbol={sym} theme="light" />
              ))
            )}
          </div>
        )}

        {tab === "RESULTS" && (
          <div className={PLAYER_GRID_CLASS}>
            {soldPlayers.length === 0 ? (
              <div className="col-span-full surface-card rounded-2xl p-10 text-center text-slate-500">
                No players sold yet.
              </div>
            ) : (
              soldPlayers.map((p) => (
                <PlayerCard key={p.id} player={p} currencySymbol={sym} theme="light" />
              ))
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
};
