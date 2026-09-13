import clsx from "clsx";
import { forwardRef } from "react";

const baseInput = [
  "block w-full rounded-xl border text-sm",
  "bg-white dark:bg-dark-card",
  "text-[#1F2420] dark:text-dark-text",
  "placeholder:text-[#756F67] dark:placeholder:text-dark-muted",
  "border-[#E8E2D8] dark:border-dark-border",
  "focus:outline-none focus:border-[#173D29] focus:ring-1 focus:ring-[#173D29]/20",
  "dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20",
  "disabled:bg-[#FAF7F2] dark:disabled:bg-dark-surface disabled:text-[#756F67] disabled:cursor-not-allowed",
  "transition-colors duration-150",
].join(" ");

export const Input = forwardRef(
  ({ label, error, hint, required, className = "", leftIcon, rightIcon, id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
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
          {leftIcon && (
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#756F67] dark:text-dark-muted">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={clsx(
              baseInput,
              error ? "border-[#A64D45] focus:border-[#A64D45] focus:ring-[#A64D45]/20" : "",
              leftIcon  ? "pl-10" : "px-3.5",
              rightIcon ? "pr-10" : "pr-3.5",
              "py-2.5 sm:py-2.5",
              className
            )}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
            {...props}
          />
          {rightIcon && (
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#756F67] dark:text-dark-muted">
              {rightIcon}
            </div>
          )}
        </div>
        {error && (
          <p id={`${inputId}-error`} className="mt-1.5 text-xs text-[#A64D45] dark:text-red-400 flex items-center gap-1 font-medium" role="alert">
            <span>⚠</span> {error}
          </p>
        )}
        {hint && !error && (
          <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-[#667085] dark:text-dark-muted">
            {hint}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
