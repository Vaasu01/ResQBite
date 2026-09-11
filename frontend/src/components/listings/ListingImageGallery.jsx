import { useState } from "react";
import { PhotoIcon, ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

export function ListingImageGallery({ images = [], title = "Food Listing", className = "", onClose }) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const imageList = (images && images.length > 0) ? images : [{ url: "/food-placeholder.png" }];
  const currentImage = imageList[selectedIndex] || imageList[0];

  const handlePrev = (e) => {
    e?.stopPropagation();
    setSelectedIndex((prev) => (prev === 0 ? imageList.length - 1 : prev - 1));
  };

  const handleNext = (e) => {
    e?.stopPropagation();
    setSelectedIndex((prev) => (prev === imageList.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className={clsx("bg-gray-950 p-3 space-y-2.5 relative", className)}>
      {/* Main Image Container */}
      <div className="relative h-56 sm:h-64 lg:h-72 rounded-lg overflow-hidden bg-gray-950 flex items-center justify-center group">
        {/* Background Blurred Ambient Fill */}
        <img
          src={currentImage.url}
          alt=""
          className="absolute inset-0 w-full h-full object-cover blur-xl opacity-40 scale-110 pointer-events-none select-none"
        />

        {/* Foreground Sharp Image (Fitted Perfectly without Cropping) */}
        <img
          src={currentImage.url}
          alt={title}
          className="relative z-10 max-h-full max-w-full object-contain p-1.5 transition-transform duration-300"
        />

        {/* Photo Counter Badge */}
        <div className="absolute top-2.5 left-2.5 z-20 bg-black/60 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/20 shadow-sm flex items-center gap-1 pointer-events-none">
          <PhotoIcon className="w-3 h-3 text-emerald-400" />
          <span>{selectedIndex + 1} of {imageList.length} {imageList.length === 1 ? "Photo" : "Photos"}</span>
        </div>

        {/* Overlay Close Button (if onClose provided) */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2.5 right-2.5 z-30 bg-black/60 hover:bg-black/90 backdrop-blur-md text-white p-1.5 rounded-full border border-white/20 shadow-md transition-all cursor-pointer hover:scale-110 active:scale-95"
            title="Close Gallery"
          >
            <XMarkIcon className="w-4 h-4 text-white" />
          </button>
        )}

        {/* Left "<" and Right ">" Arrow Navigation Buttons (Over Picture) */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-20 bg-black/60 hover:bg-black/85 backdrop-blur-md text-white p-1.5 rounded-full border border-white/20 shadow-md transition-all cursor-pointer hover:scale-110 active:scale-95"
              title="Previous Photo (<)"
            >
              <ChevronLeftIcon className="w-4 h-4 text-white" />
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-20 bg-black/60 hover:bg-black/85 backdrop-blur-md text-white p-1.5 rounded-full border border-white/20 shadow-md transition-all cursor-pointer hover:scale-110 active:scale-95"
              title="Next Photo (>)"
            >
              <ChevronRightIcon className="w-4 h-4 text-white" />
            </button>
          </>
        )}
      </div>

      {/* Dots (.) Carousel Indicator below image */}
      {images.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 py-0.5">
          {images.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={clsx(
                "transition-all duration-300 rounded-full cursor-pointer focus:outline-none",
                idx === selectedIndex
                  ? "w-4 h-1.5 bg-emerald-500 shadow-sm"
                  : "w-1.5 h-1.5 bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 dark:hover:bg-gray-500"
              )}
              title={`Go to photo ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
