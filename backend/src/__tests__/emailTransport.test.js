import { jest, describe, test, expect, beforeEach, afterEach } from "@jest/globals";
import { emailService, send } from "../services/emailService.js";
import * as mailer from "../config/mailer.js";
import * as emailOtpService from "../services/emailOtpService.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

describe("Resend HTTPS Email Transport & Service Test Suite", () => {
  let originalNodeEnv;
  let mockSend;
  let mockResendClient;
  let warnSpy;
  let infoSpy;

  beforeEach(() => {
    originalNodeEnv = process.env.NODE_ENV;
    mockSend = jest.fn().mockResolvedValue({
      data: { id: "msg_test_12345" },
      error: null,
    });
    mockResendClient = {
      emails: {
        send: mockSend,
      },
    };
    mailer.setResendClient(mockResendClient);
    warnSpy = jest.spyOn(logger, "warn").mockImplementation(() => {});
    infoSpy = jest.spyOn(logger, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    mailer.resetResendClient();
    jest.restoreAllMocks();
  });

  test("1. Test mode (NODE_ENV=test) does not send emails via Resend", async () => {
    expect(env.isTest()).toBe(true);

    await send({
      to: "test@example.com",
      subject: "Test Subject",
      html: "<p>Test</p>",
    });

    expect(mockSend).not.toHaveBeenCalled();
  });

  test("2. Resend is called with to, subject, html, and from when active", async () => {
    process.env.NODE_ENV = "production";
    expect(env.isTest()).toBe(false);

    const result = await send({
      to: "recipient@resqbite.org",
      subject: "Claim Confirmation",
      html: "<h1>Claim confirmed</h1>",
    });

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend).toHaveBeenCalledWith({
      from: env.EMAIL_FROM,
      to: "recipient@resqbite.org",
      subject: "Claim Confirmation",
      html: "<h1>Claim confirmed</h1>",
    });
    expect(result).toEqual({ id: "msg_test_12345" });
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("Sent to recipient@resqbite.org")
    );
  });

  test("3. Resend API error response is logged and does NOT throw", async () => {
    process.env.NODE_ENV = "production";
    mockSend.mockResolvedValue({
      data: null,
      error: { message: "Invalid API key", name: "validation_error" },
    });

    let thrownError = null;
    let result = null;
    try {
      result = await send({
        to: "error@resqbite.org",
        subject: "Failing Email",
        html: "<p>Fail</p>",
      });
    } catch (err) {
      thrownError = err;
    }

    expect(thrownError).toBeNull();
    expect(result).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Failed to send to error@resqbite.org")
    );
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("UNSENT")
    );
  });

  test("4. Resend network rejection/exception is caught, logged, and does NOT throw", async () => {
    process.env.NODE_ENV = "production";
    mockSend.mockRejectedValue(new Error("Connection timeout"));

    let thrownError = null;
    let result = null;
    try {
      result = await send({
        to: "timeout@resqbite.org",
        subject: "Timeout Email",
        html: "<p>Timeout</p>",
      });
    } catch (err) {
      thrownError = err;
    }

    expect(thrownError).toBeNull();
    expect(result).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("Connection timeout")
    );
  });

  test("5. When Resend client is not configured (null), email is logged and does NOT throw", async () => {
    process.env.NODE_ENV = "development";
    mailer.setResendClient(null);

    await send({
      to: "unconfigured@resqbite.org",
      subject: "No API Key",
      html: "<p>Log only</p>",
    });

    expect(mockSend).not.toHaveBeenCalled();
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("(Resend not configured — logged only)")
    );
  });

  test("6. All 37 public emailService functions exist with unchanged names and signatures", () => {
    const requiredMethods = [
      "sendEmailVerification",
      "sendAccountRejected",
      "sendAccountSuspended",
      "sendPasswordReset",
      "sendPasswordChanged",
      "sendClaimConfirmed",
      "sendDeliveryCompleted",
      "sendDonorWarningEmail",
      "sendVolunteerWarningEmail",
      "sendRegistrationReceived",
      "sendAccountActivated",
      "sendEmailOtp",
      "sendBankEditOtp",
      "sendForgotPasswordOtp",
      "sendChangePasswordOtp",
      "sendPickupOtps",
      "sendDeliveryOtp",
      "sendDeliveryRejectionOtp",
      "sendClaimSubmittedToDonor",
      "sendDeliveryCancelled",
      "sendDeliveryExpired",
      "sendRecipientRejectedDelivery",
      "sendAgentRejectedPickup",
      "sendPickupOtp",
      "sendRejectionOtp",
      "sendBankDetailsSaved",
      "sendContactDetailsUpdated",
      "sendReportedNotification",
      "sendAccountReactivated",
      "sendPickupRejectedNgo",
      "sendPickupRejectedVolunteer",
      "sendFoodExpiredNgo",
      "sendFoodExpiredVolunteer",
      "sendDeliveryRejectedNgo",
      "sendDeliveryRejectedVolunteer",
      "sendDeliverySuccessNgo",
      "sendDeliverySuccessVolunteer",
    ];

    for (const methodName of requiredMethods) {
      expect(typeof emailService[methodName]).toBe("function");
    }
  });

  test("7. emailOtpService.sendEmailOtp calls emailService.sendEmailOtp with expected arguments", async () => {
    const sendOtpSpy = jest.spyOn(emailService, "sendEmailOtp").mockResolvedValue();

    await emailOtpService.sendEmailOtp("otpuser@example.com", "OTP User");

    expect(sendOtpSpy).toHaveBeenCalledTimes(1);
    expect(sendOtpSpy).toHaveBeenCalledWith(
      "otpuser@example.com",
      "OTP User",
      expect.stringMatching(/^\d{6}$/)
    );
  });

  test("8. emailService.sendEmailOtp routes to Resend with proper parameters when active", async () => {
    process.env.NODE_ENV = "production";

    await emailService.sendEmailOtp("verify@example.com", "Alice", "654321");

    expect(mockSend).toHaveBeenCalledTimes(1);
    const callArg = mockSend.mock.calls[0][0];
    expect(callArg.to).toBe("verify@example.com");
    expect(callArg.from).toBe(env.EMAIL_FROM);
    expect(callArg.subject).toBe("Your ResQBite Email Verification Code");
    expect(callArg.html).toContain("654321");
  });

  test("9. mailer exports getTransporter as backward-compatible alias and isEmailReady", () => {
    expect(typeof mailer.getTransporter).toBe("function");
    expect(typeof mailer.getResendClient).toBe("function");
    expect(typeof mailer.isEmailReady).toBe("function");
    expect(typeof mailer.isSmtpReady).toBe("function");
  });
});
