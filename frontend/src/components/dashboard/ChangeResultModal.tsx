import React, { useState } from "react";
import { api, extractErrorMessage, formatCurrency } from "../../services/api";
import { Player, Team, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  player: Player;
  teams: Team[];
  onClose: () => void;
  onChanged: () => void;
}

/** Corrects a finished result outside the live auction: sold to unsold, or unsold to sold. */
export const ChangeResultModal: React.FC<Props> = ({ tournament, player, teams, onClose, onChanged }) => {
  const toUnsold = player.auction_status === "SOLD";
  const sym = tournament.currency_symbol;
  const [teamId, setTeamId] = useState("");
  const [price, setPrice] = useState(String(Math.round(player.base_price)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const approvedTeams = teams.filter((t) => t.registration_status === "APPROVED");
  const team = approvedTeams.find((t) => String(t.id) === teamId);
  const amount = Number(price);
  const tooExpensive = Boolean(team && amount > team.remaining_purse);
  const ready = toUnsold || Boolean(team && amount > 0 && !tooExpensive);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/auction/${tournament.id}/player-result/`, {
        player_id: player.id,
        result: toUnsold ? "UNSOLD" : "SOLD",
        ...(toUnsold ? {} : { team_id: Number(teamId), price }),
      });
      onChanged();
    } catch (err) {
      setError(extractErrorMessage(err, "Could not change the result."));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Change auction result"
        className="surface-elevated rounded-2xl max-w-md w-full p-6 space-y-4"
      >
        <h3 className="font-display text-lg font-bold text-slate-900">
          Change {player.full_name} to {toUnsold ? "Unsold" : "Sold"}
        </h3>

        {toUnsold ? (
          <p className="text-sm text-slate-600">
            {player.full_name} will leave{" "}
            <strong className="text-slate-900">{player.sold_to_team_name || "their team"}</strong>, and{" "}
            <strong className="text-slate-900">{formatCurrency(player.sold_price, sym)}</strong> will go
            back to that team's purse.
          </p>
        ) : (
          <>
            <div>
              <label className="field-label" htmlFor="result-team">
                Sold to team
              </label>
              <select
                id="result-team"
                autoFocus
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="field-input"
              >
                <option value="">Select a team</option>
                {approvedTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({formatCurrency(t.remaining_purse, sym)} left)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="result-price">
                Sold price ({sym})
              </label>
              <input
                id="result-price"
                type="number"
                min="1"
                step="any"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="field-input"
              />
            </div>
            {team && amount > 0 && (
              <p className={`text-sm ${tooExpensive ? "font-semibold text-red-700" : "text-slate-600"}`}>
                {tooExpensive
                  ? `${team.name} has only ${formatCurrency(team.remaining_purse, sym)} left.`
                  : `${team.name} will have ${formatCurrency(team.remaining_purse - amount, sym)} left.`}
              </p>
            )}
          </>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
        )}
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 rounded-lg btn-secondary text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!ready || busy}
            className="px-5 py-2 rounded-lg btn-primary text-sm disabled:opacity-40"
          >
            {busy ? "Saving..." : toUnsold ? "Change to Unsold" : "Change to Sold"}
          </button>
        </div>
      </form>
    </div>
  );
};
