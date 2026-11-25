import React, { useEffect, useState } from "react";
import { UserPlus, Trash2, ShieldCheck } from "lucide-react";
import { api, extractErrorMessage } from "../../services/api";
import { Tournament, User } from "../../types";

interface OperatorPerm {
  id: number;
  tournament: number;
  user: number;
  username: string;
  user_full_name: string;
  user_email: string;
}

interface Props {
  tournament: Tournament;
}

export const UsersOperatorsTab: React.FC<Props> = ({ tournament }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [perms, setPerms] = useState<OperatorPerm[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [newUser, setNewUser] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    password: "",
    role: "OPERATOR",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    try {
      const [uRes, pRes] = await Promise.all([
        api.get<User[]>("/auth/users/"),
        api.get<OperatorPerm[]>(`/operator-permissions/?tournament=${tournament.id}`),
      ]);
      setUsers(uRes.data);
      setPerms(pRes.data);
    } catch {
      // ignore if user does not have user-management permission
    }
  };

  useEffect(() => {
    load();
  }, [tournament.id]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setError("");
    setNotice("");
    try {
      await api.post("/operator-permissions/", {
        tournament: tournament.id,
        user: Number(selectedUserId),
        can_control_auction: true,
        can_approve_registrations: true,
        can_manage_payments: true,
      });
      setSelectedUserId("");
      setNotice("Operator assigned to tournament!");
      load();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not assign operator."));
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await api.post<User>("/auth/users/", newUser);
      await api.post("/operator-permissions/", {
        tournament: tournament.id,
        user: res.data.id,
        can_control_auction: true,
      });
      setNewUser({
        username: "",
        email: "",
        first_name: "",
        last_name: "",
        password: "",
        role: "OPERATOR",
      });
      setNotice("Operator account created and assigned!");
      load();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not create user."));
    }
  };

  const handleRemovePerm = async (id: number) => {
    await api.delete(`/operator-permissions/${id}/`);
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-teal-700">
          <ShieldCheck className="w-5 h-5" />
          <h3 className="font-display text-lg font-bold text-slate-900">
            Assigned Auction Operators
          </h3>
        </div>
        {error && <div className="text-sm text-red-600">{error}</div>}
        {notice && <div className="text-sm text-emerald-700 font-medium">{notice}</div>}

        <div className="space-y-2">
          {perms.map((p) => (
            <div
              key={p.id}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
            >
              <div>
                <div className="font-semibold text-slate-900 text-sm">
                  {p.user_full_name}{" "}
                  <span className="text-xs text-teal-700 font-mono">@{p.username}</span>
                </div>
                <div className="text-xs text-slate-500">{p.user_email}</div>
              </div>
              <button
                onClick={() => handleRemovePerm(p.id)}
                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {perms.length === 0 && (
            <p className="text-sm text-slate-500">No additional operators assigned yet.</p>
          )}
        </div>

        <form onSubmit={handleAssign} className="pt-2 flex gap-2">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="field-input py-2 text-sm flex-1"
          >
            <option value="">Assign Existing User...</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} (@{u.username} — {u.role})
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm"
          >
            Assign
          </button>
        </form>
      </div>

      <form onSubmit={handleCreateUser} className="surface-card rounded-2xl p-6 space-y-3.5">
        <div className="flex items-center gap-2 text-teal-700">
          <UserPlus className="w-5 h-5" />
          <h3 className="font-display text-lg font-bold text-slate-900">
            Create New Operator Account
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input
            required
            placeholder="First Name *"
            value={newUser.first_name}
            onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })}
            className="field-input"
          />
          <input
            placeholder="Last Name"
            value={newUser.last_name}
            onChange={(e) => setNewUser({ ...newUser, last_name: e.target.value })}
            className="field-input"
          />
          <input
            required
            placeholder="Username *"
            value={newUser.username}
            onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            className="field-input"
          />
          <input
            required
            type="email"
            placeholder="Email *"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            className="field-input"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder="Password (min 6) *"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            className="field-input"
          />
          <select
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
            className="field-input"
          >
            <option value="OPERATOR">Auction Operator</option>
            <option value="ORGANIZER">Organizer</option>
          </select>
        </div>
        <button
          type="submit"
          className="w-full py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm"
        >
          Create & Assign to Tournament
        </button>
      </form>
    </div>
  );
};
