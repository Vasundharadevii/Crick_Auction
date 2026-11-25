import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trophy, LogIn, UserPlus } from "lucide-react";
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

  return (
    <MainLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="surface-elevated rounded-2xl p-7">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-xl bg-teal-700 flex items-center justify-center mx-auto shadow-sm">
              <Trophy className="w-6 h-6 text-white" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 mt-3">
              {mode === "login" ? "Sign In to CricBid" : "Create Organizer Account"}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage tournaments, approve registrations, and conduct live auctions.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                mode === "login"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                mode === "register"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">
                    First Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">Last Name</label>
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="field-input"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="field-label">
                {mode === "login" ? "Email or Username" : "Username"}{" "}
                <span className="text-red-600">*</span>
              </label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="field-input"
              />
            </div>

            {mode === "register" && (
              <>
                <div>
                  <label className="field-label">
                    Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">
                    Account Role <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="field-input"
                  >
                    <option value="ORGANIZER">Tournament Organizer (Requires Admin Approval)</option>
                    <option value="OPERATOR">Auction Operator</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="field-label">
                Password <span className="text-red-600">*</span>
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </MainLayout>
  );
};
