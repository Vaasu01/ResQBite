import { Link, useNavigate } from "react-router-dom";
import { Button } from "@components/ui/Button.jsx";
import { HomeIcon, ArrowLeftIcon, ShieldExclamationIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@contexts/AuthContext.jsx";

const dashboardPaths = {
  admin:     "/admin/dashboard",
  donor:     "/donor/dashboard",
  ngo:       "/ngo/dashboard",
  volunteer: "/volunteer/dashboard",
};

export default function ForbiddenPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const home = user ? (dashboardPaths[user.role] || "/") : "/login";

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg flex items-center justify-center p-6">
      <div className="text-center max-w-md w-full animate-fade-up">
        {/* Illustration */}
        <div className="relative mb-6 inline-block">
          <div className="w-36 h-36 mx-auto bg-[#FAF4EE] dark:bg-dark-card rounded-full flex items-center justify-center border border-[#C2D4C8]">
            <ShieldExclamationIcon className="w-16 h-16 text-[#A64D45]" />
          </div>
        </div>

        {/* Code */}
        <p className="text-7xl sm:text-8xl font-black text-[#E8E2D8] dark:text-dark-border mb-1 tabular-nums select-none">
          403
        </p>

        {/* Headline */}
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text mb-2">
          Access Denied
        </h1>
        <p className="text-[#756F67] dark:text-dark-muted text-xs sm:text-sm leading-relaxed mb-8 font-medium">
          You don&apos;t have permission to view this page. If you believe this is a mistake, please return to your dashboard.
        </p>

        {/* Actions */}
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Button
            variant="secondary"
            onClick={() => navigate(-1)}
            leftIcon={<ArrowLeftIcon className="w-4 h-4" />}
          >
            Go Back
          </Button>
          <Link to={home}>
            <Button leftIcon={<HomeIcon className="w-4 h-4" />}>
              {user ? "My Dashboard" : "Sign In"}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
