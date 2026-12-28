import React, { useState } from "react";
import { KeyRound, Save, X } from "lucide-react";
import { api, extractErrorMessage } from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import { User } from "../../types";
import { PasswordInput } from "../PasswordInput";

export const OrganizerCredentialsCard: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user, updateSession } = useAuth();
  const [currentEmail, setCurrentEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!newEmail.trim() && !newPassword) {
      setError("Please enter a new email or a new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation password do not match.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ detail: string; token: string; user: User }>(
        "/auth/organizer-credentials/",
        {
          current_email: currentEmail.trim(),
          current_password: currentPassword,
          new_email: newEmail.trim(),
          new_password: newPassword,
          confirm_password: confirmPassword,
        }
      );
      updateSession(res.data.token, res.data.user);
      setCurrentEmail("");
      setCurrentPassword("");
      setNewEmail("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(res.data.detail);
    } catch (err) {
      setError(extractErrorMessage(err, "Could not update your login details."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="surface-card rounded-2xl p-6 space-y-4 border border-amber-300/80">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-amber-800" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f2147]">
              Change Login Email &amp; Password
            </h2>
            <p className="text-xs text-[#4a5d80]">
              Signed in as <strong>{user?.email || user?.username}</strong>. Other devices will be signed out.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-semibold">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <legend className="font-bold text-sm text-[#163d8a] mb-2">Step 1: Enter your current login</legend>
          <div>
            <label className="field-label" htmlFor="org-current-email">Current Email *</label>
            <input
              id="org-current-email"
              type="email"
              required
              autoComplete="username"
              value={currentEmail}
              onChange={(e) => setCurrentEmail(e.target.value)}
              placeholder="Enter current email"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="org-current-password">Current Password *</label>
            <PasswordInput
              id="org-current-password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
            />
          </div>
        </fieldset>
        <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <legend className="font-bold text-sm text-[#163d8a] mb-2">Step 2: Enter your new login</legend>
          <div className="md:col-span-2">
            <label className="field-label" htmlFor="org-new-email">New Email (leave blank to keep current)</label>
            <input
              id="org-new-email"
              type="email"
              autoComplete="off"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Enter new email"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="org-new-password">New Password (leave blank to keep current)</label>
            <PasswordInput
              id="org-new-password"
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 6 characters"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="org-confirm-password">Confirm New Password</label>
            <PasswordInput
              id="org-confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
        </fieldset>
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl btn-secondary text-sm">
            Close
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl btn-primary text-sm inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {saving ? "Updating..." : "Save Login Details"}
          </button>
        </div>
      </form>
    </section>
  );
};
