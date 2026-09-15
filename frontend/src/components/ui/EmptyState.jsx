import clsx from "clsx";

export const EmptyState = ({
  icon        = "📭",
  title       = "Nothing here yet",
  description,
  action,
  size        = "md",
  className   = "",
}) => {
  const py = size === "sm" ? "py-8" : size === "lg" ? "py-20" : "py-14";
  return (
    <div className={clsx("flex flex-col items-center justify-center text-center px-6 mx-auto", py, className)}>
      {typeof icon === "string" ? (
        <div className="text-4xl sm:text-5xl mb-3 animate-bounce-gentle select-none">{icon}</div>
      ) : (
        <div className="mb-3 text-[#E8E2D8] dark:text-dark-border">{icon}</div>
      )}
      <h3 className="text-base font-semibold text-[#1F2420] dark:text-dark-text mb-1">{title}</h3>
      {description && (
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted max-w-sm leading-relaxed mb-5 font-medium">
          {description}
        </p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
};

export const PageErrorState = ({
  title = "Failed to load page",
  description = "We couldn't retrieve the data from the server. Please check your connection or try again.",
  onRetry,
}) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[55vh] text-center px-4 py-16 animate-fade-up">
      <div className="w-16 h-16 rounded-2xl bg-[#FBF0EE] dark:bg-dark-surface border border-[#F2D6D3] dark:border-dark-border flex items-center justify-center text-3xl shadow-xs mb-4 select-none">
        ⚠️
      </div>
      <h2 className="text-lg sm:text-xl font-semibold text-[#1F2420] dark:text-dark-text mb-1 tracking-tight">
        {title}
      </h2>
      {description && (
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted max-w-sm mb-6 font-medium leading-relaxed">
          {description}
        </p>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#173D29] text-white text-xs font-semibold hover:bg-[#1E4631] transition-all shadow-xs cursor-pointer active:scale-95"
        >
          <span>Try Again</span>
        </button>
      )}
    </div>
  );
};
