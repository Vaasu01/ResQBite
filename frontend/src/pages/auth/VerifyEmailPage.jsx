import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { authService } from "@services/authService.js";
import { Spinner } from "@components/ui/Spinner.jsx";
import { Button } from "@components/ui/Button.jsx";

export default function VerifyEmailPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState("verifying"); // verifying | success | error
  const [message, setMessage] = useState("");
  const [resending, setResending] = useState(false);
  const [resendEmail, setResendEmail] = useState("");
  const [resendSent, setResendSent] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("No verification token found in the link.");
      return;
    }

    authService
      .verifyEmail(token)
      .then((res) => {
        setStatus("success");
        setMessage(res.data.message || "Email verified successfully.");
        setTimeout(() => navigate("/login", { replace: true }), 4000);
      })
      .catch((err) => {
        setStatus("error");
        setMessage(
          err.response?.data?.message ||
            "This verification link is invalid or has expired."
        );
      });
  }, [token, navigate]);

  const handleResend = async () => {
    if (!resendEmail.trim()) return;
    setResending(true);
    try {
      await authService.resendVerification(resendEmail.trim().toLowerCase());
      setResendSent(true);
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          "Could not resend verification email. Try again later."
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg flex items-center justify-center p-4 sm:p-6 transition-colors duration-200">
      <div className="w-full max-w-md">
        {/* Brand Area */}
        <div className="text-center mb-8">
          <img src="/favicon.svg" alt="ResQBite" className="w-12 h-12 mx-auto mb-3 object-contain" />
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#173D29] dark:text-dark-text tracking-tight">
            ResQBite
          </h1>
          <p className="text-[#756F67] dark:text-dark-muted text-sm mt-1.5 font-medium">
            Turning Surplus into Sustenance
          </p>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-dark-card rounded-2xl shadow-xs border border-[#E8E2D8] dark:border-dark-border p-8 text-center">
          {/* Verifying state */}
          {status === "verifying" && (
            <div className="flex flex-col items-center gap-4 py-4">
              <Spinner size="lg" />
              <p className="text-[#756F67] dark:text-dark-muted text-sm font-medium">Verifying your email address…</p>
            </div>
          )}

          {/* Success state */}
          {status === "success" && (
            <div className="space-y-4 py-2">
              <div className="text-4xl">✅</div>
              <h2 className="text-xl font-bold text-[#1F2420] dark:text-dark-text">Email Verified!</h2>
              <p className="text-sm text-[#756F67] dark:text-dark-muted font-medium">{message}</p>
              <p className="text-xs text-[#756F67]">
                Redirecting to sign in in a few seconds…
              </p>
              <Link to="/login">
                <Button fullWidth className="mt-2">
                  Sign In Now
                </Button>
              </Link>
            </div>
          )}

          {/* Error state */}
          {status === "error" && (
            <div className="space-y-5">
              <div className="text-4xl">⚠️</div>
              <h2 className="text-xl font-bold text-[#1F2420] dark:text-dark-text">Verification Failed</h2>
              <p className="text-sm text-[#756F67] dark:text-dark-muted font-medium">{message}</p>

              {/* Resend form */}
              {!resendSent ? (
                <div className="text-left space-y-2 mt-4">
                  <p className="text-xs text-[#756F67] font-bold uppercase tracking-wider">
                    Resend verification email
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="flex-1 border border-[#E8E2D8] rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-[#173D29]"
                    />
                    <Button size="sm" onClick={handleResend} loading={resending}>
                      Send
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="bg-[#E5ECE7] border border-[#C2D4C8] rounded-xl p-3 text-xs sm:text-sm text-[#173D29] font-semibold">
                  Verification email sent. Please check your inbox.
                </div>
              )}

              <p className="text-center text-sm text-[#756F67] mt-6 font-medium">
                <Link to="/login" className="text-[#173D29] font-bold hover:underline transition-colors">
                  ← Back to sign in
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
