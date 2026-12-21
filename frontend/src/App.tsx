import React, { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { HomePage } from "./pages/HomePage";
const TournamentPublicPage = lazy(() => import("./pages/TournamentPublicPage").then((m) => ({ default: m.TournamentPublicPage })));
const TeamRegisterPage = lazy(() => import("./pages/TeamRegisterPage").then((m) => ({ default: m.TeamRegisterPage })));
const PlayerRegisterPage = lazy(() => import("./pages/PlayerRegisterPage").then((m) => ({ default: m.PlayerRegisterPage })));
const RegistrationStatusPage = lazy(() => import("./pages/RegistrationStatusPage").then((m) => ({ default: m.RegistrationStatusPage })));
const TeamProfilePage = lazy(() => import("./pages/TeamProfilePage").then((m) => ({ default: m.TeamProfilePage })));
const LoginPage = lazy(() => import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const AdminLoginPage = lazy(() => import("./pages/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage })));
const AdminPortalPage = lazy(() => import("./pages/AdminPortalPage").then((m) => ({ default: m.AdminPortalPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const CreateTournamentPage = lazy(() => import("./pages/CreateTournamentPage").then((m) => ({ default: m.CreateTournamentPage })));
const TournamentManagePage = lazy(() => import("./pages/TournamentManagePage").then((m) => ({ default: m.TournamentManagePage })));
const LiveAuctionPage = lazy(() => import("./pages/LiveAuctionPage").then((m) => ({ default: m.LiveAuctionPage })));
const LiveOverlayPage = lazy(() => import("./pages/LiveOverlayPage").then((m) => ({ default: m.LiveOverlayPage })));

declare const __APP_VERSION__: string | undefined;

const AppVersionGuard: React.FC = () => {
  useEffect(() => {
    // Unregister any legacy service workers so users never stay stuck on old cached bundles
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
    }

    const currentVersion = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "";
    if (!currentVersion || import.meta.env.DEV) return;

    const checkLatestVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.version && data.version !== "dev" && data.version !== currentVersion) {
          const reloadKey = `cricbid_reloaded_${data.version}`;
          if (!sessionStorage.getItem(reloadKey)) {
            sessionStorage.setItem(reloadKey, "1");
            window.location.reload();
          }
        }
      } catch {
        // non-fatal
      }
    };

    const onFocus = () => checkLatestVersion();
    window.addEventListener("focus", onFocus);
    const intervalId = window.setInterval(checkLatestVersion, 90000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(intervalId);
    };
  }, []);

  return null;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppVersionGuard />
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
              Loading...
            </div>
          }
        >
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/tournaments/:tournamentId" element={<TournamentPublicPage />} />
          <Route path="/register/team/:token" element={<TeamRegisterPage />} />
          <Route path="/register/player/:token" element={<PlayerRegisterPage />} />
          <Route path="/registration-status" element={<RegistrationStatusPage />} />
          <Route path="/teams/:teamId" element={<TeamProfilePage />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Separate Platform Administrator Login & Portal */}
          <Route path="/admin-login" element={<AdminLoginPage />} />
          <Route path="/admin-portal" element={<AdminPortalPage />} />

          {/* Organizer Dashboard Routes */}
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/dashboard/tournaments/new" element={<CreateTournamentPage />} />
          <Route path="/dashboard/tournaments/:tournamentId" element={<TournamentManagePage />} />

          {/* Unified Common Live Auction Route (same screen for operator & viewers) */}
          <Route path="/auction/:tournamentId" element={<LiveAuctionPage />} />
          <Route path="/auction/:tournamentId/operator" element={<LiveAuctionPage />} />
          <Route path="/auction/:tournamentId/display" element={<LiveAuctionPage />} />

          {/* Transparent OBS Studio / YouTube Live Broadcast Overlay (Display Only) */}
          <Route path="/auction/:tournamentId/live-overlay" element={<LiveOverlayPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
