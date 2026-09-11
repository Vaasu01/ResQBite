import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
import { PageLoader } from "@components/ui/Spinner.jsx";
import { PhotoUploadInput } from "@components/ui/PhotoUploadInput.jsx";
import { TrashIcon } from "@heroicons/react/24/outline";
import { format } from "date-fns";
import clsx from "clsx";

const schema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().max(1000).optional(),
  category: z.string().min(1, "Select a category"),
  quantity: z.coerce.number().int().min(1, "Minimum quantity is 1").max(50, "Maximum food quantity allowed is 50"),
  quantityUnit: z.string().min(1, "Select a unit"),
  expiresAt: z.string().min(1, "Expiry time is required").refine((val) => {
    const selected = new Date(val).getTime();
    const minAllowed = Date.now() + (3 * 60 * 60 * 1000) - (2 * 60 * 1000);
    return selected >= minAllowed;
  }, "Expiry time must be at least 3 hours from now"),
  street: z.string().min(1, "Street is required"),
  landmark: z.string().max(200).optional(),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  pincode: z.string().min(1, "Pincode is required"),
  pickupInstructions: z.string().max(500).optional(),
  servingTemperature: z.string().optional(),
  price: z.coerce.number().min(0, "Price cannot be negative").default(0),
});

export default function EditListingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [newFiles, setNewFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [coords, setCoords] = useState(null);
  const [dietaryType, setDietaryType] = useState("vegetarian");
  const [serverError, setServerError] = useState("");

  const donorName = user?.organizationName || user?.name || "Your Restaurant / Hotel";

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  // Load existing listing
  useEffect(() => {
    listingService
      .getById(id)
      .then((res) => {
        const l = res.data.data;
        setListing(l);
        setExistingImages(l.images || []);

        if (l.location?.coordinates && l.location.coordinates.length === 2) {
          const [lng, lat] = l.location.coordinates;
          setCoords({ lat, lng });
        }

        let defaultDietary = "non_vegetarian";
        if (l.isVegan) defaultDietary = "vegan";
        else if (l.isHalal) defaultDietary = "halal";
        else if (l.isVegetarian) defaultDietary = "vegetarian";
        setDietaryType(defaultDietary);

        const expiryFormatted = l.expiresAt
          ? format(new Date(l.expiresAt), "yyyy-MM-dd'T'HH:mm")
          : "";

        const existingUnitPrice = (l.price && l.quantity) ? Math.round(l.price / l.quantity) : (l.price || 0);

        reset({
          title: l.title || "",
          description: l.description || "",
          category: l.category || "",
          quantity: l.quantity || 1,
          quantityUnit: l.quantityUnit || "portions",
          price: existingUnitPrice,
          expiresAt: expiryFormatted,
          street: l.pickupAddress?.street || "",
          landmark: l.pickupAddress?.landmark || "",
          city: l.pickupAddress?.city || "",
          state: l.pickupAddress?.state || "",
          pincode: l.pickupAddress?.pincode || "",
          pickupInstructions: l.pickupInstructions || "",
          servingTemperature: l.servingTemperature || "room_temperature",
        });
      })
      .catch(() => {
        navigate("/donor/listings");
      })
      .finally(() => setPageLoading(false));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMapLocationChange = ({ lat, lng }) => {
    setCoords({ lat, lng });
  };

  const removeExistingImage = (publicId) => {
    setExistingImages((prev) => prev.filter((img) => img.publicId !== publicId));
  };

  const onSubmit = async (data) => {
    setServerError("");
    const finalCoords = coords || { lat: 20.5937, lng: 78.9629 };

    const formData = new FormData();

    const unitPrice = data.price !== undefined && data.price !== "" ? Number(data.price) : 0;
    const totalPrice = Math.max(0, Math.round(unitPrice * (Number(data.quantity) || 1)));

    const payload = {
      title: data.title,
      description: data.description || "",
      category: data.category,
      quantity: data.quantity,
      quantityUnit: data.quantityUnit,
      price: totalPrice,
      expiresAt: new Date(data.expiresAt).toISOString(),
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
      keepImages: JSON.stringify(existingImages.map((i) => i.publicId)),
    };

    Object.entries(payload).forEach(([k, v]) => formData.append(k, v));
    newFiles.forEach((f) => formData.append("images", f));

    try {
      await listingService.update(id, formData);
      navigate(`/donor/listings/${id}`);
    } catch (err) {
      const msg = err.response?.data?.message;
      const errs = err.response?.data?.errors;
      if (Array.isArray(errs) && errs.length > 0) {
        setServerError(errs.join(" • "));
      } else {
        setServerError(msg || "Update failed.");
      }
    }
  };

  const getMinExpiryDatetime = () => {
    const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
  };
  const minDatetime = getMinExpiryDatetime();

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Edit Listing</h1>
        <Button variant="secondary" size="sm" onClick={() => navigate(-1)}>
          ← Back
        </Button>
      </div>

      {serverError && (
        <Alert type="error" message={serverError} onDismiss={() => setServerError("")} />
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        {/* Food details */}
        <Card>
          <CardHeader title="Food Details" />
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Title"
                required
                error={errors.title?.message}
                {...register("title")}
              />
              <Input
                label="Expires At"
                type="datetime-local"
                required
                min={minDatetime}
                error={errors.expiresAt?.message}
                {...register("expiresAt")}
              />
            </div>
            <Textarea
              label="Description"
              rows={3}
              error={errors.description?.message}
              {...register("description")}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Category"
                required
                error={errors.category?.message}
                {...register("category")}
                placeholder="Select category..."
              >
                <option value="cooked_meal">Cooked Meal</option>
                <option value="bakery">Bakery</option>
                <option value="dairy">Dairy</option>
                <option value="raw_ingredients">Raw Ingredients</option>
                <option value="packaged">Packaged</option>
                <option value="beverages">Beverages</option>
                <option value="other">Other</option>
              </Select>
              <Select
                label="Serving Temperature"
                error={errors.servingTemperature?.message}
                {...register("servingTemperature")}
              >
                <option value="hot">Hot</option>
                <option value="cold">Cold</option>
                <option value="frozen">Frozen</option>
                <option value="room_temperature">Room Temperature</option>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Quantity (Max 50) *"
                type="number"
                required
                min={1}
                max={50}
                placeholder="e.g. 25 (max 50)"
                error={errors.quantity?.message}
                {...register("quantity")}
              />
              <Select
                label="Unit"
                required
                error={errors.quantityUnit?.message}
                {...register("quantityUnit")}
                placeholder="Select unit..."
              >
                <option value="portions">Portions</option>
                <option value="kg">Kilograms</option>
                <option value="litres">Litres</option>
                <option value="pieces">Pieces</option>
                <option value="boxes">Boxes</option>
                <option value="bags">Bags</option>
                <option value="other">Other</option>
              </Select>
            </div>

            <div>
              <Input
                label="Price (₹) / unit of food"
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
        </Card>

        {/* Dietary */}
        <Card>
          <CardHeader title="Dietary Information" subtitle="Select food category type" />
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
            {[
              { id: "vegetarian", label: "Vegetarian" },
              { id: "non_vegetarian", label: "Non-Vegetarian" },
              { id: "vegan", label: "Vegan" },
              { id: "halal", label: "Halal" },
            ].map((option) => (
              <label
                key={option.id}
                className={clsx(
                  "flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all",
                  dietaryType === option.id
                    ? "border-primary-500 bg-primary-50/50 dark:bg-primary-950/20 text-primary-900 dark:text-primary-300 font-semibold ring-1 ring-primary-500"
                    : "border-gray-200 dark:border-dark-border bg-gray-50/50 dark:bg-dark-surface text-gray-700 dark:text-dark-text hover:bg-gray-100 dark:hover:bg-dark-elevated"
                )}
              >
                <input
                  type="radio"
                  name="dietaryType"
                  value={option.id}
                  checked={dietaryType === option.id}
                  onChange={() => setDietaryType(option.id)}
                  className="w-4 h-4 text-primary-600 border-gray-300 focus:ring-primary-500"
                />
                <span className="text-sm">{option.label}</span>
              </label>
            ))}
          </div>
        </Card>

        {/* Pickup address */}
        <Card>
          <CardHeader
            title="Pickup Location"
            subtitle={`Update pickup spot on the map for ${donorName}`}
          />
          <div className="space-y-5">
            <LocationPickerMap
              value={coords}
              onChange={handleMapLocationChange}
              donorName={donorName}
              height="380px"
            />
            <div className="pt-2 space-y-4">
              <Input
                label="Street Address"
                required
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
                <Input label="City" required error={errors.city?.message} {...register("city")} />
                <Input label="State" required error={errors.state?.message} {...register("state")} />
              </div>
              <Input
                label="Pincode"
                required
                error={errors.pincode?.message}
                {...register("pincode")}
              />
              <Textarea
                label="Pickup Instructions (Optional)"
                rows={2}
                error={errors.pickupInstructions?.message}
                {...register("pickupInstructions")}
              />
            </div>
          </div>
        </Card>

        {/* Existing images */}
        {existingImages.length > 0 && (
          <Card>
            <CardHeader
              title="Current Photos"
              subtitle="Click the × to remove an image"
            />
            <div className="flex flex-wrap gap-3">
              {existingImages.map((img) => (
                <div key={img.publicId} className="relative group">
                  <img
                    src={img.url}
                    alt="listing"
                    className="w-24 h-24 object-cover rounded-lg border border-gray-200"
                  />
                  <button
                    type="button"
                    onClick={() => removeExistingImage(img.publicId)}
                    className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-700"
                    aria-label="Remove image"
                  >
                    <TrashIcon className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Add new images */}
        <Card>
          <CardHeader
            title="Add More Photos"
            subtitle="Up to 3 new images, max 2 MB each"
          />
          <PhotoUploadInput
            multiple
            onFileSelect={(files) => {
              const fileList = Array.isArray(files) ? files : Array.from(files);
              setNewFiles(fileList.slice(0, 3));
            }}
            hint="PNG, JPG or WEBP up to 2MB (Up to 3 new images)"
          />
          {newFiles.length > 0 && (
            <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
              ✓ {newFiles.length} new file(s) selected
            </p>
          )}
        </Card>

        <div className="flex gap-3">
          <Button type="submit" size="lg" loading={isSubmitting}>
            Save Changes
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => navigate(-1)}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
