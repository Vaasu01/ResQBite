import { useEffect, useState, useCallback } from "react";
import { ROLE_LABELS } from "@utils/constants.js";
import { useParams, useNavigate } from "react-router-dom";
import { adminService } from "@services/adminService.js";
import { ConfirmModal } from "@components/ui/Modal.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import {
  UserCircleIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { format, isValid } from "date-fns";
import { Alert } from "@components/ui/Alert.jsx";
import clsx from "clsx";

const safeFormatDate = (dateVal, formatStr) => {
  if (!dateVal) return "—";
  try {
    const d = new Date(dateVal);
    return isValid(d) ? format(d, formatStr) : "—";
  } catch {
    return "—";
  }
};

export default function AdminUserDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [actionModal, setActionModal] = useState({ open: false, action: "", label: "" });
  const [actioning, setActioning] = useState(false);

  const fetchUser = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
      setPageError("");
    }
    try {
      const res = await adminService.getUserById(id);
      const userData = res?.data?.data || res?.data;
      if (userData && (userData._id || userData.id || userData.email)) {
        setUser(userData);
      } else if (!isSilent) {
        setPageError("User details not found.");
      }
    } catch (err) {
      if (!isSilent) {
        setPageError(err.response?.data?.message || "Failed to load user details.");
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  // Poll silently every 5 seconds so user details update live without blinking/loader.
  useEffect(() => {
    const interval = setInterval(() => fetchUser(true), 5000);
    return () => clearInterval(interval);
  }, [fetchUser]);

  const runAction = async () => {
    const { action } = actionModal;

    // Immediately close modal (0ms) so button cannot be clicked multiple times
    setActionModal({ open: false, action: "", label: "" });

    // Optimistically update status
    if (action === "suspend") {
      setUser((prev) => (prev ? { ...prev, status: "suspended" } : prev));
    } else if (action === "approve") {
      setUser((prev) => (prev ? { ...prev, status: "active" } : prev));
    } else if (action === "reject") {
      setUser((prev) => (prev ? { ...prev, status: "rejected" } : prev));
    } else if (action === "reactivate") {
      setUser((prev) => (prev ? { ...prev, status: "active" } : prev));
    }

    setActioning(true);
    setPageError("");
    try {
      if (action === "approve")    await adminService.approveUser(id);
      if (action === "suspend")    await adminService.suspendUser(id);
      if (action === "reject")     await adminService.rejectUser(id);
      if (action === "reactivate") await adminService.reactivateUser(id);
      if (action === "delete") {
        await adminService.deleteUser(id);
        navigate("/admin/users");
        return;
      }
      fetchUser(true);
    } catch (err) {
      setPageError(err.response?.data?.message || "Action failed.");
      fetchUser(true);
    } finally {
      setActioning(false);
    }
  };

  const openModal = (action, label) => setActionModal({ open: true, action, label });

  if (loading) return <PageLoader />;

  if (!user) {
    return (
      <div className="max-w-[780px] mx-auto py-12 space-y-4 text-center">
        <p className="text-[#756F67] dark:text-dark-muted font-medium">User profile could not be loaded.</p>
        <button
          onClick={() => navigate("/admin/users")}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#173D29] text-white font-semibold text-xs hover:bg-[#1E4631] transition-all cursor-pointer shadow-xs"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Back to User Management</span>
        </button>
      </div>
    );
  }

  const displayAvatar = user.avatar?.url;
  const isEmailVerified = Boolean(user.isEmailVerified);
  const userRole = ROLE_LABELS[user.role] || user.role || "User";

  return (
    <div className="max-w-[780px] mx-auto space-y-6 pb-12 animate-fade-up">
      {pageError && (
        <Alert
          type="error"
          message={pageError}
          onDismiss={() => setPageError("")}
        />
      )}
      {/* ── Top Header & Admin Controls ────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <button
          onClick={() => navigate("/admin/users")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#756F67] dark:text-dark-muted hover:text-[#1E4631] transition-colors cursor-pointer"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Back to User Management</span>
        </button>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {user.status === "pending" && (
            <>
              <button
                onClick={() => openModal("approve", "approve this user account")}
                className="px-3.5 py-1.5 rounded-xl bg-[#667052] hover:bg-[#525B41] text-white font-semibold text-xs shadow-xs transition-all cursor-pointer"
              >
                Approve User
              </button>
              <button
                onClick={() => openModal("reject", "reject this user application")}
                className="px-3.5 py-1.5 rounded-xl bg-[#A64D45] hover:bg-[#1E4631] text-white font-semibold text-xs shadow-xs transition-all cursor-pointer"
              >
                Reject User
              </button>
            </>
          )}
        </div>
      </div>

      <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
        User Profile
      </h1>

      {/* ── Summary Card ────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border p-6 sm:p-7 shadow-[0_4px_16px_rgba(28,28,27,0.05)]">
        <div className="flex items-center gap-5 flex-wrap sm:flex-nowrap">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            {displayAvatar ? (
              <img
                src={displayAvatar}
                alt={user.name || "User"}
                className="w-20 h-20 rounded-full object-cover border-2 border-[#C2D4C8] dark:border-dark-border"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-[#E5ECE7] border border-[#C2D4C8] flex items-center justify-center text-[#1E4631]">
                <UserCircleIcon className="w-12 h-12" />
              </div>
            )}
          </div>

          {/* Name + meta */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="text-lg sm:text-xl font-semibold text-[#1F2420] dark:text-dark-text truncate">{user.name || "User"}</h2>
            <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted truncate">{user.email}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[#E5ECE7] text-[#1E4631] border border-[#C2D4C8]">
                {userRole}
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-semibold capitalize bg-[#FAF7F2] text-[#667052] border border-[#EEEAE3]">
                {user.status || "active"}
              </span>
              {isEmailVerified ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-semibold bg-[#FAF7F2] text-[#667052] border border-[#EEEAE3]">
                  <CheckBadgeIcon className="w-3.5 h-3.5" />
                  Email Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-semibold bg-[#FAF7F2] text-[#A98245] border border-[#EEEAE3]">
                  <ExclamationTriangleIcon className="w-3.5 h-3.5" />
                  Email Unverified
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Account Information ────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-[0_4px_16px_rgba(28,28,27,0.05)] overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-[#EEEAE3] dark:border-dark-border">
          <h3 className="text-lg font-semibold text-[#1F2420] dark:text-dark-text">Account Information</h3>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">
            Registered profile & system details
          </p>
        </div>

        <div className="divide-y divide-[#EEEAE3] dark:divide-dark-border text-xs">
          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
            <span className="text-[#756F67] dark:text-dark-muted font-medium">Email</span>
            <span className="text-[#1F2420] dark:text-dark-text font-semibold font-mono">{user.email}</span>
          </div>

          {user.phone && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
              <span className="text-[#756F67] dark:text-dark-muted font-medium">Phone</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold font-mono">{user.phone}</span>
            </div>
          )}

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
            <span className="text-[#756F67] dark:text-dark-muted font-medium">Role</span>
            <span className="text-[#1E4631] font-semibold uppercase tracking-wider bg-[#E5ECE7] px-2.5 py-0.5 rounded-lg border border-[#C2D4C8]">
              {userRole}
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
            <span className="text-[#756F67] dark:text-dark-muted font-medium">Account Status</span>
            <span className="text-[#667052] font-semibold capitalize bg-[#FAF7F2] px-2.5 py-0.5 rounded-lg border border-[#EEEAE3]">
              {user.status || "active"}
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
            <span className="text-[#756F67] dark:text-dark-muted font-medium">Email Verified</span>
            <span className={clsx("font-semibold px-2.5 py-0.5 rounded-lg border", isEmailVerified ? "text-[#667052] bg-[#FAF7F2] border-[#EEEAE3]" : "text-[#A98245] bg-[#FAF7F2] border-[#EEEAE3]")}>
              {isEmailVerified ? "Yes ✓" : "No ⚠️"}
            </span>
          </div>

          {user.organizationName && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
              <span className="text-[#756F67] dark:text-dark-muted font-medium">Organization</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold">{user.organizationName}</span>
            </div>
          )}

          {user.donorType && (
            <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
              <span className="text-[#756F67] dark:text-dark-muted font-medium">Donor Type</span>
              <span className="text-[#1F2420] dark:text-dark-text font-semibold capitalize">{String(user.donorType).replace(/_/g, " ")}</span>
            </div>
          )}

          <div className="flex items-center justify-between p-4 bg-white dark:bg-dark-surface/40 hover:bg-[#FAF7F2] transition-colors">
            <span className="text-[#756F67] dark:text-dark-muted font-medium">Member Since</span>
            <span className="text-[#1F2420] dark:text-dark-text font-semibold">
              {safeFormatDate(user.createdAt, "dd MMMM yyyy")}
            </span>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={actionModal.open}
        title="Confirm Action"
        message={`Are you sure you want to ${actionModal.label}?`}
        confirmLabel="Confirm"
        variant={actionModal.action === "suspend" || actionModal.action === "reject" || actionModal.action === "delete" ? "danger" : "primary"}
        loading={actioning}
        onConfirm={runAction}
        onClose={() => setActionModal({ open: false, action: "", label: "" })}
      />
    </div>
  );
}
