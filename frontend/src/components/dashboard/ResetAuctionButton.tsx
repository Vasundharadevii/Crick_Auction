import React, { useState } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { api, extractErrorMessage } from "../../services/api";
import { Player, Tournament } from "../../types";

interface Props {
  tournament: Tournament;
  players: Player[];
  onReset: () => void;
}

/** Full auction restart for a real tournament. Requires typing RESET because it cannot be undone. */
export const ResetAuctionButton: React.FC<Props> = ({ tournament, players, onReset }) => {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const soldCount = players.filter((p) => p.auction_status === "SOLD" && !p.is_pre_purchased).length;
  const confirmed = typed.trim().toUpperCase() === "RESET";

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped("");
    setError("");
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/auction/${tournament.id}/reset/`, { confirm: "RESET" });
      setOpen(false);
      setTyped("");
      onReset();
      alert("Auction reset. It is ready to start again from the first player.");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not reset the auction."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Clear all sales and bids and start this auction again from the beginning"
        className="px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold inline-flex items-center gap-1.5"
      >
        <RotateCcw className="w-4 h-4" /> Reset Auction
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReset}
            role="dialog"
            aria-modal="true"
            aria-label="Reset auction"
            className="surface-elevated rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-700" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Reset the full auction?
              </h3>
            </div>
            <div className="text-sm text-slate-600 space-y-2">
              <p>
                <strong className="text-slate-900">{tournament.name}</strong> will start again from the
                first player. All bids and <strong className="text-red-700">{soldCount} sold player(s)</strong>{" "}
                will be cleared, and every team gets that money back.
              </p>
              <p>
                Teams, players, photos, payments and pre-purchased players are kept. This cannot be undone,
                so download the results first if you need them.
              </p>
              {tournament.status === "LIVE" && (
                <p className="font-semibold text-red-700">This auction is live right now.</p>
              )}
            </div>
            <div>
              <label className="field-label" htmlFor="reset-confirm">
                Type RESET to confirm
              </label>
              <input
                id="reset-confirm"
                autoFocus
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="field-input"
              />
            </div>
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
            )}
            <div className="flex justify-end gap-2.5">
              <button type="button" onClick={close} disabled={busy} className="px-4 py-2 rounded-lg btn-secondary text-sm">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!confirmed || busy}
                className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-40"
              >
                {busy ? "Resetting..." : "Reset Auction"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
