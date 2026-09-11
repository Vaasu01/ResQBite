import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@contexts/AuthContext.jsx";
import { FullPageLoader } from "@components/ui/Spinner.jsx";

const roleDashboards = {
  admin: "/admin/dashboard",
  donor: "/donor/dashboard",
  ngo: "/ngo/dashboard",
  volunteer: "/volunteer/dashboard",
};

/**
 * Wraps a route and enforces authentication + optional role check.
 *
 * Behaviour:
 *  - Not logged in → redirect to /login (preserving current path for post-login redirect)
 *  - Wrong role → redirect to own dashboard
 *  - Correct role / no role restriction → render children
 */
export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader />;

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to={roleDashboards[user.role] || "/"}
        replace
      />
    );
  }

  return children;
}
