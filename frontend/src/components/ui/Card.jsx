import clsx from "clsx";

/* ─── Base Card ─────────────────────────────────────────────────────────────── */
export const Card = ({
  children,
  className = "",
  padding   = true,
  hover     = false,
  onClick,
  as: Tag   = "div",
}) => (
  <Tag
    onClick={onClick}
    className={clsx(
      "bg-white dark:bg-dark-card",
      "border border-[#E8E2D8] dark:border-dark-border",
      "rounded-2xl shadow-xs",
      padding && "p-5 sm:p-6",
      hover && [
        "cursor-pointer",
        "transition-all duration-200",
        "hover:border-[#173D29]/40 dark:hover:border-dark-elevated",
        "hover:-translate-y-0.5",
      ],
      className
    )}
  >
    {children}
  </Tag>
);

/* ─── Card Header ───────────────────────────────────────────────────────────── */
export const CardHeader = ({ title, subtitle, action, className = "" }) => (
  <div className={clsx("flex items-start justify-between mb-4", className)}>
    <div>
      <h3 className="text-base font-semibold text-[#1F2420] dark:text-dark-text">
        {title}
      </h3>
      {subtitle && (
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-0.5 font-medium">{subtitle}</p>
      )}
    </div>
    {action && <div className="ml-4 flex-shrink-0">{action}</div>}
  </div>
);

/* ─── Stat Card ─────────────────────────────────────────────────────────────── */
export const StatCard = ({ label, value, icon, subtext, trend, trendUp, loading = false }) => {
  return (
    <Card className="animate-fade-up p-5 sm:p-6 border border-[#E8E2D8] dark:border-dark-border rounded-2xl bg-white dark:bg-dark-card shadow-[0_4px_16px_rgba(31,36,32,0.05)] hover:border-[#173D29]/40 transition-all duration-200 group">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider truncate flex items-center gap-1.5">
            <span>{label}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#173D29]" />
          </p>
          {loading ? (
            <div className="mt-2 skeleton h-8 w-24" />
          ) : (
            <p className="text-2xl sm:text-3xl font-semibold mt-1.5 tabular-nums text-[#1F2420] dark:text-dark-text tracking-tight">
              {value ?? "—"}
            </p>
          )}
          {subtext && !loading && (
            <p className="text-xs font-medium mt-1 truncate text-[#173D29] dark:text-emerald-400">
              {subtext}
            </p>
          )}
          {trend && !loading && (
            <p className={clsx(
              "text-xs mt-1 font-medium",
              trendUp === true  && "text-[#173D29]",
              trendUp === false && "text-[#A64D45]",
              trendUp === undefined && "text-[#756F67] dark:text-dark-muted"
            )}>
              {trend}
            </p>
          )}
        </div>
        {icon && (
          <div className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center bg-[#E5ECE7] dark:bg-dark-surface text-[#173D29] dark:text-dark-muted border border-[#C2D4C8] group-hover:bg-[#173D29] group-hover:text-white transition-colors">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
};

/* ─── Section Card (titled panel) ───────────────────────────────────────────── */
export const SectionCard = ({ title, action, children, className = "" }) => (
  <Card padding={false} className={clsx("overflow-hidden", className)}>
    <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8E2D8] dark:border-dark-border">
      <h3 className="text-sm font-semibold text-[#1F2420] dark:text-dark-text">{title}</h3>
      {action && <div>{action}</div>}
    </div>
    <div>{children}</div>
  </Card>
);
