import clsx from "clsx";
import { forwardRef } from "react";
import { ChevronDownIcon } from "@heroicons/react/20/solid";

export const Select = forwardRef(
  ({ label, error, required, className = "", children, placeholder, id, ...props }, ref) => {
    const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
    
    // Check if custom width is passed in className (e.g. w-44, max-w-xs)
    const hasCustomWidth = /\b(w-\S+|max-w-\S+)\b/.test(className);

    return (
      <div className={clsx(hasCustomWidth ? "inline-block" : "w-full", hasCustomWidth ? className : "")}>
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-semibold text-[#1F2420] dark:text-dark-text mb-1.5"
          >
            {typeof label === "string" ? label.replace(/\s*\*+$/, "") : label}
            {(required || (typeof label === "string" && label.includes("*"))) && (
              <span className="text-[#A64D45] ml-1" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            className={clsx(
              "block w-full rounded-xl border border-[#E8E2D8] dark:border-dark-border text-sm px-3.5 py-2.5 pr-9 cursor-pointer font-medium",
              "bg-white dark:bg-dark-card",
              "text-[#1F2420] dark:text-dark-text",
              "focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20",
              "dark:focus:border-[#173D29] dark:focus:ring-[#173D29]/20",
              "disabled:bg-[#FAF7F2] dark:disabled:bg-dark-surface disabled:cursor-not-allowed",
              "appearance-none transition-colors duration-150",
              error ? "border-[#A64D45] focus:ring-[#A64D45]/20" : "",
              !hasCustomWidth ? className : ""
            )}
            aria-invalid={!!error}
            {...props}
          >
            {placeholder && (
              <option value="" className="text-[#756F67]">
                {placeholder}
              </option>
            )}
            {children}
          </select>
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#756F67] dark:text-dark-muted">
            <ChevronDownIcon className="w-4 h-4" />
          </div>
        </div>
        {error && (
          <p className="mt-1.5 text-xs text-[#A64D45] dark:text-red-400 flex items-center gap-1 font-medium" role="alert">
            <span>⚠</span> {error}
          </p>
        )}
      </div>
    );
  }
);

Select.displayName = "Select";
