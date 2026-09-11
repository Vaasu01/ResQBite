import { Link } from "react-router-dom";
import { ClockIcon, MapPinIcon, BuildingOffice2Icon, EyeIcon } from "@heroicons/react/24/outline";
import { formatDistanceToNow, format } from "date-fns";
import { StatusBadge } from "@components/ui/Badge.jsx";
import { Button } from "@components/ui/Button.jsx";
import { calculateNgoMatchScore } from "@utils/aiMatcher.js";
import clsx from "clsx";

import { useAuth } from "@contexts/AuthContext.jsx";

export const ListingCard = ({ listing, linkBase = "/ngo/listings", actions, onCancel }) => {
  const { user } = useAuth();
  const isValidDate = listing.expiresAt && !isNaN(new Date(listing.expiresAt).getTime());
  const hoursLeft = isValidDate ? (new Date(listing.expiresAt) - Date.now()) / 3600000 : null;

  // Build real NGO coordinates from the registered user location
  const ngoRawCoords = user?.location?.coordinates;
  const ngoCoords = (Array.isArray(ngoRawCoords) && ngoRawCoords.length === 2 && (ngoRawCoords[0] !== 0 || ngoRawCoords[1] !== 0))
    ? { lat: ngoRawCoords[1], lng: ngoRawCoords[0] }
    : null;

  // Only show the match badge for NGO/recipient role — irrelevant for donors, admins etc.
  const showMatch = user?.role === "ngo" && listing.status === "available";
  const matchInfo = showMatch
    ? calculateNgoMatchScore(listing, ngoCoords, user?.beneficiaryCapacity || 0)
    : null;

  const donorName = listing.donorId?.organizationName || listing.donorId?.name;
  const addressText = listing.pickupAddress
    ? [listing.pickupAddress.street || listing.pickupAddress.city, listing.pickupAddress.state].filter(Boolean).join(", ")
    : null;

  return (
    <div
      className={clsx(
        "bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl",
        "shadow-[0_4px_16px_rgba(31,36,32,0.05)] hover:border-[#173D29]/40 hover:-translate-y-1 hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden group cursor-pointer"
      )}
    >
      {/* Card Header & Content */}
      <div className="p-4 sm:p-4.5 space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          {/* Top Row: Thumbnail + Title (left) & Status (right) */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 flex-1 min-w-0">
              {/* Food Thumbnail Box */}
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#E5ECE7] dark:bg-dark-surface flex-shrink-0 flex items-center justify-center border border-[#C2D4C8] dark:border-dark-border">
                <img
                  src={listing.images?.[0]?.url || "/food-placeholder.png"}
                  alt={listing.title || "Food Listing"}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = "/food-placeholder.png";
                  }}
                />
              </div>

              <div className="flex-1 min-w-0">
                <Link
                  to={`${linkBase}/${listing._id}`}
                  className="text-base font-semibold text-[#1F2420] dark:text-dark-text leading-snug line-clamp-1 block hover:text-[#173D29] transition-colors"
                >
                  {listing.title}
                </Link>
                {donorName && (
                  <div className="flex items-center gap-1 text-xs text-[#756F67] dark:text-dark-muted mt-0.5 truncate font-medium">
                    <BuildingOffice2Icon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
                    <span className="truncate">{donorName}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-shrink-0 pt-0.5 flex flex-col items-end gap-1.5">
              <StatusBadge status={listing.status || "available"} />
            </div>

          </div>

          {/* Location */}
          {addressText && (
            <div className="text-xs text-[#756F67] dark:text-dark-muted flex items-center gap-1 truncate font-medium">
              <MapPinIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
              <span className="truncate">{addressText}</span>
            </div>
          )}
        </div>

        {/* Expiry / Delivered Date */}
        <div className="pt-2.5 border-t border-[#E8E2D8] dark:border-dark-border flex items-center justify-between text-xs text-[#756F67] dark:text-dark-muted">
          {listing.status === "delivered" ? (
            <span className="flex items-center gap-1.5 font-semibold text-[#173D29]">
              <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
              Delivered: {format(new Date(listing.deliveredAt || listing.updatedAt || Date.now()), "dd MMM yyyy")}
            </span>
          ) : isValidDate ? (
            <span className="flex items-center gap-1.5 font-medium text-[#756F67]">
              <ClockIcon className="w-3.5 h-3.5 text-[#756F67] flex-shrink-0" />
              <span>
                {hoursLeft !== null && hoursLeft <= 0 || listing.status === "expired" ? (
                  `Expired: ${format(new Date(listing.expiresAt), "dd MMM yyyy")}`
                ) : (
                  `Expires ${formatDistanceToNow(new Date(listing.expiresAt), { addSuffix: true })}`
                )}
              </span>
            </span>
          ) : <span />}
          {listing.createdAt && (
            <span className="text-[#756F67] dark:text-dark-muted font-normal">{format(new Date(listing.createdAt), "dd MMM")}</span>
          )}
        </div>
      </div>

      {/* Card Actions Footer */}
      <div className="p-3 bg-[#FAF7F2] dark:bg-dark-surface border-t border-[#E8E2D8] dark:border-dark-border flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {actions ? actions : (
            <Link to={`${linkBase}/${listing._id}`}>
              <button
                type="button"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#E8E2D8] text-[#1F2420] text-xs font-semibold hover:bg-[#E5ECE7] hover:border-[#C2D4C8] hover:text-[#173D29] transition-all cursor-pointer shadow-xs"
              >
                <EyeIcon className="w-3.5 h-3.5 text-[#756F67]" />
                View
              </button>
            </Link>
          )}
          {listing.status === "available" && onCancel && (
            <button
              type="button"
              onClick={() => onCancel(listing._id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#A64D45]/40 text-[#A64D45] text-xs font-semibold hover:bg-[#A64D45] hover:text-white transition-all cursor-pointer shadow-xs"
            >
              Cancel
            </button>
          )}
        </div>

        {/* AI Match Score — bottom-right, only for NGO role on available listings */}
        {matchInfo && (
          <div
            className={clsx(
              "inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border shadow-xs",
              matchInfo.isUrgent
                ? "bg-[#FFF3F0] text-[#173D29] border-[#F5C5B0]"
                : matchInfo.matchPercentage >= 85
                ? "bg-[#E5ECE7] text-[#173D29] border-[#C2D4C8]"
                : "bg-[#EFEAE2] text-[#756F67] border-[#E8E2D8]"
            )}
          >
            <span>{matchInfo.matchPercentage}% Match</span>
            {matchInfo.isUrgent && <span className="text-[9px] font-semibold opacity-80">· Urgent</span>}
          </div>
        )}
      </div>
    </div>
  );
};
