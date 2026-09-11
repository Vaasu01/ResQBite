import { useState, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Navbar } from "@components/layout/Navbar.jsx";
import { Sidebar } from "@components/layout/Sidebar.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { NgoRatingModal } from "@components/ngo/NgoRatingModal.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import { claimService } from "@services/claimService.js";

export default function AppLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unratedClaim, setUnratedClaim] = useState(null);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingError, setRatingError] = useState(null);
  // errorBoundaryKey is bumped on every navigation so the boundary resets
  // after the user leaves the broken page — prevents a stale error state
  const [errorBoundaryKey, setErrorBoundaryKey] = useState(0);
  const location = useLocation();

  // Close sidebar on route change (mobile)
  // Also bump errorBoundaryKey so the ErrorBoundary resets on each navigation
  useEffect(() => {
    setSidebarOpen(false);
    setErrorBoundaryKey((k) => k + 1);
  }, [location.pathname]);

  // Check for unrated delivered claims for NGO role on any page
  useEffect(() => {
    if (user?.role !== "ngo") return;

    let isMounted = true;
    claimService
      .getUnratedDelivered()
      .then((res) => {
        if (!isMounted) return;
        const claim = res.data.data;
        if (claim && claim._id) {
          const isSkipped = sessionStorage.getItem(`skipped_rating_${claim._id}`);
          if (!isSkipped) {
            setUnratedClaim(claim);
            setRatingModalOpen(true);
          }
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [user?.role, location.pathname]);

  const handleRatingSubmit = async ({ rating, feedback }) => {
    if (!unratedClaim?._id) return;
    setRatingLoading(true);
    setRatingError(null);
    try {
      await claimService.rateVolunteer(unratedClaim._id, { rating, feedback });
      setRatingModalOpen(false);
      setUnratedClaim(null);
    } catch (err) {
      setRatingError(err.response?.data?.message || "Failed to submit rating.");
    } finally {
      setRatingLoading(false);
    }
  };

  const handleRatingClose = () => {
    if (unratedClaim?._id) {
      sessionStorage.setItem(`skipped_rating_${unratedClaim._id}`, "true");
    }
    setRatingError(null);
    setRatingModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg flex flex-col transition-colors duration-200">
      {/* ── Fixed top navbar ──────────────────────────────────────────────── */}
      <Navbar onMenuToggle={() => setSidebarOpen((o) => !o)} />

      {/* ── NGO Automatic Delivery Rating Popup ──────────────────────────────── */}
      {user?.role === "ngo" && (
        <NgoRatingModal
          isOpen={ratingModalOpen}
          onClose={handleRatingClose}
          onSubmit={handleRatingSubmit}
          claim={unratedClaim}
          loading={ratingLoading}
          error={ratingError}
        />
      )}

      {/* ── Everything below navbar ───────────────────────────────────────── */}
      <div className="flex flex-1 pt-16">
        {/* Sidebar */}
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* Main content */}
        <main className="flex-1 lg:pl-64 min-h-0 flex flex-col">
          {/* Email verification banner removed — email is verified at registration via OTP */}

          <div className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full page-enter">
            <ErrorBoundary
              key={errorBoundaryKey}
              fallback={
                <div className="flex flex-col items-center justify-center min-h-[50vh] gap-6 py-16 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-[#E5ECE7] dark:bg-dark-surface flex items-center justify-center text-3xl shadow-xs">
                    ⚠️
                  </div>
                  <div className="space-y-2 max-w-sm">
                    <h2 className="font-serif text-xl font-semibold text-[#1F2420] dark:text-dark-text">
                      Something went wrong
                    </h2>
                    <p className="text-sm text-[#756F67] dark:text-dark-muted font-medium leading-relaxed">
                      This page encountered an unexpected error. Try going back or refreshing.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate(-1)}
                      className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#1E4631] transition-all shadow-xs cursor-pointer"
                    >
                      Go Back
                    </button>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white transition-all shadow-xs cursor-pointer"
                    >
                      Refresh Page
                    </button>
                  </div>
                </div>
              }
            >
              <Outlet />
            </ErrorBoundary>
          </div>

          {/* Master Luxury Footer */}
          <footer className="border-t border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-surface py-4 mt-12">
            <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <img src="/favicon.svg" alt="ResQBite" className="w-7 h-7 object-contain" />
                <div className="flex items-center gap-2">
                  <span className="font-serif text-sm font-semibold tracking-tight text-[#1F2420] dark:text-dark-text">
                    ResQBite
                  </span>
                  <span className="text-xs text-[#173D29] font-bold">·</span>
                  <span className="font-medium text-[#756F67] dark:text-dark-muted">
                    Turning surplus into sustenance
                  </span>
                </div>
              </div>

              <div className="flex items-center text-xs">
                <span className="text-[#756F67] dark:text-dark-muted font-medium">
                  © {new Date().getFullYear()} ResQBite. All rights reserved.
                </span>
              </div>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
