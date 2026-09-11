import Joi from "joi";

const pickupAddress = Joi.object({
  street: Joi.string().max(200).required(),
  landmark: Joi.string().max(200).allow("", null).optional(),
  city: Joi.string().max(100).required(),
  state: Joi.string().max(100).required(),
  pincode: Joi.string().max(20).required(),
  country: Joi.string().max(100).default("India"),
});

const location = Joi.object({
  type: Joi.string().valid("Point").default("Point"),
  coordinates: Joi.array().items(Joi.number()).length(2).required(),
});

export const createListingSchema = Joi.object({
  title: Joi.string().min(3).max(150).required(),
  description: Joi.string().max(1000).allow("", null).optional(),
  category: Joi.string()
    .valid("cooked_meal", "raw_ingredients", "bakery", "dairy", "packaged", "beverages", "other")
    .required(),
  quantity: Joi.number().integer().min(1).max(50).required(),
  quantityUnit: Joi.string()
    .valid("kg", "litres", "portions", "pieces", "boxes", "bags", "other")
    .required(),
  isVegetarian: Joi.boolean().default(false),
  isVegan: Joi.boolean().default(false),
  isHalal: Joi.boolean().default(false),
  isGlutenFree: Joi.boolean().default(false),
  allergens: Joi.array()
    .items(Joi.string().valid("gluten", "dairy", "eggs", "nuts", "soy", "shellfish", "fish", "none"))
    .default([]),
  servingTemperature: Joi.string()
    .valid("hot", "cold", "frozen", "room_temperature")
    .default("room_temperature"),
  pickupAddress: pickupAddress.required(),
  location: location.required(),
  pickupInstructions: Joi.string().max(500).allow("", null).optional(),
  pickupWindowStart: Joi.date().iso().optional(),
  pickupWindowEnd: Joi.date().iso().greater(Joi.ref("pickupWindowStart")).optional(),
  expiresAt: Joi.date()
    .iso()
    .min(new Date(Date.now() + 3 * 60 * 60 * 1000 - 5 * 60 * 1000))
    .required()
    .messages({
      "date.min": "Expiry time must be at least 3 hours from now.",
      "date.greater": "Expiry time must be in the future.",
    }),
  tags: Joi.array().items(Joi.string().max(50)).max(10).default([]),
  price: Joi.number().min(0).default(0).optional(),
});


export const updateListingSchema = Joi.object({
  title: Joi.string().min(3).max(150).optional(),
  description: Joi.string().max(1000).allow("", null).optional(),
  category: Joi.string()
    .valid("cooked_meal", "raw_ingredients", "bakery", "dairy", "packaged", "beverages", "other")
    .optional(),
  quantity: Joi.number().integer().min(1).max(50).optional(),
  quantityUnit: Joi.string()
    .valid("kg", "litres", "portions", "pieces", "boxes", "bags", "other")
    .optional(),
  isVegetarian: Joi.boolean().optional(),
  isVegan: Joi.boolean().optional(),
  isHalal: Joi.boolean().optional(),
  isGlutenFree: Joi.boolean().optional(),
  allergens: Joi.array()
    .items(Joi.string().valid("gluten", "dairy", "eggs", "nuts", "soy", "shellfish", "fish", "none"))
    .optional(),
  servingTemperature: Joi.string()
    .valid("hot", "cold", "frozen", "room_temperature")
    .optional(),
  pickupAddress: pickupAddress.optional(),
  location: location.optional(),
  pickupInstructions: Joi.string().max(500).allow("", null).optional(),
  pickupWindowStart: Joi.date().iso().optional(),
  pickupWindowEnd: Joi.date().iso().optional(),
  expiresAt: Joi.date().iso().greater("now").optional(),
  tags: Joi.array().items(Joi.string().max(50)).max(10).optional(),
  price: Joi.number().min(0).optional(),
  // keepImages: JSON string array of publicIds to retain — used by edit form
  keepImages: Joi.string().optional(),
});

export const updateListingStatusSchema = Joi.object({
  status: Joi.string().valid("available", "cancelled").required(),
});
