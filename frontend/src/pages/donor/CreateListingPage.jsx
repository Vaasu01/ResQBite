import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { listingService } from "@services/listingService.js";
import { useAuth } from "@contexts/AuthContext.jsx";
import { LocationPickerMap } from "@components/map/LocationPickerMap.jsx";
import { Input } from "@components/ui/Input.jsx";
import { Select } from "@components/ui/Select.jsx";
import { Textarea } from "@components/ui/Textarea.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Card, CardHeader } from "@components/ui/Card.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { Modal } from "@components/ui/Modal.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { PhotoIcon, XMarkIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { PhotoUploadInput } from "@components/ui/PhotoUploadInput.jsx";
import clsx from "clsx";

const schema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().max(1000, "Description must be under 1000 characters").optional(),
  category: z.string().min(1, "Select a category"),
  quantity: z.coerce.number().int().min(1, "Minimum quantity is 1").max(50, "Maximum food quantity allowed is 50"),
  quantityUnit: z.string().min(1, "Select a unit"),
  expiresAt: z.string().min(1, "Expiry time is required").refine((val) => {
    const selected = new Date(val).getTime();
    const minAllowed = Date.now() + (3 * 60 * 60 * 1000) - (2 * 60 * 1000);
    return selected >= minAllowed;
  }, "Expiry time must be at least 3 hours from now"),
  street: z.string().min(1, "Street is required"),
  landmark: z.string().max(200, "Landmark must be under 200 characters").optional(),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  pincode: z.string().min(1, "Pincode is required"),
  pickupInstructions: z.string().max(500).optional(),
  servingTemperature: z.string().optional(),
  price: z.coerce.number().min(0, "Price cannot be negative").default(0),
});


function CreateListingContent() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [files, setFiles] = useState([]);
  const submittingRef = useRef(false); // hard lock — prevents any duplicate submission
  const [previews, setPreviews] = useState([]);
  const [coords, setCoords] = useState(null);
  const [dietaryType, setDietaryType] = useState("vegetarian");
  const [serverError, setServerError] = useState("");
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(true);
  const [agreedDisclaimer, setAgreedDisclaimer] = useState(false);

  const hasBankDetails = Boolean(
    user?.bankDetails?.verificationStatus === "SELF_DECLARED" ||
    user?.bankDetails?.isVerified ||
    user?.bankDetails?.accountNumberMasked ||
    user?.onboardingStep === "bank_provided" ||
    (user?.bankDetails?.accountHolderName && user?.bankDetails?.ifscCode)
  );

  useEffect(() => {
    if (refreshUser) refreshUser();
  }, [refreshUser]);

  const donorName = user?.organizationName || user?.name || "Your Restaurant / Hotel";

  const getMinExpiryDatetime = () => {
    const d = new Date(Date.now() + (3 * 60 + 5) * 60 * 1000);
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
  };
  const minDatetime = getMinExpiryDatetime();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      servingTemperature: "room_temperature",
      expiresAt: minDatetime,
      street: user?.address?.street || "",
      landmark: user?.address?.landmark || "",
      city: user?.address?.city || "",
      state: user?.address?.state || "",
      pincode: user?.address?.pincode || "",
    },
  });

  const descriptionValue = watch("description") || "";

  const handleMapLocationChange = ({ lat, lng }) => {
    setCoords({ lat, lng });
  };

  const handleFileSelect = (selectedFiles) => {
    const valid = Array.from(selectedFiles).slice(0, 3 - files.length);
    const newFiles = [...files, ...valid];
    setFiles(newFiles);
    const newPreviews = newFiles.map((f) => URL.createObjectURL(f));
    setPreviews(newPreviews);
  };

  const handleRemoveFile = (index) => {
    const updatedFiles = files.filter((_, i) => i !== index);
    setFiles(updatedFiles);
    setPreviews(updatedFiles.map((f) => URL.createObjectURL(f)));
  };

  const onSubmit = async (data) => {
    // Hard lock — prevent any duplicate submission regardless of how the handler is triggered
    if (submittingRef.current) return;
    submittingRef.current = true;
    setServerError("");

    if (!coords || typeof coords.lat !== "number" || typeof coords.lng !== "number") {
      submittingRef.current = false;
      setServerError("Please turn on your device location to select a pickup location on the map.");
      return;
    }
    const finalCoords = coords;

    const formData = new FormData();
    const minExpiry = new Date(data.expiresAt).toISOString();

    const unitPrice = data.price !== undefined && data.price !== "" ? Number(data.price) : 0;
    const totalPrice = Math.max(0, Math.round(unitPrice * (Number(data.quantity) || 1)));

    const payload = {
      title: data.title,
      description: data.description || "",
      category: data.category,
      quantity: data.quantity,
      quantityUnit: data.quantityUnit,
      price: totalPrice,
      expiresAt: minExpiry,
      isVegetarian: dietaryType === "vegetarian",
      isVegan: dietaryType === "vegan",
      isHalal: dietaryType === "halal",
      servingTemperature: data.servingTemperature || "room_temperature",
      pickupInstructions: data.pickupInstructions || "",
      pickupAddress: JSON.stringify({
        street: data.street,
        landmark: data.landmark || "",
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        country: "India",
      }),
      location: JSON.stringify({
        type: "Point",
        coordinates: [finalCoords.lng, finalCoords.lat],
      }),
    };

    Object.entries(payload).forEach(([k, v]) => formData.append(k, v));
    files.forEach((f) => formData.append("images", f));

    try {
      const res = await listingService.create(formData);
      navigate(`/donor/listings/${res.data.data._id}`);
    } catch (err) {
      submittingRef.current = false; // release lock so user can correct and retry
      const msg = err.response?.data?.message;
      const errs = err.response?.data?.errors;
      if (Array.isArray(errs) && errs.length > 0) {
        setServerError(errs.join(" • "));
      } else {
        setServerError(msg || "Failed to post listing.");
      }
    }
  };

  return (
    <div className="max-w-[800px] mx-auto space-y-6 pb-12 animate-fade-up">
      {/* Page Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex-1 min-w-0">
          <h1 className="font-serif text-xl sm:text-2xl md:text-[32px] font-semibold text-[#1F2420] dark:text-dark-text tracking-tight">
            Post Surplus Food
          </h1>
          <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted mt-1">
            Posting as: <strong className="font-semibold text-[#1F2420] dark:text-dark-text">{donorName}</strong>
          </p>
        </div>
      </div>

      {serverError && <Alert type="error" message={serverError} onDismiss={() => setServerError("")} />}

      {!hasBankDetails && (
        <div className="bg-[#E5ECE7] dark:bg-dark-card border border-[#C2D4C8] dark:border-dark-border rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-dark-surface text-[#1E4631] flex items-center justify-center flex-shrink-0 border border-[#C2D4C8]">
              <ExclamationTriangleIcon className="w-5 h-5 text-[#173D29]" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[#1F2420] dark:text-dark-text">Complete your bank details before listing food.</h3>
              <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">
                Bank payout details are required before posting any surplus food (paid or free).
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigate("/profile")}>
            Go to Profile
          </Button>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        {/* SECTION 1: Food Details */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="border-b border-[#EEEAE3] dark:border-dark-border pb-3">
            <h2 className="font-serif text-base sm:text-lg font-semibold text-[#1F2420] dark:text-dark-text">
              Food Details
            </h2>
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">
              Specify food title, portion count, category, and expiry details.
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Title *" required placeholder="e.g. Fresh Dinner Meals — 25 portions" error={errors.title?.message} {...register("title")} />
              <Input label="Expires At *" type="datetime-local" required min={minDatetime} error={errors.expiresAt?.message} {...register("expiresAt")} />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-semibold text-[#1F2420] dark:text-dark-text">Description</label>
                <span className="text-[11px] text-[#756F67] dark:text-dark-muted font-mono">{descriptionValue.length} / 1000</span>
              </div>
              <Textarea placeholder="Condition, packing details, allergen info..." error={errors.description?.message} {...register("description")} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select label="Category *" required error={errors.category?.message} {...register("category")} placeholder="Select category...">
                <option value="cooked_meal">Cooked Meal</option>
                <option value="bakery">Bakery</option>
                <option value="dairy">Dairy</option>
                <option value="raw_ingredients">Raw Ingredients</option>
                <option value="packaged">Packaged</option>
                <option value="beverages">Beverages</option>
                <option value="other">Other</option>
              </Select>
              <Select label="Serving Temperature" error={errors.servingTemperature?.message} {...register("servingTemperature")}>
                <option value="hot">Hot</option>
                <option value="cold">Cold</option>
                <option value="frozen">Frozen</option>
                <option value="room_temperature">Room Temperature</option>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Quantity (Max 50) *" type="number" required min={1} max={50} placeholder="e.g. 25 (max 50)" error={errors.quantity?.message} {...register("quantity")} />
              <Select label="Unit *" required error={errors.quantityUnit?.message} {...register("quantityUnit")} placeholder="Select unit...">
                <option value="portions">Portions</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="litres">Litres</option>
                <option value="pieces">Pieces</option>
                <option value="boxes">Boxes</option>
                <option value="bags">Bags</option>
                <option value="other">Other</option>
              </Select>
            </div>

            <div>
              <Input
                label="Price (₹) / Unit of food"
                type="number"
                min={0}
                step="1"
                placeholder="0 for free donation"
                error={errors.price?.message}
                {...register("price")}
              />
              <p className="text-[11px] text-[#756F67] dark:text-dark-muted font-medium mt-1">
                food cost must be 60% of the actual cost
              </p>
            </div>
          </div>
        </div>


        {/* SECTION 2: Dietary Information */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="border-b border-[#EEEAE3] dark:border-dark-border pb-3">
            <h2 className="font-serif text-base sm:text-lg font-semibold text-[#1F2420] dark:text-dark-text">
              Dietary Information
            </h2>
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">
              Select dietary classification for this food batch
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { id: "vegetarian", label: "Vegetarian" },
              { id: "non_vegetarian", label: "Non-Vegetarian" },
              { id: "vegan", label: "Vegan" },
              { id: "halal", label: "Halal" },
            ].map((option) => (
              <label
                key={option.id}
                className={clsx(
                  "flex items-center gap-2 sm:gap-3 h-[48px] sm:h-[52px] px-2.5 sm:px-3.5 rounded-xl border cursor-pointer transition-all",
                  dietaryType === option.id
                    ? "bg-[#E5ECE7] dark:bg-dark-surface border-2 border-[#173D29] text-[#1E4631] dark:text-dark-text font-semibold"
                    : "bg-[#FAF7F2] dark:bg-dark-surface border-[#E8E2D8] dark:border-dark-border text-[#1F2420] dark:text-dark-text hover:border-[#173D29]/40"
                )}
              >
                <input
                  type="radio"
                  name="dietaryType"
                  value={option.id}
                  checked={dietaryType === option.id}
                  onChange={() => setDietaryType(option.id)}
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 accent-[#173D29] text-[#173D29] focus:ring-[#173D29]/20 cursor-pointer"
                />
                <span className="text-[11px] sm:text-xs font-semibold">{option.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* SECTION 3: Pickup Location */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="border-b border-[#EEEAE3] dark:border-dark-border pb-3">
            <h2 className="font-serif text-base sm:text-lg font-semibold text-[#1F2420] dark:text-dark-text">
              Pickup Location
            </h2>
            <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">
              Choose the exact pickup spot on the map.
            </p>
          </div>
          <div className="space-y-5">
            <LocationPickerMap
              value={coords}
              onChange={handleMapLocationChange}
              donorName={donorName}
              height="280px"
            />

            <div className="pt-2 space-y-4">
              <Input
                label="Street Address *"
                required
                placeholder="12 MG Road / Premises"
                error={errors.street?.message}
                {...register("street")}
              />
              <Input
                label="Landmark (Optional)"
                placeholder="e.g. Near Metro Pillar 42 / Opposite City Mall"
                error={errors.landmark?.message}
                {...register("landmark")}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="City *" required placeholder="Bangalore" error={errors.city?.message} {...register("city")} />
                <Input label="State *" required placeholder="Karnataka" error={errors.state?.message} {...register("state")} />
              </div>
              <Input label="Pincode *" required placeholder="560001" error={errors.pincode?.message} {...register("pincode")} />
              <Textarea
                label="Pickup Instructions (Optional)"
                placeholder="Add useful pickup instructions, such as entrance details or who to contact."
                rows={2}
                error={errors.pickupInstructions?.message}
                {...register("pickupInstructions")}
              />
            </div>
          </div>
        </div>

        {/* SECTION 4: Food Photos */}
        <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl shadow-[0_4px_16px_rgba(28,28,27,0.05)] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="border-b border-[#EEEAE3] dark:border-dark-border pb-3 flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="font-serif text-base sm:text-lg font-semibold text-[#1F2420] dark:text-dark-text">
                Food Photos
              </h2>
              <p className="text-xs text-[#756F67] dark:text-dark-muted mt-0.5">
                Add up to 3 photos. JPG, PNG or WEBP, maximum 2MB each.
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#756F67] bg-[#FAF7F2] px-2.5 py-1 rounded-md border border-[#EEEAE3]">
              Optional
            </span>
          </div>
          <div className="space-y-4">
            <PhotoUploadInput
              multiple
              onFileSelect={(files) => handleFileSelect(files)}
              hint="PNG, JPG or WEBP up to 2MB (Up to 3 images)"
            />

            {previews.length > 0 && (
              <div className="grid grid-cols-3 gap-3 pt-2">
                {previews.map((src, idx) => (
                  <div key={idx} className="relative group rounded-xl overflow-hidden border border-[#E8E2D8] aspect-square shadow-xs">
                    <img src={src} alt={`preview-${idx}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleRemoveFile(idx); }}
                      className="absolute top-1.5 right-1.5 bg-[#A64D45] hover:bg-[#8F3F39] text-white rounded-full p-1 shadow-md transition-colors cursor-pointer"
                    >
                      <XMarkIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* SECTION 5: Final Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-6 py-2.5 rounded-[10px] bg-white border border-[#E8E2D8] text-[#1F2420] hover:bg-[#E5ECE7] hover:text-[#1E4631] hover:border-[#C2D4C8] text-sm font-semibold transition-all shadow-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-[10px] bg-[#173D29] hover:bg-[#1E4631] text-white text-sm font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-2"
          >
            {isSubmitting ? (
              <span>Publishing...</span>
            ) : (
              <span>Post</span>
            )}
          </button>
        </div>
      </form>

      {/* ── Before You List Food Disclaimer Modal ── */}
      <Modal
        isOpen={showDisclaimerModal}
        onClose={() => navigate("/donor/listings")}
        title="🍱 Before You List Food"
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 w-full">
            <button
              type="button"
              onClick={() => navigate("/donor/listings")}
              className="w-full sm:w-auto px-5 py-2 rounded-[10px] bg-white border border-[#E8E2D8] text-[#1F2420] hover:bg-[#E5ECE7] hover:text-[#1E4631] text-xs font-semibold transition-all shadow-xs cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!agreedDisclaimer}
              onClick={() => setShowDisclaimerModal(false)}
              className={clsx(
                "w-full sm:w-auto px-5 py-2 rounded-[10px] text-xs font-semibold transition-all shadow-xs cursor-pointer text-center",
                agreedDisclaimer
                  ? "bg-[#173D29] hover:bg-[#1E4631] text-white"
                  : "bg-[#E8E3DC] text-[#756F67] cursor-not-allowed"
              )}
            >
              Continue
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-xs sm:text-sm text-[#756F67] dark:text-dark-muted">
          {/* Responsibility box */}
          <div className="bg-[#FBF7EC] dark:bg-dark-surface border border-[#E4C979] dark:border-dark-border rounded-xl p-4.5 space-y-2 text-xs text-[#756F67]">
            <h4 className="font-serif text-sm font-semibold text-[#1E4631] flex items-center gap-1.5">
              <span>⚠️</span> Food Listing Responsibility
            </h4>
            <p className="font-semibold text-[#1F2420]">
              By continuing, you confirm that:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-1 leading-relaxed text-[#756F67]">
              <li>The food has been prepared and stored hygienically.</li>
              <li>The food is safe for human consumption at the time of listing.</li>
              <li>The expiry time entered is accurate.</li>
              <li>The quantity entered is correct.</li>
              <li>Uploaded photos accurately represent the donation.</li>
              <li>ResQBite connects donors, NGOs and volunteers; responsibility for food safety remains with the donor.</li>
            </ul>
          </div>

          {/* Required Checkbox */}
          <label className="flex items-center gap-3 pt-2 cursor-pointer group border-t border-[#EEEAE3] dark:border-dark-border select-none">
            <input
              type="checkbox"
              checked={agreedDisclaimer}
              onChange={(e) => setAgreedDisclaimer(e.target.checked)}
              className="w-4 h-4 rounded border-[#E8E2D8] accent-[#173D29] text-[#173D29] focus:ring-[#173D29]/20 cursor-pointer"
            />
            <span className="text-xs font-semibold text-[#1F2420] dark:text-dark-text group-hover:text-[#1E4631]">
              I have read and understood the above information.
            </span>
          </label>
        </div>
      </Modal>
    </div>
  );
}

export default function CreateListingPage() {
  return (
    <ErrorBoundary>
      <CreateListingContent />
    </ErrorBoundary>
  );
}
