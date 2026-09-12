import { getResendClient } from "../config/mailer.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import * as templates from "../utils/emailTemplates.js";

/**
 * Send an email.
 * - In test mode: skip entirely.
 * - If Resend is configured: send via Resend HTTPS API.
 * - If Resend is unavailable: log to console so dev can see what would have been sent.
 * Email failures NEVER crash a request.
 */
const send = async ({ to, subject, html }) => {
  if (env.isTest()) return;

  const resend = getResendClient();

  // Development fallback — log email to console when Resend unavailable
  if (!resend) {
    logger.info(`[Email] 📧 TO: ${to} | SUBJECT: ${subject} | (Resend not configured — logged only)`);
    return;
  }

  try {
    const { data, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
    });

    if (error) {
      logger.warn(`[Email] ⚠️  Failed to send to ${to}: ${error.message || error.name || JSON.stringify(error)}`);
      logger.info(`[Email] 📧 UNSENT — TO: ${to} | SUBJECT: ${subject}`);
      return;
    }

    logger.info(`[Email] ✅ Sent to ${to} — "${subject}" [${data?.id || ""}]`);
    return data;
  } catch (error) {
    // Log the email content so nothing is silently lost in development
    logger.warn(`[Email] ⚠️  Failed to send to ${to}: ${error.message}`);
    logger.info(`[Email] 📧 UNSENT — TO: ${to} | SUBJECT: ${subject}`);
    // Never throw — email failure must not crash any request
  }
};

export { send };


export const emailService = {
  sendEmailVerification: (user, verifyUrl) => {
    // Always log the verification URL in development so you can verify without working SMTP
    if (env.isDevelopment()) {
      logger.info(`[Email] 🔗 VERIFY URL for ${user.email}: ${verifyUrl}`);
    }
    const { subject, html } = templates.emailVerificationEmail(user.name, verifyUrl);
    return send({ to: user.email, subject, html });
  },

  sendAccountRejected: (user) => {
    const { subject, html } = templates.accountRejectedEmail(user.name);
    return send({ to: user.email, subject, html });
  },

  sendAccountSuspended: (user) => {
    const { subject, html } = templates.accountSuspendedEmail(
      user.name,
      user.suspendedAt,
      user.suspendedUntil
    );
    return send({ to: user.email, subject, html });
  },

  sendPasswordReset: (user, resetUrl) => {
    if (env.isDevelopment()) {
      logger.info(`[Email] 🔗 RESET URL for ${user.email}: ${resetUrl}`);
    }
    const { subject, html } = templates.passwordResetEmail(user.name, resetUrl);
    return send({ to: user.email, subject, html });
  },

  sendPasswordChanged: (user) => {
    const { subject, html } = templates.passwordChangedEmail(user.name);
    return send({ to: user.email, subject, html });
  },

  sendClaimConfirmed: (ngo, listing, pickupAddress) => {
    const { subject, html } = templates.claimConfirmedEmail(ngo.name, listing.title, pickupAddress);
    return send({ to: ngo.email, subject, html });
  },

  sendDeliveryCompleted: (donor, listing) => {
    const { subject, html } = templates.deliveryCompletedEmail(donor.name, listing.title);
    return send({ to: donor.email, subject, html });
  },

  sendDonorWarningEmail: (donor, redFlagCount) => {
    const { subject, html } = templates.donorWarningEmail(donor.organizationName || donor.name, redFlagCount);
    return send({ to: donor.email, subject, html });
  },

  sendVolunteerWarningEmail: (volunteer, redFlagCount) => {
    const { subject, html } = templates.volunteerWarningEmail(volunteer.name, redFlagCount);
    return send({ to: volunteer.email, subject, html });
  },

  /** Sent immediately after registration — confirms account received, awaiting admin approval */
  sendRegistrationReceived: (user) => {
    const { subject, html } = templates.registrationReceivedEmail(user.name);
    return send({ to: user.email, subject, html });
  },

  /** Sent when admin approves the account — tells user they can now log in */
  sendAccountActivated: (user) => {
    const { subject, html } = templates.accountActivatedEmail(user.name);
    return send({ to: user.email, subject, html });
  },

  /** 6-digit email OTP for registration verification */
  sendEmailOtp: (email, name, code) => {
    const { subject, html } = templates.emailOtpEmail(name, code);
    return send({ to: email, subject, html });
  },

  /** 6-digit email OTP for editing donor bank account details */
  sendBankEditOtp: (email, name, code) => {
    const { subject, html } = templates.bankDetailsEditOtpEmail(name, code);
    return send({ to: email, subject, html });
  },

  /** 6-digit email OTP for password reset */
  sendForgotPasswordOtp: (email, name, code) => {
    const { subject, html } = templates.forgotPasswordOtpEmail(name, code);
    return send({ to: email, subject, html });
  },

  /** 6-digit email OTP for authenticated password change */
  sendChangePasswordOtp: (email, name, code) => {
    const { subject, html } = templates.changePasswordOtpEmail(name, code);
    return send({ to: email, subject, html });
  },

  /** Send Pickup OTP + Rejection OTP to donor when volunteer accepts the task */
  sendPickupOtps: (donor, pickupOtp, rejectionOtp, listing) => {
    const { subject, html } = templates.pickupOtpEmail(
      donor.organizationName || donor.name,
      pickupOtp,
      rejectionOtp,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Send Delivery OTP to recipient/NGO when agent marks food as picked up */
  sendDeliveryOtp: (ngo, deliveryOtp, listing) => {
    const { subject, html } = templates.deliveryOtpEmail(
      ngo.organizationName || ngo.name,
      deliveryOtp,
      listing.title
    );
    return send({ to: ngo.email, subject, html });
  },

  /** Send Delivery Rejection OTP to volunteer when NGO initiates rejection */
  sendDeliveryRejectionOtp: (volunteer, rejectionOtp, listing) => {
    const { subject, html } = templates.deliveryRejectionOtpEmail(
      volunteer.name,
      rejectionOtp,
      listing.title
    );
    return send({ to: volunteer.email, subject, html });
  },

  /** Sent to donor when a recipient claims their listing */
  sendClaimSubmittedToDonor: (donor, ngoName, listing) => {
    const { subject, html } = templates.claimSubmittedToDonorEmail(
      donor.organizationName || donor.name,
      ngoName,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Sent to donor when delivery is cancelled */
  sendDeliveryCancelled: (donor, listing) => {
    const { subject, html } = templates.deliveryCancelledEmail(
      donor.organizationName || donor.name,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Sent to donor when delivery expires before completion */
  sendDeliveryExpired: (donor, listing) => {
    const { subject, html } = templates.deliveryExpiredEmail(
      donor.organizationName || donor.name,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Sent to donor when recipient rejects the delivery */
  sendRecipientRejectedDelivery: (donor, listing) => {
    const { subject, html } = templates.recipientRejectedDeliveryEmail(
      donor.organizationName || donor.name,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Sent to donor when delivery agent rejects the pickup */
  sendAgentRejectedPickup: (donor, listing) => {
    const { subject, html } = templates.agentRejectedPickupEmail(
      donor.organizationName || donor.name,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Send Pickup OTP only (on demand) to donor */
  sendPickupOtp: (donor, pickupOtp, listing) => {
    const { subject, html } = templates.pickupOtpSingleEmail(
      donor.organizationName || donor.name,
      pickupOtp,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  /** Send Rejection OTP only (on demand) to donor */
  sendRejectionOtp: (donor, rejectionOtp, listing) => {
    const { subject, html } = templates.rejectionOtpSingleEmail(
      donor.organizationName || donor.name,
      rejectionOtp,
      listing.title
    );
    return send({ to: donor.email, subject, html });
  },

  // ─── Account / Profile Notification Emails ───────────────────────────────────

  /** Sent to donor when bank details are saved */
  sendBankDetailsSaved: (user) => {
    const { subject, html } = templates.bankDetailsSavedEmail(
      user.organizationName || user.name
    );
    return send({ to: user.email, subject, html });
  },

  /** Sent to user when contact details (email/phone) are updated */
  sendContactDetailsUpdated: (user, updatedFields) => {
    const { subject, html } = templates.contactDetailsUpdatedEmail(user.name, updatedFields);
    return send({ to: user.email, subject, html });
  },

  /** Sent to the person who was reported */
  sendReportedNotification: (user) => {
    const { subject, html } = templates.reportedNotificationEmail(user.name);
    return send({ to: user.email, subject, html });
  },

  /** Sent to user when their account is reactivated after suspension */
  sendAccountReactivated: (user) => {
    const { subject, html } = templates.accountReactivatedEmail(user.name);
    return send({ to: user.email, subject, html });
  },

  // ─── Scenario 1: Pickup Rejection ───────────────────────────────────────────

  /** Sent to recipient (NGO) when delivery agent rejects pickup */
  sendPickupRejectedNgo: (ngo, listing) => {
    const { subject, html } = templates.pickupRejectedNgoEmail(
      ngo.organizationName || ngo.name,
      listing.title
    );
    return send({ to: ngo.email, subject, html });
  },

  /** Sent to delivery agent (volunteer) when they reject a pickup */
  sendPickupRejectedVolunteer: (volunteer, listing, donor) => {
    const { subject, html } = templates.pickupRejectedVolunteerEmail(
      volunteer.name,
      listing.title,
      donor.organizationName || donor.name
    );
    return send({ to: volunteer.email, subject, html });
  },

  // ─── Scenario 2: Food Expiration ────────────────────────────────────────────

  /** Sent to recipient (NGO) when their claimed food expires */
  sendFoodExpiredNgo: (ngo, listing) => {
    const { subject, html } = templates.foodExpiredNgoEmail(
      ngo.organizationName || ngo.name,
      listing.title
    );
    return send({ to: ngo.email, subject, html });
  },

  /** Sent to delivery agent (volunteer) when their assigned food expires */
  sendFoodExpiredVolunteer: (volunteer, listing) => {
    const { subject, html } = templates.foodExpiredVolunteerEmail(
      volunteer.name,
      listing.title
    );
    return send({ to: volunteer.email, subject, html });
  },

  // ─── Scenario 3: Rejection at Recipient ─────────────────────────────────────

  /** Sent to recipient (NGO) when they reject a delivery */
  sendDeliveryRejectedNgo: (ngo, listing) => {
    const { subject, html } = templates.deliveryRejectedNgoEmail(
      ngo.organizationName || ngo.name,
      listing.title
    );
    return send({ to: ngo.email, subject, html });
  },

  /** Sent to delivery agent (volunteer) when recipient rejects their delivery */
  sendDeliveryRejectedVolunteer: (volunteer, listing, ngo) => {
    const { subject, html } = templates.deliveryRejectedVolunteerEmail(
      volunteer.name,
      listing.title,
      ngo.organizationName || ngo.name
    );
    return send({ to: volunteer.email, subject, html });
  },

  // ─── Scenario 4: Successful Delivery ────────────────────────────────────────

  /** Sent to recipient (NGO) on successful delivery */
  sendDeliverySuccessNgo: (ngo, listing, donor) => {
    const { subject, html } = templates.deliverySuccessNgoEmail(
      ngo.organizationName || ngo.name,
      listing.title,
      donor.organizationName || donor.name
    );
    return send({ to: ngo.email, subject, html });
  },

  /** Sent to delivery agent (volunteer) on successful delivery */
  sendDeliverySuccessVolunteer: (volunteer, listing, ngo) => {
    const { subject, html } = templates.deliverySuccessVolunteerEmail(
      volunteer.name,
      listing.title,
      ngo.organizationName || ngo.name
    );
    return send({ to: volunteer.email, subject, html });
  },
};
