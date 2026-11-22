import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trophy, LogIn, UserPlus, Sparkles } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { extractErrorMessage } from "../services/api";
import { MainLayout } from "../layouts/MainLayout";

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState("ORGANIZER");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(username, password);
      } else {
        await register({
          username,
          password,
          email,
          first_name: firstName,
          last_name: lastName,
          role,
        });
      }
      navigate("/dashboard");
    } catch (err: any) {
      setError(extractErrorMessage(err, "Authentication failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (u: string) => {
    setMode("login");
    setUsername(u);
    setPassword("cricbid123");
  };

  return (
    <MainLayout>
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="glass-card rounded-2xl p-7 border-cyan-400/30">
          <div className="text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center mx-auto shadow-neon-cyan">
              <Trophy className="w-7 h-7 text-slate-950" />
            </div>
            <h1 className="font-display text-2xl font-bold text-white mt-3">
              {mode === "login" ? "Sign In to CricBid" : "Create Organizer Account"}
            </h1>
            <p className="text-xs text-blue-200/75 mt-1">
              Manage tournaments, approve registrations & control live auctions
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 bg-[#040c22] p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`py-2 rounded-lg text-xs font-bold uppercase ${
                mode === "login" ? "bg-cyan-500 text-slate-950" : "text-slate-300"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`py-2 rounded-lg text-xs font-bold uppercase ${
                mode === "register" ? "bg-cyan-500 text-slate-950" : "text-slate-300"
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-blue-200 mb-1">First Name</label>
                  <input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Last Name</label>
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs text-blue-200 mb-1">
                {mode === "login" ? "Username or Email" : "Username"}
              </label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
              />
            </div>

            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blue-200 mb-1">Account Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
                  >
                    <option value="ORGANIZER">Tournament Organizer (Requires Admin Approval)</option>
                    <option value="OPERATOR">Auction Operator</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs text-blue-200 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#040c22] border border-cyan-400/25 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-display font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2 shadow-neon-cyan transition disabled:opacity-50"
            >
              {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>

          {/* Demo Accounts Quick-Fill */}
          <div className="mt-6 pt-5 border-t border-cyan-400/15">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
              <Sparkles className="w-3.5 h-3.5" /> Demo Credentials (Quick Fill)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("organizer")}
                className="px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs text-amber-200 font-semibold"
              >
                Organizer Demo
              </button>
              <button
                type="button"
                onClick={() => fillDemo("operator")}
                className="px-3 py-2 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/35 text-xs text-cyan-200 font-semibold"
              >
                Operator Demo
              </button>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};
