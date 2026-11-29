import React, { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { HomePage } from "./pages/HomePage";
import { TournamentPublicPage } from "./pages/TournamentPublicPage";
import { TeamRegisterPage } from "./pages/TeamRegisterPage";
import { PlayerRegisterPage } from "./pages/PlayerRegisterPage";
import { RegistrationStatusPage } from "./pages/RegistrationStatusPage";
import { TeamProfilePage } from "./pages/TeamProfilePage";
import { LoginPage } from "./pages/LoginPage";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { AdminPortalPage } from "./pages/AdminPortalPage";
import { DashboardPage } from "./pages/DashboardPage";
import { CreateTournamentPage } from "./pages/CreateTournamentPage";
import { TournamentManagePage } from "./pages/TournamentManagePage";
import { LiveAuctionPage } from "./pages/LiveAuctionPage";
import { LiveOverlayPage } from "./pages/LiveOverlayPage";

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
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
