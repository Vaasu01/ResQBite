import { Link } from "react-router-dom";
import { formatDistanceToNow, format } from "date-fns";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { TruckIcon, ClockIcon, UserGroupIcon } from "@heroicons/react/24/outline";

export const ClaimCard = ({ claim, linkBase, actions }) => {
  const listing = claim.listingId;
  const ngo = claim.ngoId;
  const volunteer = claim.volunteerId;

  return (
    <div className="bg-white dark:bg-dark-card rounded-2xl border border-[#E8E2D8] dark:border-dark-border shadow-xs p-4 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`${linkBase || "/ngo/claims"}/${claim._id}`}
            className="text-sm font-semibold text-[#1F2420] dark:text-dark-text hover:text-[#173D29] line-clamp-1"
          >
            {listing?.title || "Food Listing"}
          </Link>
          {listing?.pickupAddress?.city && (
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">{listing.pickupAddress.city}</p>
          )}
        </div>
        <StatusBadge status={claim.status} />
      </div>

      {/* Details */}
      <div className="grid grid-cols-2 gap-2 text-xs text-[#756F67] dark:text-dark-muted font-medium">
        {ngo?.name && (
          <span className="flex items-center gap-1 col-span-2">
            <UserGroupIcon className="w-3.5 h-3.5 text-[#173D29]" />
            {ngo.organizationName || ngo.name}
          </span>
        )}
        {volunteer?.name && (
          <span className="flex items-center gap-1 col-span-2">
            <TruckIcon className="w-3.5 h-3.5 text-[#173D29]" />
            Delivery Agent: {volunteer.name}
          </span>
        )}
        {claim.estimatedBeneficiaries && (
          <span className="flex items-center gap-1">
            <UserGroupIcon className="w-3.5 h-3.5" />
            ~{claim.estimatedBeneficiaries} beneficiaries
          </span>
        )}
        <span className="flex items-center gap-1">
          <ClockIcon className="w-3.5 h-3.5" />
          {formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })}
        </span>
      </div>

      {/* NGO note */}
      {claim.ngoNote && (
        <p className="text-xs text-[#1F2420] dark:text-dark-text bg-[#FAF7F2] dark:bg-dark-surface rounded-xl border border-[#E8E2D8] dark:border-dark-border px-3 py-2 line-clamp-2 font-medium">
          {claim.ngoNote}
        </p>
      )}

      {/* Actions slot */}
      {actions && (
        <div className="pt-2 border-t border-[#E8E2D8] dark:border-dark-border flex gap-2 flex-wrap">
          {actions}
        </div>
      )}
    </div>
  );
};
