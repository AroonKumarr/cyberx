import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AuthRouteSync } from "@/components/auth/AuthRouteSync";
import LandingPage from "./pages/LandingPage";
import Index from "./pages/Index";
import LoginPage from "./pages/LoginPage";
import OperationsPage from "./pages/OperationsPage";
import AdminDashboard from "./pages/AdminDashboard";
import UsersDashboard from "./pages/UsersDashboard";
import AgentsDashboard from "./pages/AgentsDashboard";
import UserManagement from "./pages/UserManagement";
import CompliancePage from "./pages/CompliancePage";
import RisksPage from "./pages/RisksPage";
import ReportsPage from "./pages/ReportsPage";
import DigitalTwinPage from "./pages/DigitalTwinPage";
import AdvisorsPage from "./pages/AdvisorsPage";
import PoliciesPage from "./pages/PoliciesPage";
import PlaybooksPage from "./pages/PlaybooksPage";
import SettingsPage from "./pages/SettingsPage";
import ConversXCISOPage from "./pages/ConversXCISOPage";
import ConversXMultiAgentPage from "./pages/ConversXMultiAgentPage";
import NotFound from "./pages/NotFound";

// AdvisorX pages
import AlliesLandingPage from "./pages/cyberx-allies/AlliesLandingPage";
import { AdvisorsDashboardPage } from "./pages/cyberx-allies/AdvisorsDashboardPage";
import { MultiAgentChatPage } from "./pages/cyberx-allies/MultiAgentChatPage";
import { CISOAdvisorPage } from "./pages/cyberx-allies/CISOAdvisorPage";
import { AdvisorBuilderPage } from "./pages/cyberx-allies/AdvisorBuilderPage";
import { MBTITestPage } from "./pages/cyberx-allies/MBTITestPage";
import { PsychometricTestPage } from "./pages/cyberx-allies/PsychometricTestPage";
import { TeamDigitalTwinPage } from "./pages/cyberx-allies/TeamDigitalTwinPage";
import { CollectiveMemoryPage } from "./pages/cyberx-allies/CollectiveMemoryPage";
import { AdvisorMarketplacePage } from "./pages/cyberx-allies/AdvisorMarketplacePage";
import { AdvisorAnalyticsPage } from "./pages/cyberx-allies/AdvisorAnalyticsPage";
import { IntegrationPanelPage } from "./pages/cyberx-allies/IntegrationPanelPage";
import { GovernancePanelPage } from "./pages/cyberx-allies/GovernancePanelPage";
import { ProactiveNotificationsPage } from "./pages/cyberx-allies/ProactiveNotificationsPage";
import { InstallPage as AlliesInstallPage } from "./pages/cyberx-allies/InstallPage";
import { AdminTwinAssignmentPage } from "./pages/cyberx-allies/AdminTwinAssignmentPage";
import { TwinMemoryPage } from "./pages/cyberx-allies/TwinMemoryPage";
import { OrgChartPage } from "./pages/cyberx-allies/OrgChartPage";
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter basename="/demos/cyberx">
        <AuthProvider>
          <AuthRouteSync />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Index />
                </ProtectedRoute>
              }
            />
            {/* ConversX Advisor */}
            <Route
              path="/conversx/ciso"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <ConversXCISOPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/conversx/multi-agent"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <ConversXMultiAgentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/operations"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <OperationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requiredRoles={["admin"]}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/users"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <UsersDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/agents"
              element={
                <ProtectedRoute>
                  <AgentsDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/user-management"
              element={
                <ProtectedRoute requiredRoles={["admin"]}>
                  <UserManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/compliance"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "auditor", "executive"]}>
                  <CompliancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/risks"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "auditor", "executive"]}>
                  <RisksPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "auditor", "executive"]}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/simulation"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <DigitalTwinPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisors"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <AdvisorsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/policies"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "auditor"]}>
                  <PoliciesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/playbooks"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <PlaybooksPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute requiredRoles={["admin"]}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}

            {/* ===== AdvisorX Module (now uses main CyberX auth) ===== */}
            <Route path="/advisorx" element={<AlliesLandingPage />} />
            <Route
              path="/advisorx/install"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <AlliesInstallPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/dashboard"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <AdvisorsDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/chat"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <MultiAgentChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/chat-ciso"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <CISOAdvisorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/builder"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <AdvisorBuilderPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/builder/mbti"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <MBTITestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/builder/psychometric"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <PsychometricTestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/team-twin"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <TeamDigitalTwinPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/memory"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <CollectiveMemoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/marketplace"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <AdvisorMarketplacePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/analytics"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso"]}>
                  <AdvisorAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/integrations"
              element={
                <ProtectedRoute requiredRoles={["admin"]}>
                  <IntegrationPanelPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/governance"
              element={
                <ProtectedRoute requiredRoles={["admin"]}>
                  <GovernancePanelPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/notifications"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <ProactiveNotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/twin-admin"
              element={
                <ProtectedRoute requiredRoles={["admin"]}>
                  <AdminTwinAssignmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/twin-memory"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <TwinMemoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/advisorx/advisors/org-chart"
              element={
                <ProtectedRoute requiredRoles={["admin", "ciso", "soc", "operational"]}>
                  <OrgChartPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
