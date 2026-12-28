import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Save, Search, Trash2, Users } from "lucide-react";
import { api, extractErrorMessage } from "../../services/api";
import { User } from "../../types";
import { ConfirmModal } from "../ConfirmModal";
import { PasswordInput } from "../PasswordInput";

/** Platform Admin only: view, change and delete the login accounts of organizers and operators. */
export const AdminAccountsSection: React.FC<{ onChanged: () => void }> = ({ onChanged }) => {
  const [accounts, setAccounts] = useState<User[] | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<User | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deleting, setDeleting] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get<User[]>("/auth/users/");
      setAccounts(res.data.filter((u) => u.role !== "ADMIN"));
    } catch (err) {
      setError(extractErrorMessage(err, "Could not load accounts."));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (u: User) => {
    setEditing(u);
    setNewEmail("");
    setNewPassword("");
    setError("");
    setNotice("");
  };

  const run = async (action: () => Promise<string>, fallback: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice(await action());
      await load();
      onChanged();
    } catch (err) {
      setError(extractErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    run(async () => {
      const res = await api.post<{ detail: string }>(`/auth/users/${editing.id}/set-credentials/`, {
        new_email: newEmail.trim(),
        new_password: newPassword,
      });
      setEditing(null);
      return res.data.detail;
    }, "Could not change this login.");
  };

  const handleDelete = () => {
    const target = deleting;
    if (!target || busy) return;
    setDeleting(null);
    run(async () => {
      await api.delete(`/auth/users/${target.id}/`);
      if (editing?.id === target.id) setEditing(null);
      return `Account ${target.email || target.username} deleted.`;
    }, "Could not delete this account.");
  };

  const q = query.trim().toLowerCase();
  const shown = (accounts || []).filter((u) =>
    [u.email, u.username, u.full_name, u.organization_name, u.phone].some((v) =>
      (v || "").toLowerCase().includes(q)
    )
  );

  return (
    <section className="surface-card rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-blue-800" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f2147]">
              Organizer Logins ({accounts?.length ?? 0})
            </h2>
            <p className="text-xs text-[#4a5d80]">
              Change or delete any organizer or operator login. Saved passwords are encrypted and cannot be
              shown, but you can set a new one.
            </p>
          </div>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email or phone"
            aria-label="Search accounts"
            className="field-input"
            style={{ paddingLeft: "2.25rem" }}
          />
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-semibold">
          {notice}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="p-6 rounded-xl surface-muted text-center text-sm text-[#354c73]">
          {accounts === null ? "Loading accounts..." : "No accounts found."}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((u) => (
            <div key={u.id} className="p-4 rounded-xl bg-[#fffdf8] border border-[#d8cfbe] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-base font-bold text-[#0f2147]">
                    {u.organization_name || u.full_name}{" "}
                    <span className="text-[11px] font-bold text-[#8a5d07] uppercase">
                      {u.role}
                      {u.approval_status && u.approval_status !== "APPROVED" ? ` • ${u.approval_status}` : ""}
                    </span>
                  </div>
                  <div className="text-sm text-[#354c73] mt-0.5 break-all">
                    Email: <strong>{u.email || "—"}</strong> • Username: <strong>{u.username}</strong> • Phone:{" "}
                    <strong>{u.phone || "—"}</strong>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => (editing?.id === u.id ? setEditing(null) : startEdit(u))}
                    className="px-3.5 py-2 rounded-lg surface-gold hover:bg-amber-100 text-amber-900 font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-4 h-4" /> Change Email &amp; Password
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleting(u)}
                    className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                </div>
              </div>

              {editing?.id === u.id && (
                <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#e4dccb]">
                  <div>
                    <label className="field-label" htmlFor="acc-email">New Email (leave blank to keep current)</label>
                    <input
                      id="acc-email"
                      type="email"
                      autoComplete="off"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder={u.email || "Enter new email"}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="acc-password">New Password (leave blank to keep current)</label>
                    <PasswordInput
                      id="acc-password"
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end gap-2.5">
                    <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg btn-secondary text-sm">
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy || (!newEmail.trim() && !newPassword)}
                      className="px-4 py-2 rounded-lg btn-primary text-sm inline-flex items-center gap-2 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" /> {busy ? "Saving..." : "Save New Login"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleting)}
        title="Delete this account?"
        message={`${deleting?.email || deleting?.username} will be permanently deleted and can no longer sign in. Their tournaments and players stay on the site, managed by the admin only. This cannot be undone.`}
        confirmLabel="Delete Account"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
};
