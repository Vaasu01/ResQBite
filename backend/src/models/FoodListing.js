import mongoose from "mongoose";

const { Schema } = mongoose;

const pickupAddressSchema = new Schema(
  {
    street: { type: String, trim: true, required: true },
    landmark: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, required: true },
    state: { type: String, trim: true, required: true },
    pincode: { type: String, trim: true, required: true },
    country: { type: String, trim: true, default: "India" },
  },
  { _id: false }
);

const foodListingSchema = new Schema(
  {
    title: {
      type: String,
      required: [true, "Listing title is required"],
      trim: true,
      maxlength: [150, "Title must be at most 150 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description must be at most 1000 characters"],
    },
    donorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Donor is required"],
    },

    // Food categorization
    category: {
      type: String,
      enum: [
        "cooked_meal",
        "raw_ingredients",
        "bakery",
        "dairy",
        "packaged",
        "beverages",
        "other",
      ],
      required: [true, "Food category is required"],
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [1, "Quantity must be at least 1"],
      max: [50, "Quantity cannot exceed 50"],
    },
    quantityUnit: {
      type: String,
      enum: ["kg", "litres", "portions", "pieces", "boxes", "bags", "other"],
      required: [true, "Quantity unit is required"],
    },

    // Dietary flags
    isVegetarian: { type: Boolean, default: false },
    isVegan: { type: Boolean, default: false },
    isHalal: { type: Boolean, default: false },
    isGlutenFree: { type: Boolean, default: false },

    allergens: {
      type: [String],
      enum: ["gluten", "dairy", "eggs", "nuts", "soy", "shellfish", "fish", "none"],
      default: [],
    },

    servingTemperature: {
      type: String,
      enum: ["hot", "cold", "frozen", "room_temperature"],
      default: "room_temperature",
    },

    // Logistics
    pickupAddress: {
      type: pickupAddressSchema,
      required: true,
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
      },
    },
    pickupInstructions: {
      type: String,
      trim: true,
      maxlength: [500, "Pickup instructions must be at most 500 characters"],
    },
    pickupWindowStart: { type: Date },
    pickupWindowEnd: { type: Date },

    // Timing
    expiresAt: {
      type: Date,
      required: [true, "Expiry time is required"],
    },

    // Pricing & Monetization
    price: {
      type: Number,
      default: 0,
      min: [0, "Price cannot be negative"],
    },
    currency: { type: String, default: "INR" },
    isPaid: { type: Boolean, default: false },

    // Status lifecycle: available → reserved_for_payment → claimed → assigned → picked_up → delivered | expired | cancelled | rejected_at_pickup | ngo_rejected
    status: {
      type: String,
      enum: ["available", "reserved_for_payment", "claimed", "assigned", "picked_up", "delivered", "expired", "cancelled", "rejected_at_pickup", "ngo_rejected"],
      default: "available",
    },
    reservedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reservedUntil: { type: Date, default: null },
    reservedOrderId: { type: String, default: null },


    // Images
    images: [
      {
        url: { type: String },
        publicId: { type: String },
        _id: false,
      },
    ],

    // Computed yiority score (refreshed by job or on listing creation)
    priorityScore: { type: Number, default: 0 },

    // Tags for filtering
    tags: { type: [String], default: [] },

    // View count (informational)
    viewCount: { type: Number, default: 0 },

    // Soft delete
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
foodListingSchema.index({ location: "2dsphere" });
foodListingSchema.index({ donorId: 1, status: 1 });
foodListingSchema.index({ status: 1, expiresAt: 1 });
foodListingSchema.index({ expiresAt: 1 });
foodListingSchema.index({ priorityScore: -1 });
foodListingSchema.index({ category: 1, status: 1 });
foodListingSchema.index({ createdAt: -1 });

// Virtual: is expired
foodListingSchema.virtual("isExpired").get(function () {
  return this.expiresAt && this.expiresAt < new Date();
});

// Virtual: hours until expiry
foodListingSchema.virtual("hoursUntilExpiry").get(function () {
  if (!this.expiresAt) return null;
  return Math.max(0, (new Date(this.expiresAt) - Date.now()) / (1000 * 60 * 60));
});

// Exclude deleted listings from regular queries
foodListingSchema.pre(/^find/, function (next) {
  if (this.getOptions().includeDeleted) return next();
  this.where({ deletedAt: null });
  next();
});

export const FoodListing = mongoose.model("FoodListing", foodListingSchema);
