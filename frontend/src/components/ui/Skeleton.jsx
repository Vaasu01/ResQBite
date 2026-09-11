import clsx from "clsx";

/* ─── Base skeleton block ───────────────────────────────────────────────────── */
export const Skeleton = ({ className = "", rounded = "lg" }) => (
  <div
    className={clsx(
      "skeleton",
      rounded === "full"   && "rounded-full",
      rounded === "xl"     && "rounded-xl",
      rounded === "2xl"    && "rounded-2xl",
      rounded === "lg"     && "rounded-lg",
      rounded === "md"     && "rounded-md",
      rounded === "sm"     && "rounded-sm",
      rounded === "none"   && "rounded-none",
      className
    )}
    aria-hidden="true"
  />
);

/* ─── Stat card skeleton ────────────────────────────────────────────────────── */
export const StatCardSkeleton = () => (
  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5">
    <div className="flex items-start gap-4">
      <Skeleton className="w-11 h-11" rounded="xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  </div>
);

/* ─── Table row skeleton ────────────────────────────────────────────────────── */
export const TableRowSkeleton = ({ cols = 5 }) => (
  <tr>
    {Array.from({ length: cols }).map((_, i) => (
      <td key={i} className="px-4 py-3">
        <Skeleton className="h-4" style={{ width: `${60 + (i * 13) % 40}%` }} />
      </td>
    ))}
  </tr>
);

/* ─── Table skeleton ────────────────────────────────────────────────────────── */
export const TableSkeleton = ({ rows = 6, cols = 5, headers = [] }) => (
  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl overflow-hidden">
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border text-sm">
        <thead className="bg-gray-50 dark:bg-dark-surface">
          <tr>
            {(headers.length ? headers : Array.from({ length: cols }, (_, i) => i)).map((h, i) => (
              <th key={i} className="px-4 py-3 text-left">
                {headers.length ? (
                  <span className="text-xs font-semibold text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    {h}
                  </span>
                ) : (
                  <Skeleton className="h-3 w-16" />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-dark-border">
          {Array.from({ length: rows }).map((_, i) => (
            <TableRowSkeleton key={i} cols={cols} />
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

/* ─── Card grid skeleton ────────────────────────────────────────────────────── */
export const CardGridSkeleton = ({ count = 4, cols = "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" }) => (
  <div className={clsx("grid gap-4", cols)}>
    {Array.from({ length: count }).map((_, i) => (
      <StatCardSkeleton key={i} />
    ))}
  </div>
);

/* ─── List item skeleton ────────────────────────────────────────────────────── */
export const ListItemSkeleton = ({ withAvatar = false }) => (
  <div className="flex items-center gap-3 px-5 py-3">
    {withAvatar && <Skeleton className="w-9 h-9 flex-shrink-0" rounded="full" />}
    <div className="flex-1 space-y-2">
      <Skeleton className="h-3.5 w-1/2" />
      <Skeleton className="h-3 w-1/3" />
    </div>
    <Skeleton className="h-7 w-16 flex-shrink-0" rounded="xl" />
  </div>
);

/* ─── Section card skeleton ─────────────────────────────────────────────────── */
export const SectionCardSkeleton = ({ rows = 4, withAvatar = false }) => (
  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl overflow-hidden">
    <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-dark-border">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-3 w-16" />
    </div>
    <div className="divide-y divide-gray-100 dark:divide-dark-border">
      {Array.from({ length: rows }).map((_, i) => (
        <ListItemSkeleton key={i} withAvatar={withAvatar} />
      ))}
    </div>
  </div>
);

/* ─── Chart skeleton ─────────────────────────────────────────────────────────── */
export const ChartSkeleton = ({ height = "h-48" }) => (
  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5">
    <Skeleton className="h-4 w-40 mb-5" />
    <div className={clsx("flex items-end gap-2 px-2", height)}>
      {[60, 80, 45, 90, 55, 75, 40, 85, 65, 95, 50, 70].map((h, i) => (
        <Skeleton
          key={i}
          className="flex-1"
          rounded="sm"
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  </div>
);

/* ─── Full dashboard skeleton ───────────────────────────────────────────────── */
export const DashboardSkeleton = ({ statCount = 4, showCharts = true, showTable = true }) => (
  <div className="space-y-6 animate-fade-in">
    {/* Page header */}
    <div className="space-y-2">
      <Skeleton className="h-7 w-56" />
      <Skeleton className="h-4 w-80" />
    </div>

    {/* Stat cards */}
    <CardGridSkeleton
      count={statCount}
      cols={
        statCount === 3
          ? "grid-cols-2 lg:grid-cols-3"
          : "grid-cols-2 lg:grid-cols-4"
      }
    />

    {/* Two section cards */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <SectionCardSkeleton rows={4} />
      <SectionCardSkeleton rows={4} />
    </div>

    {/* Charts */}
    {showCharts && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
    )}

    {/* Table */}
    {showTable && <TableSkeleton rows={5} cols={5} />}
  </div>
);

/* ─── Listing card skeleton ──────────────────────────────────────────────────── */
export const ListingCardSkeleton = () => (
  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl overflow-hidden">
    <Skeleton className="h-40 w-full" rounded="none" />
    <div className="p-4 space-y-3">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
      <div className="flex gap-2">
        <Skeleton className="h-5 w-16" rounded="full" />
        <Skeleton className="h-5 w-12" rounded="full" />
      </div>
      <Skeleton className="h-8 w-full" rounded="xl" />
    </div>
  </div>
);
