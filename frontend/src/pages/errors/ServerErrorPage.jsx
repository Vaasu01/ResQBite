import { Link } from "react-router-dom";
import { Button } from "@components/ui/Button.jsx";
import { HomeIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@contexts/AuthContext.jsx";

const dashboardPaths = {
  admin:     "/admin/dashboard",
  donor:     "/donor/dashboard",
  ngo:       "/ngo/dashboard",
  volunteer: "/volunteer/dashboard",
};

export default function ServerErrorPage() {
  const { user } = useAuth();
  const home = user ? (dashboardPaths[user.role] || "/") : "/login";

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg flex items-center justify-center p-6">
      <div className="text-center max-w-md w-full animate-fade-up">
        {/* Illustration */}
        <div className="relative mb-6 inline-block">
          <div className="w-36 h-36 mx-auto bg-[#FAF4EE] dark:bg-dark-card rounded-full flex items-center justify-center border border-[#C2D4C8]">
            <span className="text-6xl select-none animate-bounce-gentle">⚙️</span>
          </div>
        </div>

        {/* Code */}
        <p className="text-7xl sm:text-8xl font-black text-[#E8E2D8] dark:text-dark-border mb-1 tabular-nums select-none">
          500
        </p>

        {/* Headline */}
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F2420] dark:text-dark-text mb-2">
          Server Error
        </h1>
        <p className="text-[#756F67] dark:text-dark-muted text-xs sm:text-sm leading-relaxed mb-8 font-medium">
          Our servers encountered an unexpected issue. Please try refreshing or return to your dashboard.
        </p>

        {/* Actions */}
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Button
            variant="secondary"
            onClick={() => window.location.reload()}
            leftIcon={<ArrowPathIcon className="w-4 h-4" />}
          >
            Retry
          </Button>
          <Link to={home}>
            <Button leftIcon={<HomeIcon className="w-4 h-4" />}>
              {user ? "My Dashboard" : "Sign In"}
            </Button>
          </Link>
        </div>

        {/* Support note */}
        <p className="mt-8 text-xs text-[#756F67] dark:text-dark-muted font-medium">
          Persistent issue?{" "}
          <a
            href="mailto:support@resqbite.org"
            className="text-[#1E4631] dark:text-primary-400 font-semibold hover:underline"
          >
            Contact support
          </a>
        </p>
      </div>
    </div>
  );
}
