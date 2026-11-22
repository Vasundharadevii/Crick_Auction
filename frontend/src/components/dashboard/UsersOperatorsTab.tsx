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
  can_control_auction: boolean;
  can_approve_registrations: boolean;
  can_manage_payments: boolean;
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
      // ignore if user is not organizer/admin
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
      setNewUser({ username: "", email: "", first_name: "", last_name: "", password: "", role: "OPERATOR" });
      setNotice("User created and granted operator access!");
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
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-cyan-300">
          <ShieldCheck className="w-5 h-5" />
          <h3 className="font-display text-xl font-bold text-white">Assigned Auction Operators</h3>
        </div>
        {error && <div className="text-xs text-red-300">{error}</div>}
        {notice && <div className="text-xs text-emerald-300">{notice}</div>}

        <div className="space-y-2">
          {perms.map((p) => (
            <div
              key={p.id}
              className="p-3 rounded-xl bg-[#040d24] border border-cyan-400/20 flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-white text-sm">
                  {p.user_full_name}{" "}
                  <span className="text-xs text-cyan-400 font-mono">@{p.username}</span>
                </div>
                <div className="text-[11px] text-slate-400">{p.user_email}</div>
              </div>
              <button
                onClick={() => handleRemovePerm(p.id)}
                className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500 text-red-300 hover:text-white"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {perms.length === 0 && (
            <p className="text-xs text-slate-400">No additional operators assigned yet.</p>
          )}
        </div>

        <form onSubmit={handleAssign} className="pt-2 flex gap-2">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-xs text-white"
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
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs"
          >
            Assign
          </button>
        </form>
      </div>

      <form onSubmit={handleCreateUser} className="glass-card rounded-2xl p-6 space-y-3.5">
        <div className="flex items-center gap-2 text-cyan-300">
          <UserPlus className="w-5 h-5" />
          <h3 className="font-display text-xl font-bold text-white">Create New Operator / User</h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input
            required
            placeholder="First Name *"
            value={newUser.first_name}
            onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          />
          <input
            placeholder="Last Name"
            value={newUser.last_name}
            onChange={(e) => setNewUser({ ...newUser, last_name: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          />
          <input
            required
            placeholder="Username *"
            value={newUser.username}
            onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          />
          <input
            required
            type="email"
            placeholder="Email *"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder="Password (min 6) *"
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          />
          <select
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
          >
            <option value="OPERATOR">Auction Operator</option>
            <option value="ORGANIZER">Organizer</option>
          </select>
        </div>
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-xs font-bold uppercase tracking-wider"
        >
          Create & Assign to Tournament
        </button>
      </form>
    </div>
  );
};
