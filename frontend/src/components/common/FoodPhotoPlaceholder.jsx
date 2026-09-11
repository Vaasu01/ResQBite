import React from "react";

export function FoodPhotoPlaceholder({ className = "w-full h-full object-cover", alt = "Food Listing" }) {
  return (
    <img
      src="/food-placeholder.png"
      alt={alt}
      className={className}
      onError={(e) => {
        e.target.onerror = null;
        e.target.src = "/food-placeholder.png";
      }}
    />
  );
}

export const DEFAULT_FOOD_PLACEHOLDER = "/food-placeholder.png";
