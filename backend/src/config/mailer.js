import nodemailer from "nodemailer";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

let transporter = null;
let smtpAvailable = false;

export const getTransporter = () => {
  if (transporter) return transporter;

  // If no SMTP credentials configured, skip entirely
  if (!env.SMTP_USER || !env.SMTP_PASS) {
    logger.warn("[SMTP] No credentials configured — emails will be logged only.");
    return null;
  }

  transporter = nodemailer.createTransport({
    host:   env.SMTP_HOST,
    port:   env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    pool:           true,
    maxConnections: 3,
    maxMessages:    100,
    // Increase timeouts for slow SMTP servers
    connectionTimeout: 10000,
    greetingTimeout:   10000,
    socketTimeout:     15000,
  });

  // Verify connection — non-blocking, just logs result
  if (!env.isTest()) {
    transporter.verify((error) => {
      if (error) {
        smtpAvailable = false;
        logger.warn(`[SMTP] Connection failed: ${error.message}`);
        logger.warn("[SMTP] Emails will be logged to console instead of sent.");
        logger.warn("[SMTP] Fix: Ensure Gmail 2FA is ON and you are using an App Password.");
        logger.warn("[SMTP] Get App Password: Google Account → Security → App Passwords");
      } else {
        smtpAvailable = true;
        logger.info("[SMTP] ✅ Connected and ready to send emails.");
      }
    });
  }

  return transporter;
};

export const isSmtpReady = () => smtpAvailable;
