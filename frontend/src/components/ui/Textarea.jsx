import clsx from "clsx";
import { forwardRef } from "react";

export const Textarea = forwardRef(
  ({ label, error, hint, required, rows = 4, className = "", id, ...props }, ref) => {
    const textareaId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={textareaId}
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"
          >
            {typeof label === "string" ? label.replace(/\s*\*+$/, "") : label}
            {(required || (typeof label === "string" && label.includes("*"))) && (
              <span className="text-red-500 ml-1" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          className={clsx(
            "block w-full rounded-xl border text-sm px-3.5 py-2.5 resize-y",
            "bg-white dark:bg-dark-card",
            "text-[#1F2420] dark:text-dark-text",
            "placeholder:text-[#756F67] dark:placeholder:text-dark-muted",
            "border-[#E8E2D8] dark:border-dark-border",
            "focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20",
            "dark:focus:border-[#173D29] dark:focus:ring-[#173D29]/20",
            "disabled:bg-[#FAF7F2] dark:disabled:bg-dark-surface disabled:cursor-not-allowed",
            "transition-colors duration-150",
            error ? "border-[#A64D45] focus:ring-[#A64D45]/20" : "",
            className
          )}
          aria-invalid={!!error}
          {...props}
        />
        {error && (
          <p className="mt-1.5 text-xs text-red-600 dark:text-red-400 flex items-center gap-1" role="alert">
            <span>⚠</span> {error}
          </p>
        )}
        {hint && !error && (
          <p className="mt-1.5 text-xs text-gray-500 dark:text-dark-muted">{hint}</p>
        )}
      </div>
    );
  }
);
Textarea.displayName = "Textarea";
