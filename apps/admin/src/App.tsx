import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AdminLayout } from './components/AdminLayout';
import { AdminProtectedRoute } from './components/AdminProtectedRoute';
import { ThemeProvider } from './context/ThemeContext';
import { AdminSettingsPage } from './pages/AdminSettingsPage';
import { LoginPage } from './pages/LoginPage';
import { MobileAnnouncementsPage } from './pages/MobileAnnouncementsPage';
import { MobileAppearancePage } from './pages/MobileAppearancePage';
import { MobileAuditLogsPage } from './pages/MobileAuditLogsPage';
import { MobileFeatureFlagsPage } from './pages/MobileFeatureFlagsPage';
import { MobileFleetPage } from './pages/MobileFleetPage';
import { MobileHomeLayoutPage } from './pages/MobileHomeLayoutPage';
import { MobileNavigationPage } from './pages/MobileNavigationPage';
import { MobileVersionsPage } from './pages/MobileVersionsPage';
import { BillingPlansPage } from './pages/BillingPlansPage';
import { PlatformOverviewPage } from './pages/PlatformOverviewPage';
import { SupportTicketsPage } from './pages/SupportTicketsPage';
import { UsersManagementPage } from './pages/UsersManagementPage';
import { WebDomainsPage } from './pages/WebDomainsPage';
import { WebServersPage } from './pages/WebServersPage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AdminLayout>
          <Routes>
            {/* Public Login Route */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected Admin Routes */}
            <Route element={<AdminProtectedRoute />}>
              {/* Overview */}
              <Route path="/" element={<PlatformOverviewPage />} />

              {/* Users Management (Dedicated Website & Mobile tabs) */}
              <Route path="/users" element={<UsersManagementPage />} />

              {/* Website Platform Management */}
              <Route path="/domains" element={<WebDomainsPage />} />
              <Route path="/servers" element={<WebServersPage />} />

              {/* Mobile Application Management */}
              <Route path="/mobile-fleet" element={<MobileFleetPage />} />
              <Route path="/appearance" element={<MobileAppearancePage />} />
              <Route path="/features" element={<MobileFeatureFlagsPage />} />
              <Route path="/home-layout" element={<MobileHomeLayoutPage />} />
              <Route path="/navigation" element={<MobileNavigationPage />} />
              <Route path="/announcements" element={<MobileAnnouncementsPage />} />
              <Route path="/versions" element={<MobileVersionsPage />} />

              {/* Operations & System */}
              <Route path="/billing" element={<BillingPlansPage />} />
              <Route path="/tickets" element={<SupportTicketsPage />} />
              <Route path="/audit-logs" element={<MobileAuditLogsPage />} />
              <Route path="/settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Catch-all redirect */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AdminLayout>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default App;
