import { cloudinary } from "../config/cloudinary.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";
import fs from "fs";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE_MB = 5;

/**
 * Upload a single file buffer/path to Cloudinary.
 * @param {string} filePath - Local path of the multer temp file
 * @param {string} folder   - Cloudinary folder name (e.g. "listings", "avatars")
 * @returns {{ url: string, publicId: string }}
 */
const uploadToCloudinary = async (filePath, folder = "general") => {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder: `rescuebite/${folder}`,
      use_filename: false,
      unique_filename: true,
      overwrite: false,
      resource_type: "image",
      transformation: [
        { quality: "auto:good" },
        { fetch_format: "auto" },
      ],
    });
    return { url: result.secure_url, publicId: result.public_id };
  } catch (error) {
    logger.error("Cloudinary upload error:", error);
    throw AppError.internal("Image upload failed. Please try again.");
  } finally {
    // Always clean up the local temp file
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (_) {
      // Ignore cleanup errors
    }
  }
};

/**
 * Delete an image from Cloudinary by its public_id.
 */
const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
    logger.info(`Cloudinary image deleted: ${publicId}`);
  } catch (error) {
    logger.warn(`Failed to delete Cloudinary image ${publicId}: ${error.message}`);
    // Non-critical — don't throw
  }
};

/**
 * Validate an uploaded multer file before processing.
 */
const validateFile = (file) => {
  if (!file) throw AppError.badRequest("No file provided.");

  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    throw AppError.badRequest(
      `Invalid file type. Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}`
    );
  }

  const sizeMB = file.size / (1024 * 1024);
  if (sizeMB > MAX_FILE_SIZE_MB) {
    throw AppError.badRequest(`File too large. Maximum size is ${MAX_FILE_SIZE_MB}MB.`);
  }
};

export const uploadService = {
  uploadListingImage: async (file) => {
    validateFile(file);
    return uploadToCloudinary(file.path, "listings");
  },

  uploadAvatar: async (file) => {
    validateFile(file);
    return uploadToCloudinary(file.path, "avatars");
  },

  uploadDeliveryProof: async (file) => {
    validateFile(file);
    return uploadToCloudinary(file.path, "delivery_proofs");
  },

  deleteImage: deleteFromCloudinary,
};
