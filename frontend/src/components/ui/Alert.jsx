import clsx from "clsx";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ShieldExclamationIcon,
  InformationCircleIcon,
} from "@heroicons/react/20/solid";

const configs = {
  success: {
    icon:    CheckCircleIcon,
    wrapper: "bg-[#E5ECE7] dark:bg-dark-surface border-[#C2D4C8] dark:border-dark-border",
    text:    "text-[#173D29] dark:text-emerald-400 font-medium",
    icon_c:  "text-[#173D29] dark:text-emerald-400",
  },
  warning: {
    icon:    ExclamationTriangleIcon,
    wrapper: "bg-[#FCF8F1] dark:bg-dark-surface border-[#EEDFCA] dark:border-dark-border",
    text:    "text-[#A98245] dark:text-amber-400 font-medium",
    icon_c:  "text-[#A98245] dark:text-amber-400",
  },
  error: {
    icon:    ShieldExclamationIcon,
    wrapper: "bg-[#FAF4EE] dark:bg-dark-surface border-[#C2D4C8] dark:border-dark-border",
    text:    "text-[#A64D45] dark:text-rose-400 font-medium",
    icon_c:  "text-[#A64D45] dark:text-rose-400",
  },
  info: {
    icon:    InformationCircleIcon,
    wrapper: "bg-[#E5ECE7] dark:bg-dark-surface border-[#C2D4C8] dark:border-dark-border",
    text:    "text-[#173D29] dark:text-sky-300 font-medium",
    icon_c:  "text-[#173D29] dark:text-sky-400",
  },
};

export const Alert = ({
  type      = "info",
  title,
  message,
  onDismiss,
  children,
  className = "",
  showIcon  = true,
}) => {
  const c = configs[type] || configs.info;
  const Icon = c.icon;

  return (
    <div
      className={clsx("rounded-xl border p-3.5 sm:p-4 flex items-start gap-3 animate-fade-in transition-all", c.wrapper, className)}
      role="alert"
    >
      {showIcon && <Icon className={clsx("w-5 h-5 flex-shrink-0 mt-0.5", c.icon_c)} aria-hidden />}
      <div className="flex-1 min-w-0">
        {title && (
          <p className={clsx("text-xs sm:text-sm font-semibold mb-0.5", c.text)}>{title}</p>
        )}
        {message && <p className={clsx("text-xs sm:text-sm leading-relaxed", c.text)}>{message}</p>}
        {children && <div className={clsx("text-xs sm:text-sm mt-1", c.text)}>{children}</div>}
      </div>
    </div>
  );
};
