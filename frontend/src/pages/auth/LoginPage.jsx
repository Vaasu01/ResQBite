import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@contexts/AuthContext.jsx";
import { authService } from "@services/authService.js";
import { Input } from "@components/ui/Input.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Alert } from "@components/ui/Alert.jsx";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const roleRedirects = {
  admin: "/admin/dashboard",
  donor: "/donor/dashboard",
  ngo: "/ngo/dashboard",
  volunteer: "/volunteer/dashboard",
};

// These backend messages indicate an unverified email
const UNVERIFIED_PHRASES = ["verify your email", "email address"];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState("");
  const [isUnverifiedError, setIsUnverifiedError] = useState(false);
  const [resendEmail, setResendEmail] = useState("");
  const [resendSent, setResendSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendError, setResendError] = useState("");

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (data) => {
    setServerError("");
    setIsUnverifiedError(false);
    setResendSent(false);

    try {
      const user = await login(data);
      const from = location.state?.from || roleRedirects[user.role] || "/";
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err.response?.data?.message || "Login failed. Please try again.";
      const isUnverified = UNVERIFIED_PHRASES.some((p) =>
        msg.toLowerCase().includes(p)
      );
      setServerError(msg);
      setIsUnverifiedError(isUnverified);
      if (isUnverified) {
        // Pre-fill the email so the user can resend without retyping
        setResendEmail(getValues("email") || "");
      }
    }
  };

  const handleResend = async () => {
    if (!resendEmail.trim()) return;
    setResending(true);
    setResendError("");
    try {
      await authService.resendVerification(resendEmail.trim().toLowerCase());
      setResendSent(true);
    } catch (err) {
      setResendError(
        err.response?.data?.message || "Could not resend. Try again later."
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
            Welcome to ResQBite
          </h1>
          <p className="text-[#756F67] dark:text-dark-muted text-sm mt-1.5 font-medium">
            Turning Surplus into Sustenance
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white dark:bg-dark-card rounded-2xl shadow-xs border border-[#E8E2D8] dark:border-dark-border p-6 sm:p-8 md:p-10">
          <h2 className="text-lg sm:text-xl font-bold text-[#1F2420] dark:text-dark-text mb-4 sm:mb-6 tracking-tight">
            Sign in to your account
          </h2>

          {/* Registration / Password reset feedback */}
          {location.state?.registered && (
            <Alert
              type="success"
              message="Account created! Check your email for confirmation."
              className="mb-5"
            />
          )}
          {location.state?.passwordReset && (
            <Alert
              type="success"
              message="Password reset successful! Please log in."
              className="mb-5"
            />
          )}

          {/* Generic error */}
          {serverError && !isUnverifiedError && (
            <Alert
              type="error"
              message={serverError}
              className="mb-5"
              onDismiss={() => setServerError("")}
            />
          )}

          {/* Email-not-verified error with inline resend */}
          {serverError && isUnverifiedError && (
            <Alert type="warning" title="Email not verified" className="mb-5">
              <p className="mt-1">{serverError}</p>
              {!resendSent ? (
                <div className="mt-3 space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="flex-1 border border-amber-300 bg-amber-50 rounded-xl px-3.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-amber-400 text-amber-900 placeholder:text-amber-400"
                    />
                    <Button
                      size="xs"
                      variant="warning"
                      onClick={handleResend}
                      loading={resending}
                    >
                      Resend
                    </Button>
                  </div>
                  {resendError && (
                    <p className="text-xs text-red-600 font-medium">
                      {resendError}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm font-medium text-[#173D29] dark:text-emerald-400">
                  ✅ Verification email sent — check your inbox.
                </p>
              )}
            </Alert>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <Input
              id="email"
              label="Email address"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register("email")}
            />

            <div>
              <Input
                id="password"
                label="Password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                error={errors.password?.message}
                {...register("password")}
              />
              <div className="mt-2 text-right">
                <Link
                  to="/forgot-password"
                  className="text-xs text-[#173D29] dark:text-amber-400 hover:text-[#1E4631] dark:hover:text-amber-300 font-semibold transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 px-4 py-2.5 rounded-xl bg-[#173D29] text-white font-semibold text-sm sm:text-base hover:bg-[#1E4631] transition-all duration-150 shadow-xs cursor-pointer focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
            >
              {isSubmitting ? (
                <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <p className="text-center text-sm text-[#756F67] dark:text-dark-muted mt-6 font-medium">
            Don&apos;t have an account?{" "}
            <Link
              to="/register"
              className="text-[#173D29] dark:text-dark-text font-bold hover:underline transition-colors"
            >
              Register here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
