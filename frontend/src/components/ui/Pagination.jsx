import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/20/solid";
import clsx from "clsx";

export const Pagination = ({ page, currentPage, totalPages, onPageChange, hasNext, hasPrev, total, limit }) => {
  const activePage = page || currentPage || 1;

  if (!totalPages || totalPages <= 1) return null;

  const canPrev = hasPrev !== undefined ? hasPrev : activePage > 1;
  const canNext = hasNext !== undefined ? hasNext : activePage < totalPages;

  const getPages = () => {
    const pages = [];
    const delta = 1;
    const left  = Math.max(1, activePage - delta);
    const right = Math.min(totalPages, activePage + delta);

    if (left > 1) {
      pages.push(1);
      if (left > 2) pages.push("…");
    }
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < totalPages) {
      if (right < totalPages - 1) pages.push("…");
      pages.push(totalPages);
    }
    return pages;
  };

  const from = total ? (activePage - 1) * (limit || 20) + 1 : null;
  const to   = total ? Math.min(activePage * (limit || 20), total) : null;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-[#E8E2D8] dark:border-dark-border text-xs">
      {/* Info */}
      <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium text-center sm:text-left">
        {total ? (
          <>Showing <span className="font-semibold text-[#1F2420] dark:text-dark-text">{from}–{to}</span> of <span className="font-semibold text-[#1F2420] dark:text-dark-text">{total}</span></>
        ) : (
          <>Page <span className="font-semibold text-[#1F2420] dark:text-dark-text">{activePage}</span> of <span className="font-semibold text-[#1F2420] dark:text-dark-text">{totalPages}</span></>
        )}
      </p>

      {/* Buttons */}
      <div className="flex items-center justify-center flex-wrap gap-1">
        <button
          onClick={() => onPageChange(activePage - 1)}
          disabled={!canPrev}
          className="p-1.5 rounded-lg text-[#756F67] dark:text-dark-muted hover:bg-[#E5ECE7] hover:text-[#173D29] dark:hover:bg-dark-elevated disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          aria-label="Previous page"
        >
          <ChevronLeftIcon className="w-4 h-4" />
        </button>

        {getPages().map((p, i) =>
          p === "…" ? (
            <span key={`ellipsis-${i}`} className="px-2 text-[#756F67] dark:text-dark-muted text-xs">
              …
            </span>
          ) : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={clsx(
                "min-w-[32px] h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                p === activePage
                  ? "bg-[#173D29] text-white shadow-xs"
                  : "text-[#1F2420] dark:text-dark-text hover:bg-[#E5ECE7] hover:text-[#173D29] dark:hover:bg-dark-elevated"
              )}
              aria-current={p === activePage ? "page" : undefined}
            >
              {p}
            </button>
          )
        )}

        <button
          onClick={() => onPageChange(activePage + 1)}
          disabled={!canNext}
          className="p-1.5 rounded-lg text-[#756F67] dark:text-dark-muted hover:bg-[#E5ECE7] hover:text-[#173D29] dark:hover:bg-dark-elevated disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          aria-label="Next page"
        >
          <ChevronRightIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
