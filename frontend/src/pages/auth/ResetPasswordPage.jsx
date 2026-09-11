import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useParams } from "react-router-dom";
import { authService } from "@services/authService.js";
import { Input } from "@components/ui/Input.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { useState } from "react";

const schema = z
  .object({
    password: z
      .string()
      .min(8, "Minimum 8 characters")
      .regex(/[A-Z]/, "Must contain an uppercase letter")
      .regex(/[a-z]/, "Must contain a lowercase letter")
      .regex(/\d/, "Must contain a number"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
  });

  const onSubmit = async ({ password }) => {
    setServerError("");
    try {
      await authService.resetPassword(token, { password, confirmPassword: password });
      navigate("/login", { state: { passwordReset: true } });
    } catch (err) {
      setServerError(err.response?.data?.message || "Reset failed. The link may have expired.");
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
        <div className="bg-white dark:bg-dark-card rounded-2xl shadow-xs border border-[#E8E2D8] dark:border-dark-border p-8 sm:p-10">
          <h2 className="text-xl font-bold text-[#1F2420] dark:text-dark-text mb-6 tracking-tight">
            Set a new password
          </h2>

          {serverError && (
            <Alert type="error" message={serverError} className="mb-5" onDismiss={() => setServerError("")} />
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              id="password"
              label="New Password"
              type="password"
              required
              placeholder="Min. 8 characters"
              error={errors.password?.message}
              {...register("password")}
            />
            <Input
              id="confirmPassword"
              label="Confirm New Password"
              type="password"
              required
              placeholder="Repeat your password"
              error={errors.confirmPassword?.message}
              {...register("confirmPassword")}
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 px-4 py-2.5 rounded-xl bg-[#173D29] text-white font-semibold text-sm sm:text-base hover:bg-[#1E4631] transition-all shadow-xs cursor-pointer focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
            >
              {isSubmitting ? "Resetting..." : "Reset Password"}
            </button>
          </form>

          <p className="text-center text-sm text-[#756F67] dark:text-dark-muted mt-6 font-medium">
            <Link to="/login" className="text-[#173D29] dark:text-dark-text font-bold hover:underline transition-colors">
              ← Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
