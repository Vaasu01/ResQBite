import { useEffect, useState } from "react";
import { claimService } from "@services/claimService.js";
import { StatCard } from "@components/ui/Card.jsx";
import { PageLoader } from "@components/ui/Spinner.jsx";
import { SparklesIcon, TruckIcon, CheckCircleIcon, HeartIcon } from "@heroicons/react/24/outline";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";

const STATUS_COLORS = {
  delivered: "#16a34a",
  confirmed: "#3b82f6",
  pending: "#f59e0b",
  cancelled: "#9ca3af",
  rejected: "#ef4444",
  assigned: "#8b5cf6",
  picked_up: "#06b6d4",
};

export default function NgoImpactPage() {
  const [impact, setImpact] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    claimService.getNgoImpact()
      .then((res) => setImpact(res.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader />;

  const delivered = impact.find((i) => i.status === "delivered");
  const totalClaims = impact.reduce((s, i) => s + i.count, 0);
  const totalBeneficiaries = impact.reduce((s, i) => s + (i.totalBeneficiaries || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Your Impact</h1>
        <p className="text-gray-500 text-sm mt-1">Track the difference your NGO is making.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Claims" value={totalClaims} icon={<TruckIcon className="w-5 h-5" />} color="primary" />
        <StatCard label="Deliveries Completed" value={delivered?.count || 0} icon={<CheckCircleIcon className="w-5 h-5" />} color="orange" />
        <StatCard label="People Fed" value={(delivered?.totalBeneficiaries || 0).toLocaleString()} icon={<SparklesIcon className="w-5 h-5" />} color="blue" />
        <StatCard label="Total Beneficiaries" value={totalBeneficiaries.toLocaleString()} icon={<HeartIcon className="w-5 h-5" />} color="purple" />
      </div>

      {/* Claims by status chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-card">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Claims by Status</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={impact} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="status" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} label={{ position: "top", fontSize: 11 }}>
              {impact.map((entry) => (
                <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#6b7280"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Breakdown table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                {["Status", "Claims", "Beneficiaries"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {impact.map((row) => (
                <tr key={row.status} className="hover:bg-gray-50">
                  <td className="px-4 py-3 capitalize font-medium text-gray-700">{row.status.replace("_", " ")}</td>
                  <td className="px-4 py-3 text-gray-600">{row.count}</td>
                  <td className="px-4 py-3 text-gray-600">{(row.totalBeneficiaries || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
