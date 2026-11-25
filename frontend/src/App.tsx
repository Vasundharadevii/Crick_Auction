import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { HomePage } from "./pages/HomePage";
import { TournamentPublicPage } from "./pages/TournamentPublicPage";
import { TeamRegisterPage } from "./pages/TeamRegisterPage";
import { PlayerRegisterPage } from "./pages/PlayerRegisterPage";
import { RegistrationStatusPage } from "./pages/RegistrationStatusPage";
import { TeamProfilePage } from "./pages/TeamProfilePage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { CreateTournamentPage } from "./pages/CreateTournamentPage";
import { TournamentManagePage } from "./pages/TournamentManagePage";
import { LiveAuctionPage } from "./pages/LiveAuctionPage";

export const App: React.FC = () => {
  return (
    <AuthProvider>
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

          {/* Organizer Dashboard Routes */}
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/dashboard/tournaments/new" element={<CreateTournamentPage />} />
          <Route path="/dashboard/tournaments/:tournamentId" element={<TournamentManagePage />} />

          {/* Unified Common Live Auction Route (same screen for operator & viewers) */}
          <Route path="/auction/:tournamentId" element={<LiveAuctionPage />} />
          <Route path="/auction/:tournamentId/operator" element={<LiveAuctionPage />} />
          <Route path="/auction/:tournamentId/display" element={<LiveAuctionPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
