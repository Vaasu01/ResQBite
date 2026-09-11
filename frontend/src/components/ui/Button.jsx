import clsx from "clsx";

const variants = {
  primary:
    "bg-[#173D29] text-white hover:bg-[#1E4631] active:bg-[#123221] shadow-xs cursor-pointer",
  secondary:
    "bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border hover:bg-[#EFEAE2] hover:border-[#E8E2D8]",
  danger:
    "bg-[#A64D45] text-white hover:bg-[#1E4631] active:bg-[#1E4631] shadow-xs cursor-pointer",
  ghost:
    "text-[#173D29] dark:text-dark-text hover:bg-[#E5ECE7] dark:hover:bg-dark-surface",
  warning:
    "bg-[#A98245] text-white hover:bg-amber-600 active:bg-amber-700 shadow-xs",
  outline:
    "border-2 border-[#173D29] text-[#173D29] dark:border-dark-border dark:text-dark-text hover:bg-[#E5ECE7] dark:hover:bg-dark-surface",
  "ghost-muted":
    "text-[#756F67] dark:text-dark-muted hover:text-[#1F2420] dark:hover:text-dark-text hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated",
};

const sizes = {
  xs: "px-2.5 py-1.5 text-xs gap-1",
  sm: "px-3   py-2   text-sm gap-1.5",
  md: "px-4   py-2   text-sm gap-2",
  lg: "px-5   py-2.5 text-base gap-2",
  xl: "px-6   py-3   text-base gap-2.5",
};

const iconSizes = {
  xs: "h-3.5 w-3.5",
  sm: "h-4   w-4",
  md: "h-4   w-4",
  lg: "h-5   w-5",
  xl: "h-5   w-5",
};

export const Button = ({
  children,
  variant  = "primary",
  size     = "md",
  loading  = false,
  disabled = false,
  fullWidth = false,
  type     = "button",
  className = "",
  leftIcon,
  rightIcon,
  ...props
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center font-medium rounded-xl",
        "transition-all duration-150",
        "focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 outline-none select-none",
        "disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className
      )}
      {...props}
    >
      {loading ? (
        <svg
          className={clsx("animate-spin flex-shrink-0", iconSizes[size])}
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      ) : leftIcon ? (
        <span className={clsx("flex-shrink-0", iconSizes[size])}>{leftIcon}</span>
      ) : null}
      {children}
      {!loading && rightIcon && (
        <span className={clsx("flex-shrink-0", iconSizes[size])}>{rightIcon}</span>
      )}
    </button>
  );
};

export const IconButton = ({ icon, label, size = "md", variant = "ghost-muted", className = "", ...props }) => (
  <Button
    variant={variant}
    size={size}
    className={clsx("!px-2", className)}
    aria-label={label}
    {...props}
  >
    {icon}
  </Button>
);
