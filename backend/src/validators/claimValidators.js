import Joi from "joi";

export const submitClaimSchema = Joi.object({
  listingId: Joi.string()
    .pattern(/^[a-f\d]{24}$/i)
    .required()
    .messages({ "string.pattern.base": "Invalid listing ID." }),
  ngoNote: Joi.string().max(500).allow("").optional(),
  estimatedBeneficiaries: Joi.number().integer().min(1).required().messages({
    "number.base": "Estimated beneficiaries must be a number.",
    "any.required": "Estimated beneficiaries is required.",
  }),
});

export const confirmClaimSchema = Joi.object({
  donorNote: Joi.string().max(500).allow("").optional(),
});

export const rejectClaimSchema = Joi.object({
  donorNote: Joi.string().max(500).allow("").optional(),
});

export const assignVolunteerSchema = Joi.object({
  volunteerId: Joi.string()
    .pattern(/^[a-f\d]{24}$/i)
    .required()
    .messages({ "string.pattern.base": "Invalid volunteer ID." }),
});

export const markDeliveredSchema = Joi.object({
  actualBeneficiaries: Joi.number().integer().min(0).optional(),
  volunteerNote: Joi.string().max(300).allow("").optional(),
});

export const cancelClaimSchema = Joi.object({
  note: Joi.string().max(500).allow("").optional(),
});
