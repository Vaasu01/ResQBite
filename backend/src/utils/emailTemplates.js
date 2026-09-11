import { env } from "../config/env.js";

const baseUrl = env.CLIENT_URL;

// ─── Layout wrapper ────────────────────────────────────────────────────────────
const layout = (content) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ResQBite</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f4f4f4; margin: 0; padding: 0; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,.08); }
    .header { background: #16a34a; padding: 24px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; letter-spacing: -0.5px; }
    .body { padding: 32px; color: #374151; line-height: 1.6; }
    .body h2 { color: #111827; margin-top: 0; }
    .btn { display: inline-block; margin-top: 24px; padding: 12px 28px; background: #16a34a; color: #ffffff !important; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 15px; }
    .btn-danger { background: #dc2626; }
    .divider { border: none; border-top: 1px solid #e5e7eb; margin: 24px 0; }
    .note { margin-top: 24px; color: #6b7280; font-size: 13px; }
    .token-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px 16px; font-family: monospace; font-size: 13px; word-break: break-all; color: #374151; margin-top: 16px; }
    .footer { padding: 16px 32px; background: #f9fafb; font-size: 12px; color: #9ca3af; text-align: center; }
    .footer a { color: #6b7280; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .badge-green { background: #dcfce7; color: #16a34a; }
    .badge-red { background: #fee2e2; color: #dc2626; }
    .badge-yellow { background: #fef9c3; color: #a16207; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div style="display:inline-flex;align-items:center;gap:10px;justify-content:center;">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="40" height="40" style="display:inline-block;vertical-align:middle;border-radius:8px;">
          <rect width="200" height="200" fill="#ffffff" rx="32"/>
          <path d="M 100 10 A 90 90 0 0 1 190 100 A 90 90 0 0 1 155 170" fill="none" stroke="#2D6A3F" stroke-width="14" stroke-linecap="round"/>
          <path d="M 30 190 C 10 140, 20 80, 80 70 C 60 110, 50 155, 30 190 Z" fill="#2D6A3F"/>
          <path d="M 30 190 C 50 150, 65 110, 80 70" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M 155 30 C 175 20, 185 50, 165 65 C 155 50, 152 38, 155 30 Z" fill="#2D6A3F"/>
          <path d="M 55 108 Q 55 148, 100 152 Q 145 148, 145 108 Z" fill="#C56B4B"/>
          <ellipse cx="100" cy="108" rx="45" ry="10" fill="#D4795A"/>
          <path d="M 62 115 Q 100 122, 138 115" fill="none" stroke="#A64D45" stroke-width="2" stroke-linecap="round"/>
          <circle cx="76" cy="97" r="10" fill="#2D6A3F"/>
          <circle cx="68" cy="101" r="8" fill="#2D6A3F"/>
          <circle cx="84" cy="100" r="7" fill="#3A7D50"/>
          <rect x="74" y="105" width="4" height="6" rx="2" fill="#2D6A3F"/>
          <circle cx="124" cy="99" r="11" fill="#C56B4B"/>
          <circle cx="124" cy="99" r="11" fill="#B85C3C" opacity="0.5"/>
          <circle cx="120" cy="95" r="3.5" fill="#E07A5F" opacity="0.7"/>
          <path d="M 124 88 C 122 84, 126 82, 127 86" fill="none" stroke="#2D6A3F" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="100" cy="96" r="3.5" fill="#C9973A"/>
          <circle cx="107" cy="100" r="3" fill="#C9973A"/>
          <circle cx="93" cy="100" r="3" fill="#C9973A"/>
          <circle cx="101" cy="104" r="2.5" fill="#B8862E"/>
          <path d="M 93 78 C 90 70, 96 63, 93 55" fill="none" stroke="#C9973A" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
          <path d="M 107 75 C 104 67, 110 60, 107 52" fill="none" stroke="#C9973A" stroke-width="3.5" stroke-linecap="round" opacity="0.75"/>
        </svg>
        <h1 style="color:#ffffff;margin:0;font-size:24px;letter-spacing:-0.5px;font-family:Arial,sans-serif;">ResQBite</h1>
      </div>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      © ${new Date().getFullYear()} ResQBite &nbsp;·&nbsp; Reducing food waste, feeding communities<br/>
      <a href="${baseUrl}">resqbite.org</a>
    </div>
  </div>
</body>
</html>`;

// ─── Templates ────────────────────────────────────────────────────────────────

export const emailVerificationEmail = (name, verifyUrl) => ({
  subject: "Verify your ResQBite email address",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>Please confirm your email address by clicking the button below.
    This link is valid for <strong>24 hours</strong>.</p>
    <a href="${verifyUrl}" class="btn">Verify Email Address</a>
    <hr class="divider"/>
    <p>Or copy and paste this link into your browser:</p>
    <div class="token-box">${verifyUrl}</div>
    <p class="note">If you didn't create a ResQBite account, you can safely ignore this email.</p>
  `),
});

export const accountRejectedEmail = (name) => ({
  subject: "Your ResQBite application was rejected",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>We've reviewed your ResQBite account application and your registration has been <strong>rejected</strong>.</p>
    <p>If you believe this is a mistake or would like more information, please contact our support
    team by replying to this email.</p>
  `),
});

export const accountSuspendedEmail = (name, suspendedFrom, suspendedUntil) => ({
  subject: "Your ResQBite account has been suspended",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>Your ResQBite account has been <strong>suspended</strong> due to platform policy violations.</p>
    ${suspendedFrom && suspendedUntil ? `
    <p><strong>Suspended from:</strong> ${new Date(suspendedFrom).toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}</p>
    <p><strong>Suspended until:</strong> ${new Date(suspendedUntil).toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}</p>
    <p>Your account will be automatically reactivated once the suspension period ends.</p>
    ` : ""}
    <p>If you believe this is an error, please contact support by replying to this email.</p>
  `),
});

export const passwordResetEmail = (name, resetUrl) => ({
  subject: "Reset your ResQBite password",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>We received a request to reset your password.
    Click the button below to set a new password.</p>
    <p>This link expires in <strong>30 minutes</strong>.</p>
    <a href="${resetUrl}" class="btn">Reset Password</a>
    <hr class="divider"/>
    <p>Or copy and paste this link into your browser:</p>
    <div class="token-box">${resetUrl}</div>
    <p class="note">If you didn't request a password reset, please ignore this email.
    Your password will remain unchanged.</p>
  `),
});

export const passwordChangedEmail = (name) => ({
  subject: "Your ResQBite password was changed",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>Your ResQBite account password was successfully changed.</p>
    <p>If you did not make this change, please reset your password immediately and contact
    support.</p>
    <a href="${baseUrl}/forgot-password" class="btn btn-danger">Reset My Password</a>
  `),
});

export const claimConfirmedEmail = (ngoName, listingTitle, pickupAddress) => ({
  subject: `Your claim for "${listingTitle}" has been confirmed`,
  html: layout(`
    <h2>Claim Confirmed! ✅</h2>
    <p>Hi ${ngoName},</p>
    <p>Your claim for <strong>"${listingTitle}"</strong> has been confirmed by the donor.</p>
    <p><strong>Pickup Address:</strong> ${pickupAddress}</p>
    <p>Please arrange pickup before the expiry time listed on the platform.</p>
    <a href="${baseUrl}/ngo/claims" class="btn">View My Claims</a>
  `),
});

export const deliveryCompletedEmail = (donorName, listingTitle) => ({
  subject: `Food delivery completed for "${listingTitle}"`,
  html: layout(`
    <h2>Delivery Complete 🎉</h2>
    <p>Hi ${donorName},</p>
    <p>The food from your listing <strong>"${listingTitle}"</strong> has been successfully
    delivered by a volunteer.</p>
    <p>Thank you for your contribution to reducing food waste!</p>
    <a href="${baseUrl}/donor/history" class="btn">View Impact</a>
  `),
});

// ─── Warning & Red Flag Emails ──────────────────────────────────────────────────

export const donorWarningEmail = (donorName, redFlagCount) => ({
  subject: `⚠️ ResQBite Warning: ${redFlagCount} Food Quality Red Flags Recorded`,
  html: layout(`
    <h2>⚠️ Official Warning — ResQBite Quality Standards</h2>
    <p>Hi ${donorName},</p>
    <p>This is an automated notification from the <strong>ResQBite Safety Team</strong>.</p>
    <p>Your donor account has accumulated <strong>${redFlagCount} Red Flags</strong> due to food quality or safety rejections during pickup inspection.</p>
    <p><strong>Important Note:</strong> Accounts reaching 5 Red Flags are automatically suspended to ensure community safety.</p>
    <p>Please ensure all donated food is strictly inspected, safe, and fresh prior to listing.</p>
    <a href="${baseUrl}/donor/dashboard" class="btn">Go to Dashboard</a>
  `),
});

export const emailOtpEmail = (name, code) => ({
  subject: "Your ResQBite Email Verification Code",
  html: layout(`
    <h2>Hi ${name || "there"},</h2>
    <p>Use the following 6-digit code to verify your email address during registration:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#1C1C1B;background:#F7F3EC;border:2px solid #E5E0D8;border-radius:12px;padding:14px 28px;font-family:monospace;">${code}</span>
    </div>
    <p>This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.</p>
    <p class="note">If you did not request this, please ignore this email.</p>
  `),
});

export const bankDetailsEditOtpEmail = (name, code) => ({
  subject: "ResQBite — OTP for editing bank account details",
  html: layout(`
    <h2>Hi ${name || "there"},</h2>
    <p>You requested to edit your bank account details for food donation payouts on ResQBite.</p>
    <p>Use the following 6-digit OTP to authorize editing your bank account details:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#1C1C1B;background:#F7F3EC;border:2px solid #E5E0D8;border-radius:12px;padding:14px 28px;font-family:monospace;">${code}</span>
    </div>
    <p>This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.</p>
    <p class="note">If you did not request to edit your bank account details, please ignore this email and verify your account security.</p>
  `),
});

export const forgotPasswordOtpEmail = (name, code) => ({
  subject: "Your ResQBite Password Reset Code",
  html: layout(`
    <h2>Hi ${name || "there"},</h2>
    <p>We received a request to reset your ResQBite password. Use the following 6-digit OTP code to continue:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#1C1C1B;background:#F7F3EC;border:2px solid #E5E0D8;border-radius:12px;padding:14px 28px;font-family:monospace;">${code}</span>
    </div>
    <p>This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.</p>
    <p class="note">If you did not request a password reset, please ignore this email. Your password will remain unchanged.</p>
  `),
});

export const changePasswordOtpEmail = (name, code) => ({
  subject: "Your ResQBite Change Password Verification Code",
  html: layout(`
    <h2>Hi ${name || "there"},</h2>
    <p>You requested to change your password on ResQBite. Use the following 6-digit OTP code to confirm the change:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#1C1C1B;background:#F7F3EC;border:2px solid #E5E0D8;border-radius:12px;padding:14px 28px;font-family:monospace;">${code}</span>
    </div>
    <p>This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.</p>
    <p class="note">If you did not make this request, please change your credentials immediately or contact support.</p>
  `),
});

export const pickupOtpEmail = (donorName, pickupOtp, rejectionOtp, listingTitle) => ({
  subject: `ResQBite — Pickup OTPs for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>A ResQBite delivery agent is on the way to collect your food donation: <strong>"${listingTitle}"</strong>.</p>
    <p>Please keep these OTPs ready for the delivery agent:</p>

    <div style="margin:24px 0;display:flex;flex-direction:column;gap:16px;">
      <div style="background:#f0fdf4;border:2px solid #bbf7d0;border-radius:12px;padding:16px 20px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;color:#16a34a;text-transform:uppercase;letter-spacing:1px;">✅ Pickup OTP (Food Accepted)</p>
        <p style="margin:0;font-size:32px;font-weight:900;letter-spacing:10px;color:#15803d;font-family:monospace;">${pickupOtp}</p>
        <p style="margin:6px 0 0 0;font-size:12px;color:#166534;">Give this to the agent if you hand over the food</p>
      </div>
      <div style="background:#fef2f2;border:2px solid #fecaca;border-radius:12px;padding:16px 20px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:1px;">❌ Rejection OTP (Food Rejected)</p>
        <p style="margin:0;font-size:32px;font-weight:900;letter-spacing:10px;color:#b91c1c;font-family:monospace;">${rejectionOtp}</p>
        <p style="margin:6px 0 0 0;font-size:12px;color:#991b1b;">Give this to the agent only if you are refusing the pickup</p>
      </div>
    </div>
    <p class="note">Do not share these OTPs with anyone other than the ResQBite delivery agent.</p>
  `),
});

export const deliveryOtpEmail = (ngoName, deliveryOtp, listingTitle) => ({
  subject: `ResQBite — Delivery OTP for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${ngoName},</h2>
    <p>The ResQBite delivery agent has arrived with your food donation: <strong>"${listingTitle}"</strong>.</p>
    <p>Your delivery verification code:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#1C1C1B;background:#F7F3EC;border:2px solid #E5E0D8;border-radius:12px;padding:14px 28px;font-family:monospace;">${deliveryOtp}</span>
    </div>
    <p>Provide this 5-digit code to the delivery agent to confirm you have received the food.</p>
    <p class="note">If you do not wish to accept the food, use the Reject button on the ResQBite app instead.</p>
  `),
});

export const deliveryRejectionOtpEmail = (volunteerName, rejectionOtp, listingTitle) => ({
  subject: `ResQBite — Delivery Rejection OTP for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${volunteerName},</h2>
    <p>The recipient has initiated a rejection for the delivery of: <strong>"${listingTitle}"</strong>.</p>
    <p>Your rejection verification code:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#A64D45;background:#FAF4EE;border:2px solid #E8D1C7;border-radius:12px;padding:14px 28px;font-family:monospace;">${rejectionOtp}</span>
    </div>
    <p>Read this 5-digit code to the recipient so they can enter it on their app to confirm the rejection.</p>
    <p class="note">This rejection will be recorded and reviewed by the ResQBite admin team.</p>
  `),
});

export const registrationReceivedEmail = (name) => ({
  subject: "Welcome to ResQBite — Registration Received 🥗",
  html: layout(`
    <h2>Welcome, ${name}!</h2>
    <p>Thank you for registering on <strong>ResQBite</strong> — the hyperlocal food recovery platform
    connecting surplus food with people who need it.</p>
    <p>Your registration has been received successfully. Our admin team will review and approve your account within <strong>24 hours</strong>.</p>
    <p>You will receive another email as soon as your account is activated.</p>
    <p class="note">No further action is required from your end at this time.</p>
  `),
});

export const accountActivatedEmail = (name) => ({
  subject: "Your ResQBite account is now active ✅",
  html: layout(`
    <h2>Great news, ${name}!</h2>
    <p>Your ResQBite account has been reviewed and <strong>activated</strong> by our admin team.</p>
    <p>You can now log in and start using the platform immediately.</p>
    <a href="${baseUrl}/login" class="btn">Log In Now →</a>
    <hr class="divider"/>
    <p class="note">If you have any questions, reply to this email and our team will assist you.</p>
  `),
});


export const volunteerWarningEmail = (volunteerName, redFlagCount) => ({
  subject: `⚠️ ResQBite Warning: ${redFlagCount} Transport & Delivery Red Flags Recorded`,
  html: layout(`
    <h2>⚠️ Official Warning — ResQBite Delivery Standards</h2>
    <p>Hi ${volunteerName},</p>
    <p>This is an automated notification from the <strong>ResQBite Safety Team</strong>.</p>
    <p>Your volunteer account has accumulated <strong>${redFlagCount} Red Flags</strong> due to food damage or avoidable delays reported during delivery inspection.</p>
    <p><strong>Important Note:</strong> Accounts reaching 5 Red Flags are automatically suspended.</p>
    <p>Please ensure careful handling and timely delivery of all assigned tasks.</p>
    <a href="${baseUrl}/volunteer/dashboard" class="btn">Go to Dashboard</a>
  `),
});

// ─── Claim & Delivery Notification Emails ─────────────────────────────────────

export const claimSubmittedToDonorEmail = (donorName, ngoName, listingTitle) => ({
  subject: `ResQBite — "${ngoName}" has claimed your food listing`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>Great news! A recipient organisation has claimed your food listing:</p>
    <p style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 18px;font-size:15px;font-weight:700;color:#15803d;">"${listingTitle}"</p>
    <p><strong>${ngoName}</strong> would like to collect this food. Please log in to confirm or reject their claim.</p>
    <a href="${baseUrl}/donor/listings" class="btn">Review Claim</a>
    <p class="note">If you do not respond, the claim may expire automatically.</p>
  `),
});

export const deliveryCancelledEmail = (donorName, listingTitle) => ({
  subject: `ResQBite — Delivery cancelled for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>The delivery for your food listing <strong>"${listingTitle}"</strong> has been <strong>cancelled</strong>.</p>
    <p>Your listing has been returned to <span class="badge badge-green">Available</span> status and can be claimed again.</p>
    <a href="${baseUrl}/donor/listings" class="btn">View My Listings</a>
  `),
});

export const deliveryExpiredEmail = (donorName, listingTitle) => ({
  subject: `ResQBite — Delivery expired for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>Unfortunately, the delivery for your food listing <strong>"${listingTitle}"</strong> has <strong>expired</strong> before it could be completed.</p>
    <p>You can post a new listing if you have more surplus food available.</p>
    <a href="${baseUrl}/donor/listings" class="btn">Post New Listing</a>
    <p class="note">If you believe this is an error, please contact our support team.</p>
  `),
});

export const recipientRejectedDeliveryEmail = (donorName, listingTitle) => ({
  subject: `ResQBite — Delivery rejected by recipient for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>The recipient has rejected the delivery of your food listing <strong>"${listingTitle}"</strong>.</p>
    <p>The ResQBite admin team has been notified and will review this incident.</p>
    <a href="${baseUrl}/donor/history" class="btn">View Delivery History</a>
    <p class="note">If you have questions, please reply to this email.</p>
  `),
});

export const agentRejectedPickupEmail = (donorName, listingTitle) => ({
  subject: `ResQBite — Pickup rejected by delivery agent for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>The delivery agent has rejected the pickup of your food listing <strong>"${listingTitle}"</strong> due to a food quality or safety concern.</p>
    <p>The ResQBite admin team has been notified and will review this incident.</p>
    <a href="${baseUrl}/donor/history" class="btn">View Delivery History</a>
    <p class="note">Please ensure all future donations meet food safety standards before listing.</p>
  `),
});

export const pickupOtpSingleEmail = (donorName, pickupOtp, listingTitle) => ({
  subject: `ResQBite — Pickup OTP for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>The ResQBite delivery agent is at your location to collect: <strong>"${listingTitle}"</strong>.</p>
    <p>Your <strong>Pickup OTP</strong> — give this to the agent to confirm food handover:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#15803d;background:#f0fdf4;border:2px solid #bbf7d0;border-radius:12px;padding:14px 28px;font-family:monospace;">${pickupOtp}</span>
    </div>
    <p class="note">Share this code only with the ResQBite delivery agent standing in front of you. Do not share via call or message.</p>
  `),
});

export const rejectionOtpSingleEmail = (donorName, rejectionOtp, listingTitle) => ({
  subject: `ResQBite — Rejection OTP for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>The ResQBite delivery agent is requesting a rejection for: <strong>"${listingTitle}"</strong>.</p>
    <p>Your <strong>Rejection OTP</strong> — give this to the agent <strong>only if you agree to reject</strong> the pickup:</p>
    <div style="text-align:center;margin:28px 0;">
      <span style="display:inline-block;font-size:36px;font-weight:900;letter-spacing:12px;color:#b91c1c;background:#fef2f2;border:2px solid #fecaca;border-radius:12px;padding:14px 28px;font-family:monospace;">${rejectionOtp}</span>
    </div>
    <p class="note">Only share this if you are rejecting the pickup. If you want to hand over the food, do not provide this code.</p>
  `),
});

// ─── Scenario 1: Pickup Rejection ─────────────────────────────────────────────

/** Sent to recipient (NGO) when delivery agent rejects the pickup */
export const pickupRejectedNgoEmail = (ngoName, listingTitle) => ({
  subject: `Your claim for "${listingTitle}" has been cancelled at pickup`,
  html: layout(`
    <h2>Hi ${ngoName},</h2>
    <p>Unfortunately, your claimed food <strong>"${listingTitle}"</strong> was rejected by the delivery agent at the donor's location and could not be picked up.</p>
    <p>Your claim has been cancelled. Please check the platform for other available listings.</p>
    <p><strong>Refund Notice:</strong> If this was a paid claim, your refund will be shortly initiated back to your original payment method.</p>
    <a href="${baseUrl}/ngo/listings" class="btn">Browse Listings</a>
    <p class="note">If you have questions, please reply to this email.</p>
  `),
});

/** Sent to delivery agent (volunteer) when they reject a pickup */
export const pickupRejectedVolunteerEmail = (volunteerName, listingTitle, donorName) => ({
  subject: `Pickup rejection recorded for "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${volunteerName},</h2>
    <p>You have successfully recorded a pickup rejection for <strong>"${listingTitle}"</strong> from <strong>${donorName}</strong>.</p>
    <p>This has been logged and the ResQBite team has been notified.</p>
    <a href="${baseUrl}/volunteer/tasks" class="btn">View My Tasks</a>
  `),
});

// ─── Scenario 2: Food Expiration ──────────────────────────────────────────────

/** Sent to recipient (NGO) when their claimed food expires */
export const foodExpiredNgoEmail = (ngoName, listingTitle) => ({
  subject: `Your claimed food "${listingTitle}" has expired`,
  html: layout(`
    <h2>Hi ${ngoName},</h2>
    <p>The food you claimed — <strong>"${listingTitle}"</strong> — has expired before it could be delivered to you.</p>
    <p>Your claim has been closed. Please check the platform for other available listings.</p>
    <p><strong>Refund Notice:</strong> If this was a paid claim, your refund will be shortly initiated back to your original payment method.</p>
    <a href="${baseUrl}/ngo/listings" class="btn">Browse Listings</a>
    <p class="note">If you have questions, please reply to this email.</p>
  `),
});

/** Sent to delivery agent (volunteer) when their assigned food expires */
export const foodExpiredVolunteerEmail = (volunteerName, listingTitle) => ({
  subject: `Assigned food "${listingTitle}" has expired`,
  html: layout(`
    <h2>Hi ${volunteerName},</h2>
    <p>The food assigned to you — <strong>"${listingTitle}"</strong> — has expired before delivery could be completed.</p>
    <p>This task has been closed. Please check the platform for new available tasks.</p>
    <a href="${baseUrl}/volunteer/tasks" class="btn">Browse Tasks</a>
  `),
});

// ─── Scenario 3: Rejection at Recipient ───────────────────────────────────────

/** Sent to recipient (NGO) when they reject a delivery */
export const deliveryRejectedNgoEmail = (ngoName, listingTitle) => ({
  subject: `You rejected the delivery of "${listingTitle}"`,
  html: layout(`
    <h2>Hi ${ngoName},</h2>
    <p>Your rejection of the food delivery <strong>"${listingTitle}"</strong> has been recorded.</p>
    <p>The ResQBite team has been notified and will review this incident.</p>
    <p><strong>Refund Notice:</strong> If this was a paid claim, your refund will be shortly initiated back to your original payment method.</p>
    <p class="note">If you believe this was an error, please contact support by replying to this email.</p>
  `),
});

/** Sent to delivery agent (volunteer) when recipient rejects their delivery */
export const deliveryRejectedVolunteerEmail = (volunteerName, listingTitle, ngoName) => ({
  subject: `Delivery of "${listingTitle}" rejected by recipient`,
  html: layout(`
    <h2>Hi ${volunteerName},</h2>
    <p>The recipient <strong>${ngoName}</strong> has rejected the delivery of <strong>"${listingTitle}"</strong>.</p>
    <p>This has been recorded and the ResQBite team has been notified.</p>
    <p class="note">A red flag has been added to your account. If you believe this was an error, please contact support by replying to this email.</p>
  `),
});

// ─── Scenario 4: Successful Delivery ─────────────────────────────────────────

/** Sent to recipient (NGO) on successful delivery */
export const deliverySuccessNgoEmail = (ngoName, listingTitle, donorName) => ({
  subject: `Your food "${listingTitle}" has been successfully delivered`,
  html: layout(`
    <h2>Hi ${ngoName},</h2>
    <p>The food <strong>"${listingTitle}"</strong> from <strong>${donorName}</strong> has been successfully delivered to you.</p>
    <p>Thank you for being part of the ResQBite community and helping reduce food waste.</p>
    <a href="${baseUrl}/ngo/claims" class="btn">View My Claims</a>
  `),
});

/** Sent to delivery agent (volunteer) on successful delivery */
export const deliverySuccessVolunteerEmail = (volunteerName, listingTitle, ngoName) => ({
  subject: `Delivery of "${listingTitle}" completed successfully`,
  html: layout(`
    <h2>Hi ${volunteerName},</h2>
    <p>You have successfully completed the delivery of <strong>"${listingTitle}"</strong> to <strong>${ngoName}</strong>.</p>
    <p>Your stipend has been credited to your wallet. Thank you for your service!</p>
    <a href="${baseUrl}/volunteer/wallet" class="btn">View My Wallet</a>
  `),
});

// ─── Bank Details / Contact / Report / Reactivation Emails ───────────────────

/** Sent to donor when bank details are saved */
export const bankDetailsSavedEmail = (donorName) => ({
  subject: "Your bank details have been saved on ResQBite",
  html: layout(`
    <h2>Hi ${donorName},</h2>
    <p>Your bank details have been successfully saved on ResQBite. Your account is now ready to receive payments for food donations.</p>
    <p>If you did not make this change, please contact support immediately by replying to this email.</p>
    <a href="${baseUrl}/profile" class="btn">Go to Profile</a>
  `),
});

/** Sent to user when email or mobile number is updated */
export const contactDetailsUpdatedEmail = (name, updatedFields) => ({
  subject: "Your ResQBite contact details have been updated",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>Your contact details on ResQBite have been successfully updated.</p>
    <p><strong>Updated:</strong> ${updatedFields}</p>
    <p>If you did not make this change, please contact support immediately by replying to this email.</p>
    <a href="${baseUrl}/profile" class="btn">Go to Profile</a>
  `),
});

/** Sent to the person who was reported */
export const reportedNotificationEmail = (name) => ({
  subject: "A report has been filed against your ResQBite account",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>A report has been filed against your ResQBite account in relation to a recent delivery.</p>
    <p>Our admin team will review this report and may contact you if further information is needed. <strong>No action has been taken on your account at this time.</strong></p>
    <p class="note">If you believe this report is incorrect, please contact support by replying to this email.</p>
  `),
});

/** Sent to user when their suspension ends and account is reactivated */
export const accountReactivatedEmail = (name) => ({
  subject: "Your ResQBite account has been reactivated",
  html: layout(`
    <h2>Hi ${name},</h2>
    <p>Your ResQBite account suspension has ended and your account is now <strong>active</strong> again.</p>
    <p>You can log in and resume using the platform immediately. Please ensure you follow platform guidelines to avoid future suspensions.</p>
    <a href="${baseUrl}/login" class="btn">Log In Now →</a>
  `),
});
