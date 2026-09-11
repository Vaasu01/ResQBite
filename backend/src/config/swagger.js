import swaggerJsdoc from "swagger-jsdoc";
import { env } from "./env.js";

const definition = {
  openapi: "3.0.3",
  info: {
    title: `${env.APP_NAME} API`,
    version: env.APP_VERSION,
    description:
      "Hyperlocal Food Recovery and Distribution Platform — REST API documentation.",
    contact: { name: "RescueBite Support", email: "support@rescuebite.org" },
    license: { name: "MIT" },
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}/api/v1`,
      description: "Development",
    },
    {
      url: "https://api.rescuebite.org/api/v1",
      description: "Production",
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Access token from POST /auth/login",
      },
    },
    schemas: {
      // ── Envelope ─────────────────────────────────────────────────────────────
      SuccessResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string" },
          data:    { type: "object" },
        },
      },
      PaginatedResponse: {
        type: "object",
        properties: {
          success: { type: "boolean" },
          message: { type: "string" },
          data:    { type: "array", items: { type: "object" } },
          meta: {
            type: "object",
            properties: {
              total:      { type: "integer" },
              page:       { type: "integer" },
              limit:      { type: "integer" },
              totalPages: { type: "integer" },
              hasNextPage: { type: "boolean" },
              hasPrevPage: { type: "boolean" },
            },
          },
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string" },
          errors:  { type: "array", items: { type: "string" } },
        },
      },
      // ── User ─────────────────────────────────────────────────────────────────
      User: {
        type: "object",
        properties: {
          _id:              { type: "string" },
          name:             { type: "string" },
          email:            { type: "string", format: "email" },
          role:             { type: "string", enum: ["admin", "donor", "ngo", "volunteer"] },
          status:           { type: "string", enum: ["pending", "active", "suspended", "rejected"] },
          isEmailVerified:  { type: "boolean" },
          phone:            { type: "string" },
          organizationName: { type: "string" },
          donorType:        { type: "string" },
          avatar:           { type: "object", properties: { url: { type: "string" } } },
          createdAt:        { type: "string", format: "date-time" },
        },
      },
      RegisterRequest: {
        type: "object",
        required: ["name", "email", "password", "role"],
        properties: {
          name:             { type: "string", example: "Green Leaf Restaurant" },
          email:            { type: "string", format: "email" },
          password:         { type: "string", minLength: 8 },
          role:             { type: "string", enum: ["donor", "ngo", "volunteer"] },
          phone:            { type: "string" },
          organizationName: { type: "string" },
          donorType:        { type: "string", enum: ["restaurant","hotel","bakery","event_organizer","caterer","household","other"] },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email:    { type: "string", format: "email", example: "donor@rescuebite.org" },
          password: { type: "string", example: "Password123!" },
        },
      },
      // ── FoodListing ──────────────────────────────────────────────────────────
      FoodListing: {
        type: "object",
        properties: {
          _id:        { type: "string" },
          title:      { type: "string" },
          description:{ type: "string" },
          donorId:    { $ref: "#/components/schemas/User" },
          category:   { type: "string", enum: ["cooked_meal","raw_ingredients","bakery","dairy","produce","packaged","beverages","other"] },
          quantity:   { type: "number" },
          quantityUnit:{ type: "string", enum: ["kg","litres","portions","pieces","boxes","bags","other"] },
          isVegetarian:{ type: "boolean" },
          isVegan:    { type: "boolean" },
          isHalal:    { type: "boolean" },
          allergens:  { type: "array", items: { type: "string" } },
          servingTemperature: { type: "string", enum: ["hot","cold","frozen","room_temperature"] },
          pickupAddress: { type: "object" },
          location:   { type: "object" },
          expiresAt:  { type: "string", format: "date-time" },
          status:     { type: "string", enum: ["available","claimed","assigned","picked_up","delivered","expired","cancelled"] },
          priorityScore: { type: "number" },
          images:     { type: "array", items: { type: "object" } },
          createdAt:  { type: "string", format: "date-time" },
        },
      },
      // ── Claim ────────────────────────────────────────────────────────────────
      Claim: {
        type: "object",
        properties: {
          _id:         { type: "string" },
          listingId:   { $ref: "#/components/schemas/FoodListing" },
          ngoId:       { $ref: "#/components/schemas/User" },
          volunteerId: { $ref: "#/components/schemas/User" },
          status:      { type: "string", enum: ["pending","confirmed","rejected","assigned","picked_up","delivered","cancelled"] },
          estimatedBeneficiaries: { type: "number" },
          actualBeneficiaries:    { type: "number" },
          ngoNote:     { type: "string" },
          donorNote:   { type: "string" },
          createdAt:   { type: "string", format: "date-time" },
        },
      },
    },
    responses: {
      Unauthorized:  { description: "Authentication required",  content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      Forbidden:     { description: "Insufficient permissions", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      NotFound:      { description: "Resource not found",       content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      Unprocessable: { description: "Validation error",         content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      TooManyRequests:{ description: "Rate limit exceeded",     content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
    },
    parameters: {
      PageParam:  { in: "query", name: "page",  schema: { type: "integer", default: 1  }, description: "Page number" },
      LimitParam: { in: "query", name: "limit", schema: { type: "integer", default: 20 }, description: "Items per page (max 100)" },
      SortParam:  { in: "query", name: "sort",  schema: { type: "string"  }, description: "Sort fields e.g. createdAt:desc,title:asc" },
      IdParam:    { in: "path",  name: "id",    required: true, schema: { type: "string" }, description: "MongoDB ObjectId" },
    },
  },
  security: [{ BearerAuth: [] }],
  tags: [
    { name: "Auth",          description: "Authentication & profile"   },
    { name: "Listings",      description: "Food listing management"    },
    { name: "Claims",        description: "Food claim lifecycle"       },
    { name: "Admin",         description: "Admin management endpoints" },
    { name: "Notifications", description: "In-app notifications"      },
    { name: "Map",           description: "Geospatial queries"        },
    { name: "Health",        description: "Health & monitoring"       },
  ],
  // Inline path documentation using JSDoc comments on route files
  // (swagger-jsdoc will scan these automatically)
  paths: {
    // ── Health ────────────────────────────────────────────────────────────────
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Basic health check",
        security: [],
        responses: {
          200: { description: "API is running", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessResponse" } } } },
        },
      },
    },
    "/health/deep": {
      get: {
        tags: ["Health"],
        summary: "Deep health check (DB, memory, uptime)",
        security: [],
        responses: {
          200: { description: "All systems healthy" },
          503: { description: "One or more dependencies degraded" },
        },
      },
    },
    // ── Auth ─────────────────────────────────────────────────────────────────
    "/auth/register": {
      post: {
        tags: ["Auth"], summary: "Register a new account", security: [],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/RegisterRequest" } } } },
        responses: {
          201: { description: "Registration successful — email verification required" },
          409: { $ref: "#/components/responses/Unprocessable" },
          422: { $ref: "#/components/responses/Unprocessable" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"], summary: "Login and receive access + refresh tokens", security: [],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/LoginRequest" } } } },
        responses: {
          200: { description: "Login successful — accessToken in body, refreshToken in HttpOnly cookie" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Auth"], summary: "Rotate refresh token and get new access token", security: [],
        responses: {
          200: { description: "New access token returned" },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Auth"], summary: "Logout — invalidates refresh token",
        responses: { 200: { description: "Logged out" } },
      },
    },
    "/auth/forgot-password": {
      post: {
        tags: ["Auth"], summary: "Request password reset email", security: [],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["email"], properties: { email: { type: "string", format: "email" } } } } } },
        responses: { 200: { description: "Reset email sent if account exists (anti-enumeration)" } },
      },
    },
    "/auth/reset-password/{token}": {
      post: {
        tags: ["Auth"], summary: "Reset password using emailed token", security: [],
        parameters: [{ in: "path", name: "token", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["password"], properties: { password: { type: "string" }, confirmPassword: { type: "string" } } } } } },
        responses: { 200: { description: "Password reset successful" }, 400: { description: "Invalid or expired token" } },
      },
    },
    "/auth/verify-email/{token}": {
      get: {
        tags: ["Auth"], summary: "Verify email address from emailed link", security: [],
        parameters: [{ in: "path", name: "token", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Email verified" }, 400: { description: "Invalid or expired token" } },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"], summary: "Get current user profile",
        responses: { 200: { description: "User object", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessResponse" } } } }, 401: { $ref: "#/components/responses/Unauthorized" } },
      },
      put: {
        tags: ["Auth"], summary: "Update profile",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
        responses: { 200: { description: "Profile updated" } },
      },
    },
    // ── Listings ─────────────────────────────────────────────────────────────
    "/listings": {
      get: {
        tags: ["Listings"], summary: "Browse available food listings (NGO / Volunteer / Admin)",
        parameters: [
          { $ref: "#/components/parameters/PageParam" },
          { $ref: "#/components/parameters/LimitParam" },
          { in: "query", name: "category", schema: { type: "string" } },
          { in: "query", name: "city",     schema: { type: "string" } },
          { in: "query", name: "isVegetarian", schema: { type: "boolean" } },
        ],
        responses: { 200: { description: "Paginated listings", content: { "application/json": { schema: { $ref: "#/components/schemas/PaginatedResponse" } } } } },
      },
      post: {
        tags: ["Listings"], summary: "Create food listing (Donor)",
        requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", required: ["title","category","quantity","quantityUnit","expiresAt","pickupAddress","location"], properties: { title: { type: "string" }, category: { type: "string" }, quantity: { type: "integer" }, quantityUnit: { type: "string" }, expiresAt: { type: "string", format: "date-time" }, pickupAddress: { type: "string", description: "JSON string" }, location: { type: "string", description: "JSON string" }, images: { type: "array", items: { type: "string", format: "binary" } } } } } } },
        responses: { 201: { description: "Listing created" }, 422: { $ref: "#/components/responses/Unprocessable" } },
      },
    },
    "/listings/{id}": {
      get: {
        tags: ["Listings"], summary: "Get listing by ID",
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        responses: { 200: { description: "Listing object" }, 404: { $ref: "#/components/responses/NotFound" } },
      },
      put: {
        tags: ["Listings"], summary: "Update listing (Donor / owner only)",
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object" } } } },
        responses: { 200: { description: "Updated listing" }, 403: { $ref: "#/components/responses/Forbidden" } },
      },
      delete: {
        tags: ["Listings"], summary: "Soft-delete listing (Donor / Admin)",
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        responses: { 200: { description: "Listing deleted" }, 400: { description: "Cannot delete with active claim" } },
      },
    },
    "/listings/{id}/status": {
      patch: {
        tags: ["Listings"], summary: "Update listing status (Donor / Admin)",
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["status"], properties: { status: { type: "string", enum: ["available","cancelled"] } } } } } },
        responses: { 200: { description: "Status updated" } },
      },
    },
    // ── Claims ───────────────────────────────────────────────────────────────
    "/claims": {
      get: {
        tags: ["Claims"], summary: "List claims (scoped by role)",
        parameters: [
          { $ref: "#/components/parameters/PageParam" },
          { $ref: "#/components/parameters/LimitParam" },
          { in: "query", name: "status", schema: { type: "string" } },
        ],
        responses: { 200: { description: "Paginated claims" } },
      },
      post: {
        tags: ["Claims"], summary: "Submit a claim on a listing (NGO)",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["listingId","estimatedBeneficiaries"], properties: { listingId: { type: "string" }, estimatedBeneficiaries: { type: "integer" }, ngoNote: { type: "string" } } } } } },
        responses: { 201: { description: "Claim submitted" }, 409: { description: "Listing already claimed" } },
      },
    },
    "/claims/{id}/confirm":  { patch: { tags: ["Claims"], summary: "Confirm claim (Donor)", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Confirmed" } } } },
    "/claims/{id}/reject":   { patch: { tags: ["Claims"], summary: "Reject claim (Donor)",  parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Rejected" } } } },
    "/claims/{id}/assign":   { patch: { tags: ["Claims"], summary: "Assign volunteer (NGO/Admin)", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Assigned" } } } },
    "/claims/{id}/self-assign": { patch: { tags: ["Claims"], summary: "Volunteer self-assign", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Assigned" } } } },
    "/claims/{id}/pickup":   { patch: { tags: ["Claims"], summary: "Mark picked up (Volunteer)", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Picked up" } } } },
    "/claims/{id}/deliver":  { patch: { tags: ["Claims"], summary: "Mark delivered (Volunteer)", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Delivered" } } } },
    "/claims/{id}/cancel":   { patch: { tags: ["Claims"], summary: "Cancel claim (NGO/Donor/Admin)", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Cancelled" } } } },
    // ── Admin ────────────────────────────────────────────────────────────────
    "/admin/overview":           { get: { tags: ["Admin"], summary: "Platform analytics overview", responses: { 200: { description: "Overview data" } } } },
    "/admin/users":              { get: { tags: ["Admin"], summary: "List all users (paginated, filterable)", responses: { 200: { description: "Paginated users" } } } },
    "/admin/users/{id}/approve": { patch: { tags: ["Admin"], summary: "Approve user", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Approved" } } } },
    "/admin/users/{id}/suspend": { patch: { tags: ["Admin"], summary: "Suspend user", parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Suspended" } } } },
    "/admin/users/{id}/reject":  { patch: { tags: ["Admin"], summary: "Reject user",  parameters: [{ $ref: "#/components/parameters/IdParam" }], responses: { 200: { description: "Rejected" } } } },
    // ── Notifications ────────────────────────────────────────────────────────
    "/notifications": { get: { tags: ["Notifications"], summary: "Get notifications for current user", responses: { 200: { description: "Notifications" } } } },
    "/notifications/unread-count": { get: { tags: ["Notifications"], summary: "Get unread count", responses: { 200: { description: "Count" } } } },
    "/notifications/read-all": { patch: { tags: ["Notifications"], summary: "Mark all as read", responses: { 200: { description: "Done" } } } },
    // ── Map ──────────────────────────────────────────────────────────────────
    "/map/listings": { get: { tags: ["Map"], summary: "Get listings for map view (within radius)", parameters: [{ in: "query", name: "lat", required: true, schema: { type: "number" } }, { in: "query", name: "lng", required: true, schema: { type: "number" } }, { in: "query", name: "radius", schema: { type: "number", default: 10 } }], responses: { 200: { description: "Listings with coordinates" } } } },
    "/map/geocode":  { get: { tags: ["Map"], summary: "Geocode an address string (Nominatim)", parameters: [{ in: "query", name: "address", required: true, schema: { type: "string" } }], responses: { 200: { description: "lat/lng result" } } } },
  },
};

export const swaggerSpec = swaggerJsdoc({
  definition,
  apis: [], // All paths are inline above — no JSDoc scanning needed
});
