import { useState } from "react";
import clsx from "clsx";

export const ListingFilters = ({ onFilter }) => {
  const [dietary, setDietary] = useState("");

  const handleDietaryChange = (val) => {
    setDietary(val);
    onFilter({ dietary: val });
  };

  const dietaryTabs = [
    { id: "", label: "All Food" },
    { id: "vegetarian", label: "Vegetarian" },
    { id: "non_vegetarian", label: "Non-Vegetarian" },
    { id: "vegan", label: "Vegan" },
    { id: "halal", label: "Halal" },
  ];

  return (
    <div className="flex items-center gap-2 overflow-x-auto flex-nowrap max-w-full pb-3 border-b border-[#E8E2D8] dark:border-dark-border [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
      {dietaryTabs.map((tab) => {
        const isActive = dietary === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleDietaryChange(tab.id)}
            className={clsx(
              "px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap transition-all cursor-pointer border",
              isActive
                ? "bg-[#E5ECE7] text-[#173D29] border-[#C2D4C8] shadow-xs"
                : "bg-transparent text-[#756F67] border-transparent hover:bg-[#EFEAE2] hover:text-[#1F2420]"
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
};
