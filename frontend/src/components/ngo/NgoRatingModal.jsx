import { useState } from "react";
import { StarIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { StarIcon as StarOutline } from "@heroicons/react/24/outline";
import { Button } from "@components/ui/Button.jsx";

export function NgoRatingModal({ isOpen, onClose, onSubmit, claim, loading = false, error = null }) {
  const [selectedRating, setSelectedRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);

  if (!isOpen || !claim) return null;

  const volunteerName = claim.volunteerId?.name || "Delivery Agent";
  const listingTitle = claim.listingId?.title || "Food Delivery";
  const activeRating = hoverRating || selectedRating;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (selectedRating < 1 || selectedRating > 5) return;
    onSubmit({ rating: selectedRating, feedback: "" });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative transition-all">
        {/* Top-right 'X' (into) close button to neglect the popup */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-dark-text hover:bg-gray-100 dark:hover:bg-dark-elevated transition-colors"
          aria-label="Close rating popup"
        >
          <XMarkIcon className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center mx-auto shadow-inner">
            <StarIcon className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-extrabold text-gray-900 dark:text-dark-text tracking-tight">
            Rate Your Delivery Experience
          </h3>
          <p className="text-xs text-gray-500 dark:text-dark-muted">
            Food delivery for <strong className="text-gray-700 dark:text-dark-text">{listingTitle}</strong> completed by <strong className="text-primary-600 dark:text-primary-400">{volunteerName}</strong>.
          </p>
        </div>

        {/* Interactive 5-Star Selection */}
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const isFilled = star <= activeRating;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setSelectedRating(star)}
                    className="p-1 focus:outline-none transform transition-transform hover:scale-125 duration-150"
                  >
                    {isFilled ? (
                      <StarIcon className="w-9 h-9 text-amber-400 drop-shadow-md transition-colors" />
                    ) : (
                      <StarOutline className="w-9 h-9 text-gray-300 dark:text-gray-600 hover:text-amber-300 transition-colors" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-xs font-bold text-amber-600 dark:text-amber-400 h-4">
              {activeRating === 5 && "⭐ Excellent! Flawless service"}
              {activeRating === 4 && "⭐ Good! Very satisfied"}
              {activeRating === 3 && "⭐ Average delivery"}
              {activeRating === 2 && "⭐ Below expectation"}
              {activeRating === 1 && "⭐ Poor service"}
              {activeRating === 0 && "Touch stars to rate (1 to 5 stars)"}
            </p>
          </div>

          {/* Submit Action */}
          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              fullWidth
              disabled={selectedRating === 0 || loading}
              loading={loading}
              className="py-3 font-bold text-sm bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white shadow-md"
            >
              Submit Rating
            </Button>
            {error && (
              <p className="text-xs text-red-500 text-center font-medium mt-2">
                {error}
              </p>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
