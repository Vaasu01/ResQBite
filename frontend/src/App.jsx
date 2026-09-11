import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Suspense, lazy } from "react";

// Providers
import { ThemeProvider } from "@contexts/ThemeContext.jsx";
import { AuthProvider } from "@contexts/AuthContext.jsx";
import { NotificationProvider } from "@contexts/NotificationContext.jsx";
import { MapProvider } from "@contexts/MapContext.jsx";

// Layouts / guards
import AppLayout from "@layouts/AppLayout.jsx";
import AuthLayout from "@layouts/AuthLayout.jsx";
import ProtectedRoute from "@layouts/ProtectedRoute.jsx";
import GuestRoute from "@layouts/GuestRoute.jsx";

// Loading fallback
import { FullPageLoader } from "@components/ui/Spinner.jsx";

// ─── Auth pages (eager — small, always needed) ────────────────────────────────
import LoginPage from "@pages/auth/LoginPage.jsx";
import RegisterPage from "@pages/auth/RegisterPage.jsx";
import ForgotPasswordPage from "@pages/auth/ForgotPasswordPage.jsx";
import ResetPasswordPage from "@pages/auth/ResetPasswordPage.jsx";
import HomePage from "@pages/HomePage.jsx";

// ─── Error pages (eager — tiny, needed for any route) ────────────────────────
import NotFoundPage   from "@pages/errors/NotFoundPage.jsx";
import ForbiddenPage  from "@pages/errors/ForbiddenPage.jsx";
import ServerErrorPage from "@pages/errors/ServerErrorPage.jsx";

// ─── Lazy-loaded role pages ───────────────────────────────────────────────────
import AdminUserDetailPage from "@pages/admin/AdminUserDetailPage.jsx";
const ProfilePage             = lazy(() => import("@pages/ProfilePage.jsx"));
const NotificationsPage       = lazy(() => import("@pages/NotificationsPage.jsx"));

const AdminDashboard          = lazy(() => import("@pages/admin/AdminDashboard.jsx"));
const AdminUsersPage          = lazy(() => import("@pages/admin/AdminUsersPage.jsx"));
const AdminListingsPage       = lazy(() => import("@pages/admin/AdminListingsPage.jsx"));
const AdminAuditLogsPage      = lazy(() => import("@pages/admin/AdminAuditLogsPage.jsx"));
const AdminClaimsPage         = lazy(() => import("@pages/admin/AdminClaimsPage.jsx"));
const AdminDeliveriesPage     = lazy(() => import("@pages/admin/AdminDeliveriesPage.jsx"));
const AdminReportsPage        = lazy(() => import("@pages/admin/AdminReportsPage.jsx"));
const AdminSuspensionsPage     = lazy(() => import("@pages/admin/AdminSuspensionsPage.jsx"));
const AdminSettlementsPage     = lazy(() => import("@pages/admin/AdminSettlementsPage.jsx"));

// Donor
const DonorDashboard          = lazy(() => import("@pages/donor/DonorDashboard.jsx"));
const DonorListingsPage       = lazy(() => import("@pages/donor/DonorListingsPage.jsx"));
const CreateListingPage       = lazy(() => import("@pages/donor/CreateListingPage.jsx"));
const EditListingPage         = lazy(() => import("@pages/donor/EditListingPage.jsx"));
const DonorListingDetailPage  = lazy(() => import("@pages/donor/DonorListingDetailPage.jsx"));
const DonorClaimsPage         = lazy(() => import("@pages/donor/DonorClaimsPage.jsx"));
const DonorClaimDetailPage    = lazy(() => import("@pages/donor/DonorClaimDetailPage.jsx"));
const DonorHistoryPage        = lazy(() => import("@pages/donor/DonorHistoryPage.jsx"));
const DonorEarningsPage       = lazy(() => import("@pages/donor/DonorEarningsPage.jsx"));


// NGO
const NgoDashboard            = lazy(() => import("@pages/ngo/NgoDashboard.jsx"));
const NgoBrowseListingsPage   = lazy(() => import("@pages/ngo/NgoBrowseListingsPage.jsx"));
const NgoListingDetailPage    = lazy(() => import("@pages/ngo/NgoListingDetailPage.jsx"));
const NgoClaimsPage           = lazy(() => import("@pages/ngo/NgoClaimsPage.jsx"));
const NgoClaimDetailPage      = lazy(() => import("@pages/ngo/NgoClaimDetailPage.jsx"));
const NgoMapPage              = lazy(() => import("@pages/ngo/NgoMapPage.jsx"));
const NgoPayoutsPage          = lazy(() => import("@pages/ngo/NgoPayoutsPage.jsx"));

// Volunteer
const VolunteerDashboard      = lazy(() => import("@pages/volunteer/VolunteerDashboard.jsx"));
const VolunteerTasksPage      = lazy(() => import("@pages/volunteer/VolunteerTasksPage.jsx"));
const VolunteerTaskDetailPage = lazy(() => import("@pages/volunteer/VolunteerTaskDetailPage.jsx"));
const VolunteerDeliveriesPage = lazy(() => import("@pages/volunteer/VolunteerDeliveriesPage.jsx"));
const VolunteerEarningsPage   = lazy(() => import("@pages/volunteer/VolunteerEarningsPage.jsx"));
const VolunteerMapPage        = lazy(() => import("@pages/volunteer/VolunteerMapPage.jsx"));

export default function App() {
  return (
    // ThemeProvider must wrap everything — it manages the .dark class on <html>
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <MapProvider>
              <Suspense fallback={<FullPageLoader />}>
                <Routes>

                  {/* ── Public Home Page ─────────────────────────────────── */}
                  <Route path="/" element={<HomePage />} />

                  {/* ── Static error pages (accessible without auth) ──── */}
                  <Route path="/403" element={<ForbiddenPage />} />
                  <Route path="/500" element={<ServerErrorPage />} />

                  {/* ── Public auth routes ────────────────────────────── */}
                  <Route element={<AuthLayout />}>
                    <Route path="/login"           element={<GuestRoute><LoginPage /></GuestRoute>} />
                    <Route path="/register"        element={<GuestRoute><RegisterPage /></GuestRoute>} />
                    <Route path="/forgot-password" element={<GuestRoute><ForgotPasswordPage /></GuestRoute>} />
                    <Route path="/reset-password/:token" element={<GuestRoute><ResetPasswordPage /></GuestRoute>} />
                  </Route>

                  {/* ── Authenticated app shell ───────────────────────── */}
                  <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>

                    {/* Shared */}
                    <Route path="/profile"       element={<ProfilePage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />

                    {/* ── Admin ─────────────────────────────────────── */}
                    <Route path="/admin/dashboard"  element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
                    <Route path="/admin/users"      element={<ProtectedRoute allowedRoles={["admin"]}><AdminUsersPage /></ProtectedRoute>} />
                    <Route path="/admin/users/:id"  element={<ProtectedRoute allowedRoles={["admin"]}><AdminUserDetailPage /></ProtectedRoute>} />
                    <Route path="/admin/listings"   element={<ProtectedRoute allowedRoles={["admin"]}><AdminListingsPage /></ProtectedRoute>} />
                    <Route path="/admin/claims"     element={<ProtectedRoute allowedRoles={["admin"]}><AdminClaimsPage /></ProtectedRoute>} />
                    <Route path="/admin/deliveries" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDeliveriesPage /></ProtectedRoute>} />
                    <Route path="/admin/deliveries/:id" element={<ProtectedRoute allowedRoles={["admin"]}><VolunteerTaskDetailPage /></ProtectedRoute>} />
                    <Route path="/admin/audit-logs" element={<ProtectedRoute allowedRoles={["admin"]}><AdminAuditLogsPage /></ProtectedRoute>} />
                    <Route path="/admin/reports"     element={<ProtectedRoute allowedRoles={["admin"]}><AdminReportsPage /></ProtectedRoute>} />
                    <Route path="/admin/suspensions" element={<ProtectedRoute allowedRoles={["admin"]}><AdminSuspensionsPage /></ProtectedRoute>} />
                    <Route path="/admin/settlements" element={<ProtectedRoute allowedRoles={["admin"]}><AdminSettlementsPage /></ProtectedRoute>} />

                    {/* ── Donor ─────────────────────────────────────── */}
                    <Route path="/donor/dashboard"         element={<ProtectedRoute allowedRoles={["donor"]}><DonorDashboard /></ProtectedRoute>} />
                    <Route path="/donor/listings"          element={<ProtectedRoute allowedRoles={["donor"]}><DonorListingsPage /></ProtectedRoute>} />
                    <Route path="/donor/listings/new"      element={<ProtectedRoute allowedRoles={["donor"]}><CreateListingPage /></ProtectedRoute>} />
                    <Route path="/donor/listings/:id/edit" element={<ProtectedRoute allowedRoles={["donor"]}><EditListingPage /></ProtectedRoute>} />
                    <Route path="/donor/listings/:id"      element={<ProtectedRoute allowedRoles={["donor"]}><DonorListingDetailPage /></ProtectedRoute>} />
                    <Route path="/donor/claims"            element={<ProtectedRoute allowedRoles={["donor"]}><DonorClaimsPage /></ProtectedRoute>} />
                    <Route path="/donor/claims/:id"        element={<ProtectedRoute allowedRoles={["donor"]}><DonorClaimDetailPage /></ProtectedRoute>} />
                    <Route path="/donor/history"           element={<ProtectedRoute allowedRoles={["donor"]}><DonorHistoryPage /></ProtectedRoute>} />
                    <Route path="/donor/earnings"          element={<ProtectedRoute allowedRoles={["donor"]}><DonorEarningsPage /></ProtectedRoute>} />


                    {/* ── NGO ───────────────────────────────────────── */}
                    <Route path="/ngo/dashboard"    element={<ProtectedRoute allowedRoles={["ngo"]}><NgoDashboard /></ProtectedRoute>} />
                    <Route path="/ngo/listings"     element={<ProtectedRoute allowedRoles={["ngo"]}><NgoBrowseListingsPage /></ProtectedRoute>} />
                    <Route path="/ngo/listings/:id" element={<ProtectedRoute allowedRoles={["ngo"]}><NgoListingDetailPage /></ProtectedRoute>} />
                    <Route path="/ngo/claims"        element={<ProtectedRoute allowedRoles={["ngo"]}><NgoClaimsPage /></ProtectedRoute>} />
                    <Route path="/ngo/claims/:id"    element={<ProtectedRoute allowedRoles={["ngo"]}><NgoClaimDetailPage /></ProtectedRoute>} />
                    <Route path="/ngo/map"          element={<ProtectedRoute allowedRoles={["ngo"]}><NgoMapPage /></ProtectedRoute>} />
                    <Route path="/ngo/payouts"      element={<ProtectedRoute allowedRoles={["ngo"]}><NgoPayoutsPage /></ProtectedRoute>} />

                    {/* ── Volunteer ─────────────────────────────────── */}
                    <Route path="/volunteer/dashboard"   element={<ProtectedRoute allowedRoles={["volunteer"]}><VolunteerDashboard /></ProtectedRoute>} />
                    <Route path="/volunteer/tasks"       element={<ProtectedRoute allowedRoles={["volunteer"]}><VolunteerTasksPage /></ProtectedRoute>} />
                    <Route path="/volunteer/tasks/:id"   element={<ProtectedRoute allowedRoles={["volunteer"]}><VolunteerTaskDetailPage /></ProtectedRoute>} />
                    <Route path="/volunteer/deliveries"  element={<ProtectedRoute allowedRoles={["volunteer"]}><VolunteerDeliveriesPage /></ProtectedRoute>} />
                    <Route path="/volunteer/earnings"    element={<ProtectedRoute allowedRoles={["volunteer"]}><VolunteerEarningsPage /></ProtectedRoute>} />
                    <Route path="/volunteer/map"         element={<ProtectedRoute allowedRoles={["volunteer"]}><VolunteerMapPage /></ProtectedRoute>} />

                  </Route>

                  {/* ── 404 catch-all ────────────────────────────────── */}
                  <Route path="*" element={<NotFoundPage />} />

                </Routes>
              </Suspense>

            </MapProvider>
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
