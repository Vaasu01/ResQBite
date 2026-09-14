import { useEffect, useState } from "react";
import { listingService } from "@services/listingService.js";
import { StatCard } from "@components/ui/Card.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { EmptyState } from "@components/ui/EmptyState.jsx";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Link } from "react-router-dom";
import {
  SparklesIcon,
  TruckIcon,
  ClipboardDocumentListIcon,
  HeartIcon,
  FireIcon,
} from "@heroicons/react/24/outline";
import { format } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const STATUS_COLORS = {
  available:  "#16a34a",
  claimed:    "#3b82f6",
  assigned:   "#8b5cf6",
  picked_up:  "#06b6d4",
  delivered:  "#22c55e",
  expired:    "#9ca3af",
  cancelled:  "#d1d5db",
};

export default function DonorHistoryPage() {
  const [allListings, setAllListings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch ALL donor listings (high limit) — build stats client-side
    // This is correct: we only want THIS donor's own data, not platform-wide totals
    listingService
      .getMyListings({ limit: 200, sort: "createdAt:desc" })
      .then((res) => setAllListings(res.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader />;

  // ─── Compute donor-scoped stats ─────────────────────────────────────────────

  const byStatus = allListings.reduce((acc, l) => {
    acc[l.status] = (acc[l.status] || 0) + 1;
    return acc;
  }, {});

  const total       = allListings.length;
  const delivered   = byStatus.delivered   || 0;
  const expired     = byStatus.expired     || 0;
  const cancelled   = byStatus.cancelled   || 0;
  const available   = byStatus.available   || 0;

  // Food rescued: sum qty of delivered listings by unit
  const foodByUnit = allListings
    .filter((l) => l.status === "delivered")
    .reduce((acc, l) => {
      const unit = l.quantityUnit || "other";
      acc[unit] = (acc[unit] || 0) + (l.quantity || 0);
      return acc;
    }, {});

  // Listings per month for chart — last 6 months
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const byMonth = allListings
    .filter((l) => new Date(l.createdAt) >= sixMonthsAgo)
    .reduce((acc, l) => {
      const month = format(new Date(l.createdAt), "MMM yyyy");
      acc[month] = (acc[month] || 0) + 1;
      return acc;
    }, {});
  const chartData = Object.entries(byMonth).map(([month, count]) => ({ month, count }));

  // Pie chart data
  const pieData = Object.entries(byStatus)
    .filter(([, v]) => v > 0)
    .map(([status, count]) => ({ name: status.replace(/_/g, " "), value: count, status }));

  const deliveredListings = allListings.filter((l) => l.status === "delivered");

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Donation History &amp; Impact</h1>
        <p className="text-gray-500 text-sm mt-1">
          Your personal contribution to reducing food waste.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Listings"
          value={total}
          icon={<ClipboardDocumentListIcon className="w-5 h-5" />}
          color="primary"
        />
        <StatCard
          label="Deliveries Completed"
          value={delivered}
          icon={<TruckIcon className="w-5 h-5" />}
          color="orange"
          trend={total > 0 ? `${Math.round((delivered / total) * 100)}% success rate` : ""}
        />
        <StatCard
          label="Expired / Wasted"
          value={expired}
          icon={<FireIcon className="w-5 h-5" />}
          color="blue"
          trend="aim to reduce this"
        />
        <StatCard
          label="Impact"
          value={delivered > 0 ? `${delivered} meals` : "—"}
          icon={<HeartIcon className="w-5 h-5" />}
          color="purple"
          trend="food rescued successfully"
        />
      </div>

      {/* Food rescued by unit */}
      {Object.keys(foodByUnit).length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-card">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Food Rescued (delivered)</h3>
          <div className="flex flex-wrap gap-4">
            {Object.entries(foodByUnit).map(([unit, qty]) => (
              <div
                key={unit}
                className="bg-primary-50 rounded-lg px-4 py-3 text-center min-w-[100px]"
              >
                <p className="text-2xl font-bold text-primary-700">
                  {Number.isInteger(qty) ? qty : qty.toFixed(1)}
                </p>
                <p className="text-xs text-primary-500 mt-0.5 capitalize">{unit}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Listings per month */}
        {chartData.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-card">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">
              Listings Posted (last 6 months)
            </h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#16a34a" name="Listings" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Status breakdown pie */}
        {pieData.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-card">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Status Breakdown</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={70}
                  label={({ name, value }) => `${name}: ${value}`}
                  labelLine={false}
                >
                  {pieData.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_COLORS[entry.status] || "#9ca3af"}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Delivered listings table */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-900">
            Delivered Donations ({delivered})
          </h2>
          <Link
            to="/donor/listings?status=delivered"
            className="text-xs text-primary-600 hover:text-primary-700 font-medium"
          >
            View in Listings →
          </Link>
        </div>

        {!deliveredListings.length ? (
          <EmptyState
            icon="📦"
            title="No deliveries yet"
            description="Once your food listings are picked up and delivered, they'll appear here."
          />
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 shadow-card overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {["Listing", "Category", "Quantity", "Status", "Posted", "Updated"].map(
                      (h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {deliveredListings.map((l) => (
                    <tr key={l._id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900 max-w-[180px]">
                        <Link
                          to={`/donor/listings/${l._id}`}
                          className="truncate block hover:text-primary-700"
                        >
                          {l.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-500 capitalize">
                        {l.category?.replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {l.quantity} {l.quantityUnit}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={l.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                        {format(new Date(l.createdAt), "dd MMM yyyy")}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                        {l.updatedAt
                          ? format(new Date(l.updatedAt), "dd MMM yyyy")
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="lg:hidden divide-y divide-gray-100">
              {deliveredListings.map((l) => (
                <div key={l._id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/donor/listings/${l._id}`}
                        className="font-semibold text-sm text-gray-900 truncate block hover:text-primary-700"
                      >
                        {l.title}
                      </Link>
                      <p className="text-xs text-gray-500 capitalize mt-0.5">
                        {l.category?.replace(/_/g, " ")}
                      </p>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>

                  <div className="p-3 bg-gray-50 rounded-xl text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Quantity:</span>
                      <span className="font-medium text-gray-800">{l.quantity} {l.quantityUnit}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-gray-200">
                      <span className="text-gray-400">Posted:</span>
                      <span className="text-gray-500">{format(new Date(l.createdAt), "dd MMM yyyy")}</span>
                    </div>
                    {l.updatedAt && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-gray-400">Updated:</span>
                        <span className="text-gray-500">{format(new Date(l.updatedAt), "dd MMM yyyy")}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
