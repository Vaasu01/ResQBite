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
