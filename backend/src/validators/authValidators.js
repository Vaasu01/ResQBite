import Joi from "joi";

const password = Joi.string()
  .min(8)
  .max(128)
  .messages({
    "string.min": "Password must be at least 8 characters.",
    "string.max": "Password must be at most 128 characters.",
  });

const address = Joi.object({
  street: Joi.string().max(200).optional().allow(""),
  landmark: Joi.string().max(200).optional().allow(""),
  city: Joi.string().max(100).optional().allow(""),
  state: Joi.string().max(100).optional().allow(""),
  pincode: Joi.string().max(20).optional().allow(""),
  country: Joi.string().max(100).default("India").optional().allow(""),
});

const location = Joi.object({
  type: Joi.string().valid("Point").default("Point"),
  coordinates: Joi.array().items(Joi.number()).length(2).optional(),
});

export const registerSchema = Joi.object({
  name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().lowercase().required(),
  password: password.required(),
  role: Joi.string().valid("donor", "ngo", "volunteer").required(),
  // Phone is required — used for SMS OTP verification before account creation
  phone: Joi.string()
    .pattern(/^\+?[\d\s\-().]{7,20}$/)
    .required()
    .messages({
      "string.empty": "Mobile number is required.",
      "any.required": "Mobile number is required.",
      "string.pattern.base": "Enter a valid 10-digit Indian mobile number.",
    }),
  organizationName: Joi.string().max(200).optional().allow(""),
  beneficiaryCapacity: Joi.number().min(1).when("role", {
    is: "ngo",
    then: Joi.number().min(1).required().messages({
      "any.required": "Daily beneficiary capacity is required for recipients.",
      "number.min":   "Beneficiary capacity must be at least 1.",
      "number.base":  "Daily beneficiary capacity is required for recipients.",
    }),
    otherwise: Joi.number().min(1).optional().allow(null, ""),
  }),
  donorType: Joi.string()
    .valid("restaurant", "hotel", "bakery", "event_organizer", "caterer", "household", "other")
    .optional()
    .allow(""),
  registrationNumber: Joi.string().optional().allow(""),
  address: address.optional(),
  location: location.optional(),
  // mobileVerified and emailVerified flags sent by frontend after OTP verification succeeds
  mobileVerified: Joi.boolean().optional(),
  emailVerified:  Joi.boolean().optional(),
});

export const loginSchema = Joi.object({
  email: Joi.string().email().lowercase().required(),
  password: Joi.string().required(),
});

export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().lowercase().required(),
});

export const resetPasswordSchema = Joi.object({
  password: password.required(),
  confirmPassword: Joi.string().valid(Joi.ref("password")).required().messages({
    "any.only": "Passwords do not match.",
  }),
});

export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().optional().allow(""),
  otp: Joi.string().optional().allow(""),
  newPassword: password.required(),
  confirmPassword: Joi.string().valid(Joi.ref("newPassword")).required().messages({
    "any.only": "Passwords do not match.",
  }),
});

export const updateProfileSchema = Joi.object({
  name: Joi.string().min(2).max(100).optional(),
  // phone and email are intentionally excluded — they cannot be changed after registration
  organizationName: Joi.string().max(200).optional().allow(""),
  beneficiaryCapacity: Joi.number().min(1).optional().allow(null, ""),
  bio: Joi.string().max(500).optional().allow(""),
  website: Joi.string().uri().optional().allow(""),
  address: address.optional(),
  location: location.optional(),
});

// Public resend — requires email; authenticated resend uses /me endpoint (no body needed)
export const resendVerificationSchema = Joi.object({
  email: Joi.string().email().lowercase().optional(),
});

export const saveBankDetailsSchema = Joi.object({
  accountHolderName: Joi.string().min(2).max(100).required().messages({
    "string.empty": "Account holder name is required.",
    "any.required": "Account holder name is required.",
  }),
  accountNumber: Joi.string().trim().min(8).max(25).pattern(/^[\d\s\-]+$/).required().messages({
    "string.empty": "Bank account number is required.",
    "string.pattern.base": "Bank account number must contain numbers only.",
    "string.min": "Bank account number must be at least 8 digits.",
    "string.max": "Bank account number must be at most 25 digits.",
  }),
  ifscCode: Joi.string().trim().uppercase().pattern(/^[A-Z]{4}0[A-Z0-9]{6}$/).required().messages({
    "string.empty": "IFSC code is required.",
    "string.pattern.base": "Invalid IFSC code format (e.g. SBIN0001234).",
  }),
  upiId: Joi.string().trim().optional().allow(""),
  otp: Joi.string().trim().optional().allow(""),
});
