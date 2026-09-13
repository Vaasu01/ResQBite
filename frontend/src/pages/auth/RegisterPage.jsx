import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { authService } from "@services/authService.js";
import { Input } from "@components/ui/Input.jsx";
import { Select } from "@components/ui/Select.jsx";
import { Button } from "@components/ui/Button.jsx";
import { Alert } from "@components/ui/Alert.jsx";
import { LocationPickerMap } from "@components/map/LocationPickerMap.jsx";
import { useState, useCallback, useRef, useEffect } from "react";
import clsx from "clsx";

// ─── Validation schema ────────────────────────────────────────────────────────
const schema = z.object({
  name:                z.string().min(2, "Name must be at least 2 characters"),
  email:               z.string().email("Enter a valid email address"),
  password:            z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword:     z.string(),
  role:                z.enum(["donor", "ngo", "volunteer"], { required_error: "Please select a role" }),
  phone:               z.string()
                        .min(10, "Enter a valid 10-digit mobile number")
                        .regex(/^\+?[\d\s\-().]{10,20}$/, "Enter a valid Indian mobile number"),
  organizationName:    z.string().optional().or(z.literal("")),
  beneficiaryCapacity: z.union([z.string(), z.number()]).optional().or(z.literal("")),
  donorType:           z.string().optional().or(z.literal("")),
  street:              z.string().optional(),
  landmark:            z.string().optional(),
  city:                z.string().optional(),
  state:               z.string().optional(),
  pincode:             z.string().optional(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
}).refine((d) => {
  if (d.role === "ngo") {
    const val = Number(d.beneficiaryCapacity);
    return !isNaN(val) && val >= 1;
  }
  return true;
}, {
  message: "Daily beneficiary capacity is required (minimum 1).",
  path: ["beneficiaryCapacity"],
});

const OTP_COOLDOWN = 60;

export default function RegisterPage() {
  const navigate = useNavigate();

  const {
    register, handleSubmit, watch, setValue, trigger, getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const role    = watch("role");
  const ngoName = watch("organizationName") || watch("name") || "NGO Distribution Site";

  const [serverError,    setServerError]    = useState("");
  const [coords,         setCoords]         = useState(null);
  const [otpStep,        setOtpStep]        = useState(false);

  // ── Mobile OTP state ──────────────────────────────────────────────────────
  const [sendingMobile,    setSendingMobile]    = useState(false);
  const [verificationId,   setVerificationId]   = useState("");
  const [mobileOtp,        setMobileOtp]        = useState("");
  const [mobileVerified,   setMobileVerified]   = useState(false);
  const [verifyingMobile,  setVerifyingMobile]  = useState(false);
  const [mobileCooldown,   setMobileCooldown]   = useState(0);
  const mobileCooldownRef  = useRef(null);
  const [mobileStatusMsg,  setMobileStatusMsg]  = useState(""); // inline feedback
  const [mobileSent,       setMobileSent]       = useState(false);
  const [mobileError,      setMobileError]      = useState("");

  // ── Email OTP state ───────────────────────────────────────────────────────
  const [sendingEmail,     setSendingEmail]     = useState(false);
  const [emailOtp,         setEmailOtp]         = useState("");
  const [emailVerified,    setEmailVerified]    = useState(false);
  const [verifyingEmail,   setVerifyingEmail]   = useState(false);
  const [emailCooldown,    setEmailCooldown]    = useState(0);
  const emailCooldownRef   = useRef(null);
  const [emailStatusMsg,   setEmailStatusMsg]   = useState(""); // inline feedback
  const [emailSent,        setEmailSent]        = useState(false);
  const [emailError,       setEmailError]       = useState("");

  const [otpError,         setOtpError]         = useState("");

  // ── Cooldown helper ───────────────────────────────────────────────────────
  const startCooldown = (setFn, ref) => {
    if (ref.current) clearInterval(ref.current);
    setFn(OTP_COOLDOWN);
    ref.current = setInterval(() => {
      setFn((prev) => {
        if (prev <= 1) { clearInterval(ref.current); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (mobileCooldownRef.current) clearInterval(mobileCooldownRef.current);
      if (emailCooldownRef.current) clearInterval(emailCooldownRef.current);
    };
  }, []);

  // ── Location picker ───────────────────────────────────────────────────────
  const handleMapLocationChange = useCallback(({ lat, lng }) => {
    setCoords({ lat, lng });
  }, []);

  // ── Step 1: Validate form → Proceed directly to OTP entry step ─────────────
  const handleProceedToOtp = async () => {
    setServerError("");
    setOtpError("");
    const valid = await trigger();
    if (!valid) return;
    setOtpStep(true);
  };

  // ── Send / Resend Mobile OTP ──────────────────────────────────────────────
  const handleSendMobile = async () => {
    if (sendingMobile || mobileCooldown > 0) return;
    const { phone } = getValues();
    setSendingMobile(true);
    setMobileError("");
    setMobileStatusMsg("");
    try {
      const res = await authService.sendOtp(phone);
      const vid = res.data?.data?.verificationId;
      if (!vid) throw new Error("No verificationId");
      setVerificationId(vid);
      setMobileSent(true);
      startCooldown(setMobileCooldown, mobileCooldownRef);
      setMobileStatusMsg(mobileSent ? "New OTP sent." : "OTP sent.");
    } catch (err) {
      setMobileError("Unable to send OTP. Try again later.");
    } finally {
      setSendingMobile(false);
    }
  };

  // ── Send / Resend Email OTP ───────────────────────────────────────────────
  const handleSendEmail = async () => {
    if (sendingEmail || emailCooldown > 0) return;
    const { email, name } = getValues();
    setSendingEmail(true);
    setEmailError("");
    setEmailStatusMsg("");
    try {
      await authService.sendEmailOtp(email, name);
      setEmailSent(true);
      startCooldown(setEmailCooldown, emailCooldownRef);
      setEmailStatusMsg(emailSent ? "New OTP sent." : "OTP sent.");
    } catch (err) {
      setEmailError("Unable to send OTP. Try again later.");
    } finally {
      setSendingEmail(false);
    }
  };

  // ── Verify mobile OTP ─────────────────────────────────────────────────────
  const handleVerifyMobile = async () => {
    setOtpError("");
    if (!mobileOtp || mobileOtp.length < 4) { setOtpError("Enter the OTP sent to your mobile."); return; }
    setVerifyingMobile(true);
    try {
      await authService.verifyOtp(verificationId, mobileOtp);
      setMobileVerified(true);
      setMobileStatusMsg("Mobile verified.");
    } catch (err) {
      setOtpError(err.response?.data?.message || "Invalid or expired mobile OTP.");
      setMobileVerified(false);
    } finally {
      setVerifyingMobile(false);
    }
  };

  // ── Verify email OTP ──────────────────────────────────────────────────────
  const handleVerifyEmail = async () => {
    setOtpError("");
    if (!emailOtp || emailOtp.length < 4) { setOtpError("Enter the OTP sent to your email."); return; }
    setVerifyingEmail(true);
    try {
      const { email } = getValues();
      await authService.verifyEmailOtp(email, emailOtp);
      setEmailVerified(true);
      setEmailStatusMsg("Email verified.");
    } catch (err) {
      setOtpError(err.response?.data?.message || "Invalid or expired email OTP.");
      setEmailVerified(false);
    } finally {
      setVerifyingEmail(false);
    }
  };

  // ── Back to details ───────────────────────────────────────────────────────
  const handleBackToDetails = () => {
    if (mobileCooldownRef.current) clearInterval(mobileCooldownRef.current);
    if (emailCooldownRef.current) clearInterval(emailCooldownRef.current);
    setMobileCooldown(0);
    setEmailCooldown(0);
    setMobileSent(false);
    setEmailSent(false);
    setOtpStep(false);
    setMobileVerified(false);
    setEmailVerified(false);
    setMobileOtp("");
    setEmailOtp("");
    setOtpError("");
    setMobileError("");
    setEmailError("");
    setVerificationId("");
  };

  // ── Final registration ────────────────────────────────────────────────────
  const onSubmit = async (data) => {
    setServerError("");
    if (!mobileVerified) { setOtpError("Please verify your mobile OTP first."); return; }
    if (!emailVerified)  { setOtpError("Please verify your email OTP first."); return; }

    const payload = {
      name: data.name, email: data.email, password: data.password,
      role: data.role, phone: data.phone,
      mobileVerified: true, emailVerified: true,
    };

    if (data.organizationName) payload.organizationName = data.organizationName;
    if (data.role === "donor" && data.donorType) payload.donorType = data.donorType;

    if (data.role === "ngo") {
      payload.beneficiaryCapacity = Number(data.beneficiaryCapacity);
      if (data.street || data.city || data.state || data.pincode) {
        payload.address = {
          street: data.street || "", landmark: data.landmark || "",
          city: data.city || "", state: data.state || "",
          pincode: data.pincode || "", country: "India",
        };
      }
      if (coords) payload.location = { type: "Point", coordinates: [coords.lng, coords.lat] };
    }

    try {
      await authService.register(payload);
      navigate("/login", { state: { registered: true } });
    } catch (err) {
      const msg  = err.response?.data?.message;
      const errs = err.response?.data?.errors;
      setServerError(Array.isArray(errs) && errs.length ? errs.join(" • ") : (msg || "Registration failed. Please try again."));
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg flex items-center justify-center p-4 py-8 transition-colors duration-200">
      <div className="w-full max-w-xl">

        <div className="text-center mb-6">
          <img src="/favicon.svg" alt="ResQBite" className="w-12 h-12 mx-auto mb-2 object-contain" />
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#173D29] dark:text-dark-text tracking-tight">Join ResQBite</h1>
          <p className="text-[#756F67] dark:text-dark-muted text-sm mt-1 font-medium">Create your account to start rescuing food</p>
        </div>

        <div className="bg-white dark:bg-dark-card rounded-2xl shadow-xs border border-[#E8E2D8] dark:border-dark-border p-4 sm:p-8">
          <h2 className="text-xl font-bold text-[#1F2420] dark:text-dark-text mb-6 tracking-tight">
            {otpStep ? "Verify your identity" : "Create an account"}
          </h2>

          {serverError && (
            <Alert type="error" message={serverError} className="mb-5" onDismiss={() => setServerError("")} />
          )}

          {/* ── STEP 1: Registration form ─────────────────────────────────── */}
          {!otpStep && (
            <form className="space-y-4" noValidate>
              <Select id="role" label="I am a" required error={errors.role?.message} {...register("role")} placeholder="Select your role...">
                <option value="donor">Food Donor (Restaurant / Hotel / Household)</option>
                <option value="ngo">Recipient / Food Bank</option>
                <option value="volunteer">Delivery Agent</option>
              </Select>

              <Input id="name" label="Full Name" required placeholder="Your name or representative name" error={errors.name?.message} {...register("name")} />
              <Input id="email" label="Email Address" type="email" required placeholder="you@example.com" error={errors.email?.message} {...register("email")} />
              <Input id="phone" label="Mobile Number" type="tel" required placeholder="9000000000" hint="OTP will be sent here" error={errors.phone?.message} {...register("phone")} />

              {role === "donor" && (
                <>
                  <Input id="organizationName" label="Organization / Business Name" placeholder="Green Leaf Restaurant" error={errors.organizationName?.message} {...register("organizationName")} />
                  <Select id="donorType" label="Donor Type" error={errors.donorType?.message} {...register("donorType")} placeholder="Select type...">
                    <option value="restaurant">Restaurant</option>
                    <option value="hotel">Hotel</option>
                    <option value="bakery">Bakery</option>
                    <option value="event_organizer">Event Organizer</option>
                    <option value="caterer">Caterer</option>
                    <option value="household">Household</option>
                    <option value="other">Other</option>
                  </Select>
                </>
              )}

              {role === "ngo" && (
                <div className="space-y-4 border-t border-b border-[#E8E2D8] dark:border-dark-border py-4 my-2">
                  <Input id="organizationName" label="Recipient / Organization Name *" required placeholder="Hope Shelter Foundation" error={errors.organizationName?.message} {...register("organizationName")} />
                  <Input id="beneficiaryCapacity" label="Daily Beneficiary Capacity *" type="number" min="1" placeholder="e.g. 50" error={errors.beneficiaryCapacity?.message} {...register("beneficiaryCapacity")} />
                  <LocationPickerMap value={coords} onChange={handleMapLocationChange} donorName={ngoName} height="250px sm:h-[280px]" />
                  <Input label="Street Address *" placeholder="Shelter #4, Kuvempunagar Main Rd" error={errors.street?.message} {...register("street")} />
                  <Input label="Landmark (Optional)" placeholder="Near Bus Stop" error={errors.landmark?.message} {...register("landmark")} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input label="City *" placeholder="Mysore" error={errors.city?.message} {...register("city")} />
                    <Input label="State *" placeholder="Karnataka" error={errors.state?.message} {...register("state")} />
                  </div>
                  <Input label="Pincode *" placeholder="570009" error={errors.pincode?.message} {...register("pincode")} />
                </div>
              )}

              <Input id="password" label="Password" type="password" required placeholder="Min. 8 characters" hint="At least 8 characters" error={errors.password?.message} {...register("password")} />
              <Input id="confirmPassword" label="Confirm Password" type="password" required placeholder="Repeat your password" error={errors.confirmPassword?.message} {...register("confirmPassword")} />

              <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl px-4 py-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-semibold">Verification required:</p>
                <p>• A 6-digit OTP will be sent to your <strong>mobile number</strong> via SMS.</p>
                <p>• A 6-digit OTP will also be sent to your <strong>email address</strong>.</p>
                <p>• Both must be verified before your account is created.</p>
              </div>

              <Button type="button" fullWidth size="lg" onClick={handleProceedToOtp}>
                Verify
              </Button>
            </form>
          )}

          {/* ── STEP 2: Both OTP boxes ────────────────────────────────────── */}
          {otpStep && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>

              {/* ── Mobile OTP ── */}
              <div className="bg-[#FAF7F2] dark:bg-dark-surface rounded-xl border border-[#E8E2D8] dark:border-dark-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">📱</span>
                    <div>
                      <p className="text-sm font-semibold text-[#1F2420] dark:text-dark-text">Mobile OTP</p>
                      <p className="text-xs text-[#756F67] dark:text-dark-muted">Sent to <strong>{getValues("phone")}</strong></p>
                    </div>
                  </div>
                  {mobileVerified && (
                    <span className="text-xs font-bold text-[#173D29] bg-[#E5ECE7] px-2.5 py-1 rounded-lg border border-[#C2D4C8]">✓ Verified</span>
                  )}
                </div>
                {!mobileVerified && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="tel" inputMode="numeric" maxLength={6}
                      placeholder="6-digit OTP" value={mobileOtp}
                      onChange={(e) => setMobileOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all font-mono tracking-widest text-center sm:text-left"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendMobile}
                        disabled={sendingMobile || mobileCooldown > 0}
                        className={clsx(
                          "flex-1 sm:flex-initial px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer text-center",
                          "border border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-card text-[#173D29] dark:text-emerald-400 hover:bg-[#F2ECE4] dark:hover:bg-dark-border/50",
                          (sendingMobile || mobileCooldown > 0) && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        {sendingMobile
                          ? (mobileSent ? "Resending…" : "Sending…")
                          : (mobileSent
                              ? (mobileCooldown > 0 ? `Resend (${mobileCooldown}s)` : "Resend")
                              : "Send")}
                      </button>
                      <button
                        type="button"
                        onClick={handleVerifyMobile}
                        disabled={verifyingMobile || !mobileOtp}
                        className="flex-1 sm:flex-initial px-4 py-2.5 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap text-center"
                      >
                        {verifyingMobile ? "Verifying…" : "Verify"}
                      </button>
                    </div>
                  </div>
                )}
                {mobileError && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium">{mobileError}</p>
                )}
                {mobileStatusMsg && !mobileVerified && (
                  <p className="text-[11px] text-[#173D29] dark:text-emerald-400 font-medium">{mobileStatusMsg}</p>
                )}
              </div>

              {/* ── Email OTP ── */}
              <div className="bg-[#FAF7F2] dark:bg-dark-surface rounded-xl border border-[#E8E2D8] dark:border-dark-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">📧</span>
                    <div>
                      <p className="text-sm font-semibold text-[#1F2420] dark:text-dark-text">Email OTP</p>
                      <p className="text-xs text-[#756F67] dark:text-dark-muted">Sent to <strong>{getValues("email")}</strong></p>
                    </div>
                  </div>
                  {emailVerified && (
                    <span className="text-xs font-bold text-[#173D29] bg-[#E5ECE7] px-2.5 py-1 rounded-lg border border-[#C2D4C8]">✓ Verified</span>
                  )}
                </div>
                {!emailVerified && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="tel" inputMode="numeric" maxLength={6}
                      placeholder="6-digit OTP" value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-[#E8E2D8] dark:border-dark-border rounded-xl bg-white dark:bg-dark-card text-[#1F2420] dark:text-dark-text focus:ring-2 focus:ring-[#173D29]/20 focus:border-[#173D29] focus:outline-none transition-all font-mono tracking-widest text-center sm:text-left"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendEmail}
                        disabled={sendingEmail || emailCooldown > 0}
                        className={clsx(
                          "flex-1 sm:flex-initial px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer text-center",
                          "border border-[#E8E2D8] dark:border-dark-border bg-white dark:bg-dark-card text-[#173D29] dark:text-emerald-400 hover:bg-[#F2ECE4] dark:hover:bg-dark-border/50",
                          (sendingEmail || emailCooldown > 0) && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        {sendingEmail
                          ? (emailSent ? "Resending…" : "Sending…")
                          : (emailSent
                              ? (emailCooldown > 0 ? `Resend (${emailCooldown}s)` : "Resend")
                              : "Send")}
                      </button>
                      <button
                        type="button"
                        onClick={handleVerifyEmail}
                        disabled={verifyingEmail || !emailOtp}
                        className="flex-1 sm:flex-initial px-4 py-2.5 text-xs font-bold bg-[#173D29] hover:bg-[#1E4631] text-white rounded-xl transition-all disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap text-center"
                      >
                        {verifyingEmail ? "Verifying…" : "Verify"}
                      </button>
                    </div>
                  </div>
                )}
                {emailError && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium">{emailError}</p>
                )}
                {emailStatusMsg && !emailVerified && (
                  <p className="text-[11px] text-[#173D29] dark:text-emerald-400 font-medium">{emailStatusMsg}</p>
                )}
              </div>

              {otpError && <Alert type="error" message={otpError} onDismiss={() => setOtpError("")} />}

              <button type="button" onClick={handleBackToDetails}
                className="w-full text-xs font-medium text-[#756F67] dark:text-dark-muted hover:text-[#1E4631] transition-colors cursor-pointer py-1">
                ← Back to edit details
              </button>

              <Button type="submit" fullWidth size="lg" loading={isSubmitting} disabled={!mobileVerified || !emailVerified || isSubmitting}>
                {isSubmitting ? "Creating Account…" : "✓ Create Account"}
              </Button>
            </form>
          )}

          <p className="text-center text-sm text-gray-500 dark:text-dark-muted mt-6">
            Already have an account?{" "}
            <Link to="/login" className="text-primary-600 dark:text-primary-400 font-medium hover:text-primary-700">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
