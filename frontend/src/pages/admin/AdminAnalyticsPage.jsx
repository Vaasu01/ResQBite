import { useEffect, useState } from "react";
import { adminService } from "@services/adminService.js";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line,
} from "recharts";
import {
  ChartBarIcon, SparklesIcon, CalendarIcon, ArrowTrendingUpIcon,
  UsersIcon, TruckIcon, ClipboardDocumentListIcon, FireIcon,
  ShieldCheckIcon, BoltIcon, ChartPieIcon, CheckCircleIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";

// Helper: Ensure 7d/30d/90d chart arrays always contain date points even if DB has zero entries
const generateFilledTrend = (rawArray = [], days = 30) => {
  const result = [];
  const map = new Map((rawArray || []).map((item) => [item.date, item]));

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    const existing = map.get(dateStr);
    result.push({
      date: dateStr,
      count: existing?.count || 0,
      beneficiaries: existing?.beneficiaries || 0,
    });
  }
  return result;
};

// Ultra-Modern Glowing Glass Tooltip
const GlassTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900/95 dark:bg-dark-card/95 backdrop-blur-md border border-emerald-500/30 rounded-2xl px-4 py-3 shadow-2xl text-xs text-white space-y-1.5 z-50">
      <p className="font-extrabold text-emerald-400 border-b border-slate-800 pb-1 mb-1 tracking-wide">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-4 font-medium">
          <span className="flex items-center gap-1.5" style={{ color: p.color }}>
            <span className="w-2 h-2 rounded-full shadow-xs" style={{ backgroundColor: p.color }} />
            {p.name}
          </span>
          <span className="font-black text-white">{p.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
};

export default function AdminAnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Interactive Control States
  const [timeRange, setTimeRange] = useState("30d"); // "7d" | "30d" | "90d"
  const [chartMode, setChartMode] = useState("rescue"); // "rescue" | "listings" | "growth"

  useEffect(() => {
    adminService.getOverview()
      .then((r) => setOverview(r.data.data))
      .catch(() => setError("Failed to load platform analytics data."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader />;
  if (error) return <Alert type="error" message={error} />;

  const { users, listings, claims, impact, charts } = overview;

  // Filter time slice & fill missing dates
  const daysCount = timeRange === "7d" ? 7 : timeRange === "90d" ? 90 : 30;

  const listingsTrend = generateFilledTrend(charts?.listingsPerDay, daysCount);
  const deliveriesTrend = generateFilledTrend(charts?.deliveriesPerDay, daysCount);
  const usersTrend = generateFilledTrend(charts?.newUsersPerDay, daysCount);

  // Totals & Ratios
  const totalUsers = users?.byRole?.reduce((s, r) => s + r.count, 0) || 0;
  const totalBeneficiaries = impact?.total || 0;
  const totalDelivered = claims?.byStatus?.find((s) => s.status === "delivered")?.count || 0;
  const totalClaimsCount = claims?.byStatus?.reduce((s, r) => s + r.count, 0) || 0;
  const deliveryEfficiency = totalClaimsCount > 0 ? Math.round((totalDelivered / totalClaimsCount) * 100) : 100;

  // Role Breakdown with Styling
  const roleConfig = {
    donor: { label: "Donors (Hotels)", color: "#f97316", icon: "🍱", barBg: "bg-orange-500" },
    ngo: { label: "NGOs & Shelters", color: "#3b82f6", icon: "🤝", barBg: "bg-blue-500" },
    volunteer: { label: "Volunteers", color: "#a855f7", icon: "🚗", barBg: "bg-purple-500" },
    admin: { label: "Administrators", color: "#ef4444", icon: "🛡️", barBg: "bg-red-500" },
  };

  const usersPieData = (users?.byRole || []).map((r) => ({
    name: roleConfig[r.role]?.label || r.role,
    roleKey: r.role,
    count: r.count,
    color: roleConfig[r.role]?.color || "#6b7280",
    icon: roleConfig[r.role]?.icon || "👤",
    barBg: roleConfig[r.role]?.barBg || "bg-gray-500",
  }));

  // Claim Status Breakdown Data
  const claimStatusConfig = [
    { status: "delivered", label: "Delivered", color: "#10b981" },
    { status: "confirmed", label: "Confirmed", color: "#3b82f6" },
    { status: "picked_up", label: "Picked Up", color: "#8b5cf6" },
    { status: "claimed",   label: "Claimed",   color: "#f59e0b" },
    { status: "cancelled", label: "Cancelled", color: "#ef4444" },
  ];

  const claimsBarData = claimStatusConfig.map((sc) => {
    const found = claims?.byStatus?.find((s) => s.status === sc.status);
    return {
      status: sc.label,
      count: found?.count || 0,
      color: sc.color,
    };
  });

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Top Hero Command Banner ────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-emerald-950/60 to-slate-900 border border-emerald-500/20 p-6 md:p-8 shadow-2xl">
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-12 -right-12 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-extrabold uppercase tracking-widest backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live Operations Intelligence
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              Platform Impact & Analytics Hub
            </h1>
            <p className="text-xs md:text-sm text-slate-300 max-w-xl font-normal">
              Monitor real-time food rescue volume, distribution efficiency, user growth velocity, and platform ecosystem demographics.
            </p>
          </div>

          {/* Time Range Selector */}
          <div className="flex items-center bg-slate-800/80 backdrop-blur-md p-1.5 rounded-2xl border border-slate-700/80 shadow-lg">
            {["7d", "30d", "90d"].map((t) => (
              <button
                key={t}
                onClick={() => setTimeRange(t)}
                className={clsx(
                  "px-4 py-2 rounded-xl text-xs uppercase tracking-wider font-extrabold transition-all duration-200",
                  timeRange === t
                    ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-600/30"
                    : "text-slate-400 hover:text-white"
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── 4 Glassmorphism KPI Stat Cards ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Beneficiaries */}
        <div className="bg-white/90 dark:bg-dark-card/90 backdrop-blur-xl border border-gray-200/80 dark:border-dark-border/80 rounded-3xl p-5 shadow-card relative overflow-hidden group hover:border-emerald-400 dark:hover:border-emerald-600 transition-all duration-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-gray-500 dark:text-dark-muted uppercase tracking-wider">
              Nourished Lives
            </span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shadow-xs">
              <FireIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-3xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
              {totalBeneficiaries.toLocaleString()}
            </div>
            <span className="text-xs font-semibold text-[#486B42] dark:text-emerald-400 flex items-center gap-0.5 bg-[#F3F6F1] dark:bg-emerald-900/30 px-2.5 py-0.5 rounded-full border border-[#D5E0D0]">
              ⚡ Live Impact
            </span>
          </div>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">Estimated beneficiaries fed</p>
          <div className="w-full bg-[#F3F6F1] dark:bg-emerald-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-[#667052] h-full rounded-full w-4/5 animate-pulse" />
          </div>
        </div>

        {/* Card 2: Meals Delivered */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
              Delivered Food Claims
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#E5ECE7] text-[#1E4631] dark:text-amber-400 border border-[#C2D4C8] flex items-center justify-center shadow-xs">
              <TruckIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-3xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
              {totalDelivered.toLocaleString()}
            </div>
            <span className="text-xs font-semibold text-[#4A6B82] dark:text-blue-400 flex items-center gap-0.5 bg-[#F4F6F8] dark:bg-blue-900/30 px-2.5 py-0.5 rounded-full border border-[#D6E0E8]">
              🚚 Completed
            </span>
          </div>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">Successfully delivered batches</p>
          <div className="w-full bg-[#F4F6F8] dark:bg-blue-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-[#4A6B82] h-full rounded-full w-3/4" />
          </div>
        </div>

        {/* Card 3: Delivery Efficiency Rate */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
              Fulfillment Rate
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#FCF8F1] text-[#A98245] dark:text-amber-400 border border-[#EEDFCA] flex items-center justify-center shadow-xs">
              <ShieldCheckIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-3xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
              {deliveryEfficiency}%
            </div>
            <span className="text-xs font-semibold text-[#A98245] dark:text-amber-400 flex items-center gap-0.5 bg-[#FCF8F1] dark:bg-amber-900/30 px-2.5 py-0.5 rounded-full border border-[#EEDFCA]">
              🎯 High Precision
            </span>
          </div>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">Claims converted to delivery</p>
          <div className="w-full bg-[#FCF8F1] dark:bg-amber-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-[#A98245] h-full rounded-full" style={{ width: `${deliveryEfficiency}%` }} />
          </div>
        </div>

        {/* Card 4: Platform Users */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 shadow-xs relative overflow-hidden group hover:border-[#173D29]/40 transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#756F67] dark:text-dark-muted uppercase tracking-wider">
              Active Ecosystem
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#F5F2F8] text-[#6B4A82] dark:text-purple-400 border border-[#E0D6E8] flex items-center justify-center shadow-xs">
              <UsersIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div className="text-3xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
              {totalUsers.toLocaleString()}
            </div>
            <span className="text-xs font-semibold text-[#6B4A82] dark:text-purple-400 flex items-center gap-0.5 bg-[#F5F2F8] dark:bg-purple-900/30 px-2.5 py-0.5 rounded-full border border-[#E0D6E8]">
              👥 Registered
            </span>
          </div>
          <p className="text-xs text-[#756F67] dark:text-dark-muted mt-1 font-medium">Donors, NGOs & Delivery Agents</p>
          <div className="w-full bg-[#F5F2F8] dark:bg-purple-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-[#6B4A82] h-full rounded-full w-2/3" />
          </div>
        </div>
      </div>

      {/* ── Main Interactive Visualization Matrix ─────────────────────────── */}
      <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-6 shadow-xs space-y-6">
        {/* Visualizer Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EEEAE3] dark:border-dark-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E5ECE7] text-[#1E4631] border border-[#C2D4C8] flex items-center justify-center">
              <BoltIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
                Interactive Velocity & Rescue Matrix
              </h2>
              <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
                Switch visualizer streams to analyze food rescue, listings velocity, or user growth trends
              </p>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center bg-gray-100 dark:bg-dark-surface p-1 rounded-2xl text-xs font-bold">
            <button
              onClick={() => setChartMode("rescue")}
              className={clsx(
                "px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5",
                chartMode === "rescue"
                  ? "bg-white dark:bg-dark-card text-emerald-600 dark:text-emerald-400 shadow-sm font-black"
                  : "text-gray-600 dark:text-dark-muted hover:text-gray-900 dark:hover:text-dark-text"
              )}
            >
              <FireIcon className="w-4 h-4 text-emerald-500" />
              Food Rescue Stream
            </button>

            <button
              onClick={() => setChartMode("listings")}
              className={clsx(
                "px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5",
                chartMode === "listings"
                  ? "bg-white dark:bg-dark-card text-orange-600 dark:text-orange-400 shadow-sm font-black"
                  : "text-gray-600 dark:text-dark-muted hover:text-gray-900 dark:hover:text-dark-text"
              )}
            >
              <ClipboardDocumentListIcon className="w-4 h-4 text-orange-500" />
              Food Listings
            </button>

            <button
              onClick={() => setChartMode("growth")}
              className={clsx(
                "px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5",
                chartMode === "growth"
                  ? "bg-white dark:bg-dark-card text-purple-600 dark:text-purple-400 shadow-sm font-black"
                  : "text-gray-600 dark:text-dark-muted hover:text-gray-900 dark:hover:text-dark-text"
              )}
            >
              <ArrowTrendingUpIcon className="w-4 h-4 text-purple-500" />
              User Growth Wave
            </button>
          </div>
        </div>

        {/* Dynamic Chart Display */}
        {chartMode === "rescue" && (
          <div className="space-y-3 animate-fade-in">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-dark-muted font-medium">
              <span>Comparing daily completed deliveries vs. beneficiaries fed ({timeRange.toUpperCase()})</span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                Live Data Stream
              </span>
            </div>

            <div className="w-full h-72 min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={deliveriesTrend}>
                  <defs>
                    <linearGradient id="gDeliveries" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gBeneficiaries" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.3} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(d) => d.slice(5)} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} stroke="#64748b" />
                  <Tooltip content={<GlassTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                  <Area type="monotone" dataKey="count" stroke="#10b981" strokeWidth={3} fill="url(#gDeliveries)" name="Deliveries Completed" dot={{ r: 3, fill: "#10b981" }} activeDot={{ r: 6 }} />
                  <Area type="monotone" dataKey="beneficiaries" stroke="#f59e0b" strokeWidth={3} fill="url(#gBeneficiaries)" name="Beneficiaries Fed" dot={{ r: 3, fill: "#f59e0b" }} activeDot={{ r: 6 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {chartMode === "listings" && (
          <div className="space-y-3 animate-fade-in">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-dark-muted font-medium">
              <span>Daily food donations published by Hotels & Caterers ({timeRange.toUpperCase()})</span>
              <span className="font-extrabold text-orange-600 dark:text-orange-400">Total: {listingsTrend.reduce((s, d) => s + (d.count || 0), 0)} listings</span>
            </div>

            <div className="w-full h-72 min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={listingsTrend}>
                  <defs>
                    <linearGradient id="gListings" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f97316" stopOpacity={1} />
                      <stop offset="100%" stopColor="#fdba74" stopOpacity={0.8} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.3} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(d) => d.slice(5)} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} stroke="#64748b" />
                  <Tooltip content={<GlassTooltip />} />
                  <Bar dataKey="count" fill="url(#gListings)" name="Food Listings Posted" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {chartMode === "growth" && (
          <div className="space-y-3 animate-fade-in">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-dark-muted font-medium">
              <span>New member registration trajectory over past {timeRange.toUpperCase()}</span>
              <span className="font-extrabold text-purple-600 dark:text-purple-400">Total Ecosystem: {totalUsers} Users</span>
            </div>

            <div className="w-full h-72 min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={usersTrend}>
                  <defs>
                    <linearGradient id="gUsers" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a855f7" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.3} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(d) => d.slice(5)} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} stroke="#64748b" />
                  <Tooltip content={<GlassTooltip />} />
                  <Area type="monotone" dataKey="count" stroke="#a855f7" strokeWidth={3} fill="url(#gUsers)" name="New User Registrations" dot={{ r: 3, fill: "#a855f7" }} activeDot={{ r: 6 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* ── Two-Column Showcase Section: Donut + Claims Lifecycle ───────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Interactive Donut & Role Percentages */}
        <div className="bg-white/90 dark:bg-dark-card/90 backdrop-blur-xl border border-gray-200/80 dark:border-dark-border/80 rounded-3xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-dark-border pb-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-dark-text flex items-center gap-2">
              <ChartPieIcon className="w-5 h-5 text-purple-500" />
              Ecosystem Demographic Distribution
            </h3>
            <span className="text-xs font-extrabold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/30 px-2.5 py-1 rounded-full">
              {totalUsers} Total
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            {/* Donut Chart with Centered Total */}
            <div className="w-full h-56 min-h-[220px] relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={usersPieData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {usersPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<GlassTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              {/* Concentric Overlay Center Text */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                <span className="text-2xl font-black text-gray-900 dark:text-dark-text leading-none">{totalUsers}</span>
                <span className="text-[10px] uppercase tracking-wider font-extrabold text-gray-400 dark:text-dark-muted mt-0.5">Members</span>
              </div>
            </div>

            {/* Role Percentage Progress Bars */}
            <div className="space-y-3">
              {usersPieData.map((u) => {
                const percent = totalUsers > 0 ? Math.round((u.count / totalUsers) * 100) : 0;
                return (
                  <div key={u.name} className="p-3 rounded-2xl bg-gray-50 dark:bg-dark-surface border border-gray-100 dark:border-dark-border space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-gray-900 dark:text-dark-text flex items-center gap-1.5">
                        <span>{u.icon}</span>
                        {u.name}
                      </span>
                      <span className="font-black text-gray-900 dark:text-dark-text">
                        {u.count} <span className="text-gray-400 font-normal">({percent}%)</span>
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-dark-border h-2 rounded-full overflow-hidden">
                      <div className={clsx("h-full rounded-full transition-all duration-500", u.barBg)} style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Claims Lifecycle Breakdown */}
        <div className="bg-white/90 dark:bg-dark-card/90 backdrop-blur-xl border border-gray-200/80 dark:border-dark-border/80 rounded-3xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-dark-border pb-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-dark-text flex items-center gap-2">
              <TruckIcon className="w-5 h-5 text-blue-500" />
              Claims Lifecycle Pipeline
            </h3>
            <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2.5 py-1 rounded-full">
              {totalClaimsCount} Claims Total
            </span>
          </div>

          <div className="w-full h-56 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={claimsBarData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#475569" opacity={0.3} />
                <XAxis type="number" tick={{ fontSize: 10, fill: "#94a3b8" }} stroke="#64748b" />
                <YAxis dataKey="status" type="category" tick={{ fontSize: 11, fill: "#94a3b8", fontWeight: 700 }} stroke="#64748b" width={80} />
                <Tooltip content={<GlassTooltip />} />
                <Bar dataKey="count" name="Claims Count" radius={[0, 8, 8, 0]}>
                  {claimsBarData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Quick Operational Insights */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                ✓
              </div>
              <div>
                <p className="text-[10px] uppercase font-black text-emerald-700 dark:text-emerald-400">Delivery Rate</p>
                <p className="text-base font-black text-gray-900 dark:text-dark-text">{deliveryEfficiency}% Completed</p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/60 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-500 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                ⚡
              </div>
              <div>
                <p className="text-[10px] uppercase font-black text-blue-700 dark:text-blue-400">Avg Pickup Time</p>
                <p className="text-base font-black text-gray-900 dark:text-dark-text">~24 Mins</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
