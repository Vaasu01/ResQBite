import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { adminService } from "@services/adminService.js";
import { SectionCard } from "@components/ui/Card.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { PageErrorState } from "@components/ui/EmptyState.jsx";
import { DashboardSkeleton } from "@components/ui/Skeleton.jsx";
import { useAuth } from "@contexts/AuthContext.jsx";
import {
  UsersIcon, ClipboardDocumentListIcon, TruckIcon,
  BellAlertIcon, ArrowRightIcon, ClockIcon,
  ExclamationTriangleIcon, ShieldExclamationIcon, DocumentMagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { formatDistanceToNow } from "date-fns";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = () => {
    setLoading(true);
    setError("");
    Promise.all([
      adminService.getOverview(),
      adminService.getUsers({ status: "pending", limit: 5 }),
    ])
      .then(([ov, us]) => {
        setData(ov.data.data);
        setPendingUsers(us.data.data || []);
      })
      .catch(() => setError("Failed to load dashboard data."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) return <DashboardSkeleton statCount={4} showCharts={false} showTable={false} />;
  if (error) return <PageErrorState title={error} onRetry={loadDashboard} />;

  const activeUsers   = (data.users?.byStatus || []).find((s) => s.status === "active")?.count || 0;
  const totalListings = data.listings.byStatus.reduce((s, r) => s + r.count, 0);
  const totalClaims   = data.claims.byStatus.reduce((s, r) => s + r.count, 0);
  const totalExpired  = (data.listings?.byStatus || []).find((s) => s.status === "expired")?.count || 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header with Quick Action Buttons */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Welcome back, {user?.name || "Administrator"}
          </h1>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">
            System Overview & Graphical Analytics
          </p>
        </div>

        <Link to="/admin/users">
          <button
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#173D29] text-white hover:bg-[#1E4631] transition-all shadow-xs group cursor-pointer"
          >
            <span>Manage Users</span>
            <ArrowRightIcon className="w-3.5 h-3.5 text-white transition-colors" />
          </button>
        </Link>
      </div>

      {/* ── Stat Cards ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Users */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/30 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider flex items-center gap-1.5">
              <span>Active Users</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#173D29]" />
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <UsersIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {activeUsers.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Card 2: Food Listings */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/30 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider flex items-center gap-1.5">
              <span>Food Listings</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#173D29]" />
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <ClipboardDocumentListIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {totalListings.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Card 3: Total Claims */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/30 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider flex items-center gap-1.5">
              <span>Total Claims</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#173D29]" />
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <TruckIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {totalClaims.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Card 4: Total Expired */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:border-[#173D29]/30 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider flex items-center gap-1.5">
              <span>Total Expired</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#173D29]" />
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] dark:text-dark-muted group-hover:bg-[#173D29] group-hover:text-white flex items-center justify-center border border-[#C2D4C8] transition-colors">
              <ClockIcon className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
              {totalExpired.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* ── Pending User Approvals Panel ─────────────────────────────────── */}
      <div className="max-w-2xl">
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8E2D8] dark:border-dark-border">
            <span className="flex items-center gap-2 text-sm font-bold text-[#1F2420] dark:text-dark-text">
              <BellAlertIcon className="w-4 h-4 text-[#A98245]" />
              Pending User Approvals
              {pendingUsers.length > 0 && (
                <span className="bg-[#E5ECE7] dark:bg-dark-surface text-[#1E4631] text-xs font-bold px-2 py-0.5 rounded-full">
                  {pendingUsers.length}
                </span>
              )}
            </span>
            <Link to="/admin/users?status=pending" className="text-xs text-[#1E4631] dark:text-dark-text font-semibold hover:underline transition-colors">
              View pending users →
            </Link>
          </div>

          {pendingUsers.length === 0 ? (
            <p className="px-5 py-6 text-center text-xs text-[#756F67] dark:text-dark-muted">
              🎉 No pending user approvals
            </p>
          ) : (
            <div className="divide-y divide-[#EEEAE3] dark:divide-dark-border">
              {pendingUsers.slice(0, 2).map((u) => (
                <div key={u._id} className="flex items-center gap-3 px-5 py-3 hover:bg-[#FAF7F2] dark:hover:bg-dark-elevated transition-colors">
                  <div className="w-8 h-8 rounded-xl bg-[#E5ECE7] dark:bg-dark-surface border border-[#C2D4C8] dark:border-dark-border flex items-center justify-center text-xs font-bold text-[#1E4631] dark:text-dark-text flex-shrink-0">
                    {u.name[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-[#1F2420] dark:text-dark-text truncate">{u.name}</p>
                    <p className="text-[11px] text-[#756F67] dark:text-dark-muted capitalize">
                      {u.role} · {formatDistanceToNow(new Date(u.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                  <Link to="/admin/users?status=pending">
                    <button
                      type="button"
                      className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#FFFFFF] dark:bg-dark-surface text-[#172033] dark:text-dark-text border border-[#D8D2C7] dark:border-dark-border hover:bg-[#EEF1F6] hover:text-[#17213A] transition-all cursor-pointer"
                    >
                      Review
                    </button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
