import { useState } from "react";
import { useAuth } from "@contexts/AuthContext.jsx";
import { ExclamationTriangleIcon, XMarkIcon } from "@heroicons/react/20/solid";
import clsx from "clsx";

/**
 * Shown inside the app shell when the signed-in user has not yet verified
 * their email address. Lets them request a new link without leaving the page.
 */
export const EmailVerificationBanner = () => {
  const { user, isEmailVerified, resendVerification } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Hide if verified, dismissed, or no user
  if (!user || isEmailVerified || dismissed) return null;

  const handleResend = async () => {
    setSending(true);
    setFeedback(null);
    try {
      await resendVerification();
      setFeedback({ type: "success", text: "Verification email sent." });
    } catch (_) {
      setFeedback({ type: "error", text: "Could not send. Try again." });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-[#FFF8E8] dark:bg-dark-surface border-b border-[#E8D8B5] dark:border-dark-border transition-colors">
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center gap-3 flex-wrap">
        <ExclamationTriangleIcon className="w-4 h-4 text-[#A98245] flex-shrink-0" />
        <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted flex-1 min-w-0 font-medium">
          <strong className="font-bold text-[#1F2420] dark:text-dark-text">Email not verified.</strong>{" "}
          Check your inbox for a verification link, or{" "}
          <button
            onClick={handleResend}
            disabled={sending}
            className="underline font-bold text-[#1E4631] hover:text-[#173D29] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {sending ? "Sending…" : "resend it"}
          </button>
          .
          {feedback && (
            <span
              className={clsx(
                "ml-2 font-semibold text-xs",
                feedback.type === "success"
                  ? "text-[#173D29] dark:text-emerald-400"
                  : "text-red-600 dark:text-red-400"
              )}
            >
              {feedback.text}
            </span>
          )}
        </p>
        <button
          onClick={() => setDismissed(true)}
          className="flex-shrink-0 p-1 rounded text-[#A98245] hover:text-[#1F2420] dark:hover:text-dark-text transition-colors cursor-pointer"
          aria-label="Dismiss"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
