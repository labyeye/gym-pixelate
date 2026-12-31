import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useUsageTracker } from "@/hooks/useUsageTracker";
import { useNestoReturn } from "@/hooks/useNestoReturn";
import TermsGate from "@/components/TermsGate";
import {
  BrowserRouter,
  Route,
  Routes,
  Navigate,
  useLocation,
} from "react-router-dom";
import { TopLoader } from "@/components/ui/TopLoader";
import { pathEnabled } from "@/config/modules";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import IntroOnboarding from "@/components/IntroOnboarding";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CreditsProvider } from "@/contexts/CreditsContext";
import { Dumbbell } from "lucide-react";
import { NotificationProvider } from "@/components/ui/Notification";
import RefundNotice from "@/components/RefundNotice";
import { AppShellSkeleton } from "@/components/ui/content-skeleton";

const ConnectNestoPage = lazy(() => import("@/pages/ConnectNestoPage"));
const PayPage = lazy(() => import("./pages/PayPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const MembersPage = lazy(() => import("./pages/MembersPage"));
const MemberProfilePage = lazy(() => import("./pages/MemberProfilePage"));
const InvoicesPage = lazy(() => import("./pages/InvoicesPage"));
const SubscriptionPage = lazy(() => import("./pages/SubscriptionPage"));
const CreditsPage = lazy(() => import("./pages/CreditsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const WelcomePage = lazy(() => import("./pages/WelcomePage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PlansPage = lazy(() => import("./pages/gym/PlansPage"));
const MembershipsPage = lazy(() => import("./pages/MembershipsPage"));
const VaultPage = lazy(() => import("./pages/VaultPage"));
const TournamentsPage = lazy(() => import("./pages/TournamentsPage"));
const FormResponsesPage = lazy(() => import("./pages/gym/FormResponsesPage"));
const ApiKeysPage = lazy(() => import("./pages/gym/ApiKeysPage"));
const ClassesPage = lazy(() => import("./pages/gym/ClassesPage"));
const PersonalTrainingPage = lazy(() => import("./pages/gym/PersonalTrainingPage"));
const WorkoutDietPage = lazy(() => import("./pages/gym/WorkoutDietPage"));
const TrainersTeamPage = lazy(() => import("./pages/gym/TrainersTeamPage"));
const SupportPage = lazy(() => import("./pages/gym/SupportPage"));
const StaffAttendancePage = lazy(() => import("./pages/gym/StaffAttendancePage"));
const MyProfilePage = lazy(() => import("./pages/MyProfilePage"));
const LeavePage = lazy(() => import("./pages/gym/LeavePage"));
const PayrollPage = lazy(() => import("./pages/gym/PayrollPage"));
const BiometricPage = lazy(() => import("./pages/gym/BiometricPage"));
const PosPage = lazy(() => import("./pages/gym/PosPage"));
const MemberPortal = lazy(() => import("./pages/portal/MemberPortal"));
const ReportsPage = lazy(() => import("./pages/gym/ReportsPage"));
const InsightsPage = lazy(() => import("./pages/gym/InsightsPage"));
const LockersPage = lazy(() =>
  import("./pages/gym/FacilityPages").then((m) => ({ default: m.LockersPage })),
);
const ExpensesPage = lazy(() =>
  import("./pages/gym/FacilityPages").then((m) => ({ default: m.ExpensesPage })),
);
const CouponsPage = lazy(() =>
  import("./pages/gym/FacilityPages").then((m) => ({ default: m.CouponsPage })),
);
const AnnouncementsPage = lazy(() =>
  import("./pages/gym/FacilityPages").then((m) => ({ default: m.AnnouncementsPage })),
);
const EquipmentPage = lazy(() =>
  import("./pages/gym/FacilityPages").then((m) => ({ default: m.EquipmentPage })),
);
const VendorsPage = lazy(() =>
  import("./pages/gym/FacilityPages").then((m) => ({ default: m.VendorsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 border-2 border-black bg-[#024BAB] flex items-center justify-center nb-shadow animate-bounce">
          <Dumbbell className="w-6 h-6 text-white" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">Loading...</p>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user, tenant, modules } = useAuth();
  const { pathname } = useLocation();

  if (isLoading) return <LoadingScreen />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  // New owners finish the onboarding wizard (details -> plan -> pay or trial) first.
  if (user?.role === "gym_owner" && tenant && !tenant.onboarded)
    return <Navigate to="/onboarding" replace />;

  // a page whose module the owner switched off in Settings is not reachable, even by typing the URL
  if (!pathEnabled(modules, pathname)) return <Navigate to="/" replace />;

  return <>{children}</>;
}

function AppRoutes() {
  const { isAuthenticated, isLoading, user } = useAuth();
  useUsageTracker();
  useNestoReturn(isAuthenticated && user?.role !== "member"); // members only have the portal
  const { pathname } = useLocation();

  // public WhatsApp payment link: works signed out, signed in, even while the session is still loading
  if (pathname.startsWith("/pay/"))
    return (
      <Routes>
        <Route path="/pay/:token" element={<PayPage />} />
      </Routes>
    );

  if (isLoading) return <LoadingScreen />;
  if (isAuthenticated && user?.role === "member")
    return (
      <Routes>
        <Route path="*" element={<MemberPortal />} />
      </Routes>
    );

  return (
    <Routes>
      <Route
        path="/register"
        element={
          !isAuthenticated ? <RegisterPage /> : <Navigate to="/" replace />
        }
      />
      <Route
        path="/onboarding"
        element={
          isAuthenticated ? (
            <OnboardingPage />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route
        path="/welcome"
        element={
          isAuthenticated ? <WelcomePage /> : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/login"
        element={!isAuthenticated ? <LoginPage /> : <Navigate to="/" replace />}
      />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route
        path="/forgot-password"
        element={
          !isAuthenticated ? (
            <ForgotPasswordPage />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            {["trainer", "receptionist", "accountant"].includes(user?.role || "") ? (
              <Navigate to="/my-profile" replace />
            ) : (
              <DashboardPage />
            )}
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-profile"
        element={
          <ProtectedRoute>
            <MyProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/members"
        element={
          <ProtectedRoute>
            <MembersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/members/:id"
        element={
          <ProtectedRoute>
            <MemberProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/memberships"
        element={
          <ProtectedRoute>
            <MembershipsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/membership-plans"
        element={
          <ProtectedRoute>
            <PlansPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/form-responses"
        element={
          <ProtectedRoute>
            <FormResponsesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/api-keys"
        element={
          <ProtectedRoute>
            {user?.role === "gym_owner" ? <ApiKeysPage /> : <Navigate to="/" replace />}
          </ProtectedRoute>
        }
      />
      <Route
        path="/tournaments"
        element={
          <ProtectedRoute>
            <TournamentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/vault"
        element={
          <ProtectedRoute>
            <VaultPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/lockers"
        element={
          <ProtectedRoute>
            <LockersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/classes"
        element={
          <ProtectedRoute>
            <ClassesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/personal-training"
        element={
          <ProtectedRoute>
            <PersonalTrainingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workout-diet"
        element={
          <ProtectedRoute>
            <WorkoutDietPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/leave"
        element={
          <ProtectedRoute>
            <LeavePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/biometric"
        element={
          <ProtectedRoute>
            <BiometricPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/payroll"
        element={
          <ProtectedRoute>
            <PayrollPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff-attendance"
        element={
          <ProtectedRoute>
            <StaffAttendancePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/trainers"
        element={
          <ProtectedRoute>
            <TrainersTeamPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/invoices"
        element={
          <ProtectedRoute>
            <InvoicesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/shop"
        element={
          <ProtectedRoute>
            <PosPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coupons"
        element={
          <ProtectedRoute>
            <CouponsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/insights"
        element={
          <ProtectedRoute>
            <InsightsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/reports"
        element={
          <ProtectedRoute>
            <ReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/expenses"
        element={
          <ProtectedRoute>
            <ExpensesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/equipment"
        element={
          <ProtectedRoute>
            <EquipmentPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/vendors"
        element={
          <ProtectedRoute>
            <VendorsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/announcements"
        element={
          <ProtectedRoute>
            <AnnouncementsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/subscription"
        element={
          <ProtectedRoute>
            <SubscriptionPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/credits"
        element={
          <ProtectedRoute>
            <CreditsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/support"
        element={
          <ProtectedRoute>
            <SupportPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/billing"
        element={<Navigate to="/subscription" replace />}
      />
      <Route path="/connect-nesto" element={<ConnectNestoPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function RouteFallback() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <AppShellSkeleton /> : <LoadingScreen />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <CreditsProvider>
          <BrowserRouter>
            <TopLoader />
            <NotificationProvider>
              <Suspense fallback={<RouteFallback />}>
                <AppRoutes />
              </Suspense>
              <TermsGate />
              <IntroOnboarding />
              <RefundNotice />
            </NotificationProvider>
          </BrowserRouter>
        </CreditsProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
