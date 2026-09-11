import clsx from "clsx";

export const Spinner = ({ size = "md", className = "", color = "primary" }) => {
  const sizes = { sm: "w-4 h-4", md: "w-8 h-8", lg: "w-10 h-10" };
  const colors = {
    primary: "text-[#173D29] dark:text-emerald-400",
    white:   "text-white",
    gray:    "text-[#756F67]",
  };
  return (
    <svg
      className={clsx("animate-spin", sizes[size], colors[color], className)}
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
};

export const PageLoader = () => (
  <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3 text-center mx-auto py-12">
    <img src="/favicon.svg" alt="ResQBite" className="w-10 h-10 object-contain mx-auto mb-1" />
    <Spinner size="lg" className="mx-auto" />
    <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted font-medium animate-pulse">Loading…</p>
  </div>
);

export const FullPageLoader = () => (
  <div className="fixed inset-0 flex items-center justify-center bg-[#FAF7F2] dark:bg-dark-bg z-50 p-4">
    <div className="flex flex-col items-center justify-center text-center space-y-3.5 mx-auto">
      <img src="/favicon.svg" alt="ResQBite" className="w-12 h-12 object-contain mx-auto" />
      <Spinner size="lg" className="mx-auto" />
      <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted font-medium tracking-wide">
        Loading ResQBite…
      </p>
    </div>
  </div>
);
