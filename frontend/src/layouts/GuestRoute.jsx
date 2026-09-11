import { Navigate } from "react-router-dom";
import { useAuth } from "@contexts/AuthContext.jsx";
import { FullPageLoader } from "@components/ui/Spinner.jsx";

/**
 * Prevents authenticated users from accessing auth pages (login, register).
 * Redirects them to their role dashboard.
 */
export default function GuestRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <FullPageLoader />;

  if (user) {
    const dashboards = {
      admin: "/admin/dashboard",
      donor: "/donor/dashboard",
      ngo: "/ngo/dashboard",
      volunteer: "/volunteer/dashboard",
    };
    return <Navigate to={dashboards[user.role] || "/"} replace />;
  }

  return children;
}
