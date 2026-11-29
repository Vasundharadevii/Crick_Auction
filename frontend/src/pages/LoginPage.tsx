import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Trophy, LogIn, UserPlus, Clock, Building2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { extractErrorMessage } from "../services/api";
import { MainLayout } from "../layouts/MainLayout";
import { PasswordInput } from "../components/PasswordInput";

export const LoginPage: React.FC = () => {
  const { user, loading: authLoading, login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get("next");
  const safeNextPath =
    nextPath &&
    nextPath.startsWith("/") &&
    !nextPath.startsWith("/admin-portal") &&
    !nextPath.startsWith("/admin-login")
      ? nextPath
      : null;

  const [mode, setMode] = useState<"login" | "register">("login");
  const [organizationName, setOrganizationName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [error, setError] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user?.role === "ORGANIZER") {
      navigate(safeNextPath || "/dashboard", { replace: true });
    }
  }, [authLoading, user, safeNextPath, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setPendingMessage("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(username.trim(), password);
        navigate(safeNextPath || "/dashboard", { replace: true });
      } else {
        if (!organizationName.trim()) {
          setError("Organization name is required.");
          setSubmitting(false);
          return;
        }
        const res = await register({
          organization_name: organizationName.trim(),
          first_name: firstName.trim(),
          email: email.trim(),
          password,
        });
        if (res.pending_approval) {
          setPendingMessage(
            res.detail || "Your organization is awaiting platform administrator approval."
          );
          setOrganizationName("");
          setFirstName("");
          setEmail("");
          setPassword("");
          return;
        }
        navigate("/dashboard");
      }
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
            <div className="w-12 h-12 rounded-xl bg-blue-800 flex items-center justify-center mx-auto shadow-sm ring-1 ring-amber-400/50">
              <Trophy className="w-6 h-6 text-amber-300" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0f2147] mt-3">
              {mode === "login" ? "Organizer Sign In" : "Register Your Organization"}
            </h1>
            <p className="text-sm text-[#354c73] mt-1">
              {mode === "login"
                ? "Sign in with your approved organizer email and password."
                : "Register your cricket organization to host tournaments and live auctions."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 surface-muted p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
                setPendingMessage("");
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                mode === "login"
                  ? "bg-[#fffdf8] text-[#14377a] shadow-sm border border-[#d8cfbe]"
                  : "text-[#354c73] hover:text-[#0f2147]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setPendingMessage("");
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                mode === "register"
                  ? "bg-[#fffdf8] text-[#14377a] shadow-sm border border-[#d8cfbe]"
                  : "text-[#354c73] hover:text-[#0f2147]"
              }`}
            >
              Register Organization
            </button>
          </div>

          {pendingMessage ? (
            <div className="surface-gold rounded-2xl p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6 text-amber-800" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#0f2147]">
                Registration Submitted
              </h2>
              <p className="text-sm font-medium text-[#4a3910] leading-relaxed">
                {pendingMessage}
              </p>
              <p className="text-xs text-[#614d1c]">
                Once approved, you can sign in anytime using your email and password to create tournaments.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPendingMessage("");
                  setMode("login");
                }}
                className="w-full py-2.5 rounded-xl btn-primary text-sm"
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <>
                    <div>
                      <label className="field-label">
                        Organization Name <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-[#5a6c8c] absolute left-3.5 top-3.5 pointer-events-none" />
                        <input
                          required
                          value={organizationName}
                          onChange={(e) => setOrganizationName(e.target.value)}
                          placeholder="e.g. Hyderabad Cricket Association"
                          className="field-input pl-10"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="field-label">Contact Person Name</label>
                      <input
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="e.g. Rajesh Verma"
                        className="field-input"
                      />
                    </div>
                  </>
                )}

                {mode === "login" ? (
                  <div>
                    <label className="field-label">
                      Email or Username <span className="text-red-600">*</span>
                    </label>
                    <input
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your email or username"
                      className="field-input"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="field-label">
                      Organization Email <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="organizer@example.com"
                      className="field-input"
                    />
                  </div>
                )}

                <div>
                  <label className="field-label">
                    Password <span className="text-red-600">*</span>
                  </label>
                  <PasswordInput
                    required
                    minLength={6}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                {mode === "register" && (
                  <p className="text-xs text-[#4a5d80] leading-relaxed">
                    New organization accounts are reviewed by the platform administrator before first login.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl btn-primary text-sm flex items-center justify-center gap-2"
                >
                  {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {submitting
                    ? "Please wait..."
                    : mode === "login"
                    ? "Sign In"
                    : "Register Organization"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </MainLayout>
  );
};
