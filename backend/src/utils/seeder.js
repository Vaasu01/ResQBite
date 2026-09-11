/**
 * RescueBite Database Reset & Admin Seeder
 *
 * 1. Clears ALL existing data across all MongoDB collections.
 * 2. Creates a single Admin account with hardcoded credentials.
 *
 * Run with: npm run seed OR node src/utils/seeder.js
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

if (!MONGO_URI) {
  console.error("❌ MONGO_URI not found in .env");
  process.exit(1);
}

// Hardcoded admin credentials
const ADMIN_EMAIL    = "resqbiteadmin@gmail.com";
const ADMIN_PASSWORD = "Rqbadmin@1092";
const ADMIN_NAME     = "Administrator";

const seedDatabase = async () => {
  console.log("🔌 Connecting to MongoDB...");
  await mongoose.connect(MONGO_URI);
  console.log("✅ Connected to database.");

  // 1. Clear ALL collections
  console.log("🧹 Clearing all existing database collections...");
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
    console.log(`   - Cleared collection: ${collection.collectionName}`);
  }
  console.log("✅ All collections cleared.");

  // 2. Hash admin password
  console.log(`🔐 Hashing password for admin (${ADMIN_EMAIL})...`);
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  // 3. Create Admin user
  const adminData = {
    name: ADMIN_NAME,
    email: ADMIN_EMAIL.toLowerCase(),
    password: passwordHash,
    role: "admin",
    status: "active",
    isEmailVerified: true,
    organizationName: "ResQBite",
    phone: "+91-0000000000",
    address: {
      street: "100 Tech Park",
      city: "Bangalore",
      state: "Karnataka",
      pincode: "560001",
      country: "India",
    },
    location: {
      type: "Point",
      coordinates: [77.5946, 12.9716],
    },
    avatar: { url: null, publicId: null },
    refreshTokenHashes: [],
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await mongoose.connection.collection("users").insertOne(adminData);

  console.log("\n" + "═".repeat(60));
  console.log("🎉 DATABASE RESET & ADMIN SEEDED SUCCESSFULLY!");
  console.log("═".repeat(60));
  console.log(`  Name        : ${ADMIN_NAME}`);
  console.log(`  Email       : ${ADMIN_EMAIL}`);
  console.log(`  Password    : ${ADMIN_PASSWORD}`);
  console.log(`  Role        : admin`);
  console.log(`  Status      : active`);
  console.log(`  Verified    : true`);
  console.log("═".repeat(60));
  console.log("\n  Log in at http://localhost:5173 with:");
  console.log(`  Email    : ${ADMIN_EMAIL}`);
  console.log(`  Password : ${ADMIN_PASSWORD}\n`);

  await mongoose.disconnect();
  process.exit(0);
};

seedDatabase().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exit(1);
});
