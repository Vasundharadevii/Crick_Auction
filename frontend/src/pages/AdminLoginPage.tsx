import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, LogIn } from "lucide-react";
import { extractErrorMessage } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { MainLayout } from "../layouts/MainLayout";
import { PasswordInput } from "../components/PasswordInput";

export const AdminLoginPage: React.FC = () => {
  const { user, loading: authLoading, adminLogin } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isAdmin = Boolean(user && user.role === "ADMIN");

  useEffect(() => {
    if (!authLoading && isAdmin) {
      navigate("/admin-portal", { replace: true });
    }
  }, [authLoading, isAdmin, navigate]);

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setSubmitting(true);
    try {
      await adminLogin(username.trim(), password);
      setUsername("");
      setPassword("");
      navigate("/admin-portal", { replace: true });
    } catch (err: any) {
      setLoginError(extractErrorMessage(err, "Administrator sign in failed."));
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <MainLayout>
        <div className="max-w-md mx-auto px-4 py-16 text-center text-[#354c73]">
          Loading administrator sign in...
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="surface-elevated rounded-2xl p-7">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-xl bg-[#0f2147] flex items-center justify-center mx-auto shadow-sm ring-1 ring-amber-400/60">
              <ShieldCheck className="w-6 h-6 text-amber-300" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0f2147] mt-3">
              Admin Sign In
            </h1>
            <p className="text-sm text-[#354c73] mt-1">
              Sign in with your administrator email and password to manage platform approvals.
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
              {loginError}
            </div>
          )}

          <form onSubmit={handleAdminSignIn} className="space-y-4">
            <div>
              <label className="field-label">
                Admin Email or Username <span className="text-red-600">*</span>
              </label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter administrator email or username"
                className="field-input"
              />
            </div>

            <div>
              <label className="field-label">
                Password <span className="text-red-600">*</span>
              </label>
              <PasswordInput
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl btn-primary text-sm flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? "Signing in..." : "Sign In as Admin"}
            </button>
          </form>
        </div>
      </div>
    </MainLayout>
  );
};
