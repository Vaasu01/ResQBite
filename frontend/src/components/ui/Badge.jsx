import clsx from "clsx";

const variants = {
  gray:    "bg-[#EFEAE2] dark:bg-dark-surface text-[#756F67] dark:text-dark-muted border border-[#E8E2D8] dark:border-dark-border font-semibold",
  green:   "bg-[#E5ECE7] dark:bg-emerald-950/40 text-[#173D29] dark:text-emerald-300 border border-[#C2D4C8] dark:border-emerald-800/60 font-semibold",
  emerald: "bg-[#E5ECE7] dark:bg-emerald-950/40 text-[#173D29] dark:text-emerald-300 border border-[#C2D4C8] dark:border-emerald-800/60 font-semibold",
  blue:    "bg-[#F4F6F8] dark:bg-blue-950/40 text-[#4A6B82] dark:text-blue-300 border border-[#D6E0E8] dark:border-blue-800/60 font-semibold",
  yellow:  "bg-[#FCF8F1] dark:bg-amber-950/40 text-[#A98245] dark:text-amber-300 border border-[#EEDFCA] dark:border-amber-800/60 font-semibold",
  red:     "bg-[#FAF4EE] dark:bg-rose-950/40 text-[#A64D45] dark:text-rose-300 border border-[#C2D4C8] dark:border-rose-800/60 font-semibold",
  orange:  "bg-[#E5ECE7] dark:bg-amber-950/40 text-[#1E4631] dark:text-amber-300 border border-[#C2D4C8] dark:border-amber-800/60 font-semibold",
  purple:  "bg-[#F5F2F8] dark:bg-purple-950/40 text-[#6B4A82] dark:text-purple-300 border border-[#E0D6E8] dark:border-purple-800/60 font-semibold",
  cyan:    "bg-[#F2F8F8] dark:bg-cyan-950/40 text-[#4A8282] dark:text-cyan-300 border border-[#D6E8E8] dark:border-cyan-800/60 font-semibold",
};

const statusColors = {
  available:          "green",
  claimed:            "blue",
  picked_up:          "purple",
  delivered:          "green",
  expired:            "gray",
  cancelled:          "gray",
  pending:            "yellow",
  confirmed:          "blue",
  rejected:           "red",
  rejected_at_pickup: "red",
  ngo_rejected:       "red",
  assigned:           "purple",
  active:             "green",
  suspended:          "red",
};

const statusDots = {
  available:          "bg-[#2E7D32]",
  claimed:            "bg-[#4A6B82]",
  confirmed:          "bg-[#4A6B82]",
  assigned:           "bg-[#6B4A82]",
  picked_up:          "bg-[#6B4A82]",
  delivered:          "bg-[#2E7D32]",
  expired:            "bg-[#756F67]",
  cancelled:          "bg-[#756F67]",
  pending:            "bg-[#A98245]",
  rejected:           "bg-[#A64D45]",
  rejected_at_pickup: "bg-[#A64D45]",
  ngo_rejected:       "bg-[#A64D45]",
  active:             "bg-[#2E7D32]",
  suspended:          "bg-[#A64D45]",
};

export const Badge = ({
  children,
  variant  = "gray",
  status,
  size     = "sm",
  dot      = false,
  className = "",
}) => {
  const color = status ? (statusColors[status] || "gray") : variant;
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full whitespace-nowrap shadow-xs font-sans",
        size === "xs" ? "px-2    py-0.5 text-[11px]" :
        size === "sm" ? "px-2.5  py-0.5 text-xs" :
                        "px-3    py-1   text-sm",
        variants[color],
        className
      )}
    >
      {(dot || status) && (
        <span
          className={clsx(
            "w-1.5 h-1.5 rounded-full flex-shrink-0",
            status ? statusDots[status] || "bg-[#756F67]" : "bg-current opacity-80"
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
};

export const StatusBadge = ({ status, className = "" }) => {
  const labels = {
    available:          "Available",
    claimed:            "Claimed",
    picked_up:          "Picked Up",
    delivered:          "Delivered",
    expired:            "Expired",
    cancelled:          "Cancelled",
    pending:            "Pending",
    confirmed:          "Confirmed",
    rejected:           "Rejected",
    rejected_at_pickup: "Rejected (Pickup)",
    ngo_rejected:       "Rejected (Delivery)",
    assigned:           "Assigned",
    active:             "Active",
    suspended:          "Suspended",
  };

  const dotColor = statusDots[status] || "bg-[#756F67]";

  return (
    <span className={clsx("inline-flex items-center gap-1.5 font-semibold text-xs text-[#1F2420] dark:text-dark-text whitespace-nowrap font-sans", className)}>
      <span className={clsx("w-2 h-2 rounded-full flex-shrink-0", dotColor)} aria-hidden="true" />
      <span>{labels[status] || status}</span>
    </span>
  );
};
