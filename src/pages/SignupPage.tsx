// Signup Page - Member Registration with OTP Verification
import { useState, useEffect } from "react";
import { BookOpen, Mail, Lock, User, Phone, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { sendOTPToEmail, verifyOTP } from "../services/otpService";
import { signInWithGoogle } from "../services/googleAuthService";
import { getNextId } from "../services/counterService";

const inputCls = "w-full px-3 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground";

export default function SignupPage() {
  const [step, setStep] = useState<"form" | "otp" | "success">("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [pendingUserId, setPendingUserId] = useState("");

  // Countdown timer
  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  const validateForm = (): boolean => {
    if (!name.trim()) {
      setError("Please enter your full name");
      return false;
    }

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address");
      return false;
    }

    if (password.length < 12) {
      setError("Password must be at least 12 characters");
      return false;
    }

    if (!/[A-Z]/.test(password)) {
      setError("Password must contain at least one uppercase letter");
      return false;
    }

    if (!/[a-z]/.test(password)) {
      setError("Password must contain at least one lowercase letter");
      return false;
    }

    if (!/[0-9]/.test(password)) {
      setError("Password must contain at least one number");
      return false;
    }

    if (!/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password)) {
      setError("Password must contain at least one special character");
      return false;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return false;
    }

    return true;
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      // Create Firebase Auth account
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // Generate counter-based member ID (only for students/members)
      const memberId = await getNextId("members");

      // Create Firestore user profile with counter-based ID
      await setDoc(doc(db, "users", memberId), {
        firebaseUid: firebaseUser.uid, // Store Firebase UID for auth lookup
        email: email.toLowerCase(),
        displayName: name.trim(),
        phone: phone.trim() || "",
        role: "student", // Signup is only for students/members
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
        mfaEnabled: true,
        status: "active",
      });

      setPendingUserId(memberId);

      // Send OTP for verification
      const otpResult = await sendOTPToEmail(email);
      if (otpResult.success) {
        setStep("otp");
        setResendCountdown(30);
      } else {
        setError(otpResult.message);
      }
    } catch (err: any) {
      if (err.code === "auth/email-already-in-use") {
        setError("Email already registered. Please sign in instead.");
      } else if (err.code === "auth/weak-password") {
        setError("Password is too weak. Use at least 6 characters.");
      } else {
        setError(err.message || "Failed to create account. Please try again.");
      }
    }

    setLoading(false);
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError("");
    setOtpLoading(true);

    try {
      const result = await verifyOTP(email, otpCode);
      
      if (result.valid) {
        setStep("success");
        setTimeout(() => {
          window.location.href = '/';
        }, 3000);
      } else {
        setOtpError(result.message);
      }
    } catch (err: any) {
      setOtpError("Failed to verify code. Please try again.");
    }

    setOtpLoading(false);
  };

  const handleResendOTP = async () => {
    if (resendCountdown > 0) return;
    
    setOtpError("");
    setOtpLoading(true);
    
    try {
      const result = await sendOTPToEmail(email);
      if (result.success) {
        setResendCountdown(30);
        setOtpError("✓ New code sent to your email!");
        setTimeout(() => setOtpError(""), 3000);
      } else {
        setOtpError(result.message);
      }
    } catch (err: any) {
      setOtpError("Failed to resend code. Please try again.");
    }
    
    setOtpLoading(false);
  };

  const handleGoogleSignup = async () => {
    setError("");
    setGoogleLoading(true);

    try {
      const result = await signInWithGoogle();

      if (!result.success) {
        setError(result.message || "Google sign-up failed");
        setGoogleLoading(false);
        return;
      }

      // Redirect to setup account page to set password
      window.location.href = '/setup-account';
    } catch (err: any) {
      setError("Google sign-up failed. Please try again.");
    }

    setGoogleLoading(false);
  };

  // Success screen
  if (step === "success") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-green-600 flex items-center justify-center mb-4 shadow-lg">
              <CheckCircle2 size={26} className="text-white" />
            </div>
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Welcome to Athenaeum!</h1>
            <p className="text-sm text-muted-foreground text-center">Your account has been created successfully.</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6 text-center">
            <p className="text-sm text-muted-foreground mb-4">
              Redirecting you to login page...
            </p>
            <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
              <div className="h-full bg-primary animate-pulse" style={{ width: "100%" }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // OTP verification screen
  if (step === "otp") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
              <Mail size={26} className="text-primary-foreground" />
            </div>
            <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Verify your email</h1>
            <p className="text-sm text-muted-foreground mt-2 text-center">
              We've sent a 6-digit code to<br />
              <span className="font-semibold text-foreground">{email}</span>
            </p>
          </div>
          <form onSubmit={handleVerifyOTP} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Verification Code</label>
              <input
                className={`${inputCls} text-center text-xl tracking-[0.5em] font-mono`}
                placeholder="000000"
                value={otpCode}
                onChange={e => { 
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6)); 
                  setOtpError(""); 
                }}
                maxLength={6}
                autoFocus
                disabled={otpLoading}
              />
            </div>
            {otpError && (
              <p className={`text-xs font-mono leading-relaxed ${otpError.startsWith('✓') ? 'text-green-600' : 'text-destructive'}`}>
                {otpError}
              </p>
            )}
            <button 
              type="submit" 
              disabled={otpCode.length !== 6 || otpLoading}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
              {otpLoading ? "Verifying..." : "Verify & Complete Signup"}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button 
                type="button" 
                onClick={() => window.location.href = '/'}
                className="text-muted-foreground hover:text-foreground transition-colors">
                ← Back to login
              </button>
              <button 
                type="button" 
                onClick={handleResendOTP}
                disabled={resendCountdown > 0 || otpLoading}
                className="text-primary hover:opacity-80 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed">
                {resendCountdown > 0 ? `Resend (${resendCountdown}s)` : "Resend code"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Signup form
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-4xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Athenaeum</h1>
          <p className="text-sm text-muted-foreground mt-1">Create your library account</p>
        </div>

        <form onSubmit={handleSignup} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</label>
            <div className="relative">
              <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input 
                className={`${inputCls} pl-10`}
                type="text"
                placeholder="John Doe" 
                value={name} 
                onChange={e => { setName(e.target.value); setError(""); }} 
                disabled={loading}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email Address</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input 
                className={`${inputCls} pl-10`}
                type="email"
                placeholder="your@email.com" 
                value={email} 
                onChange={e => { setEmail(e.target.value); setError(""); }} 
                autoComplete="email"
                disabled={loading}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Phone (Optional)</label>
            <div className="relative">
              <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input 
                className={`${inputCls} pl-10`}
                type="tel"
                placeholder="+1 234 567 8900" 
                value={phone} 
                onChange={e => { setPhone(e.target.value); setError(""); }} 
                disabled={loading}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input 
                className={`${inputCls} pl-10 pr-10 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden`}
                type={showPassword ? "text" : "password"}
                placeholder="••••••••" 
                value={password} 
                onChange={e => { setPassword(e.target.value); setError(""); }} 
                autoComplete="new-password"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {password && (
              <div className="text-xs space-y-1 mt-1">
                <p className={password.length >= 12 ? "text-green-600" : "text-muted-foreground"}>
                  {password.length >= 12 ? "✓" : "○"} At least 12 characters
                </p>
                <p className={/[A-Z]/.test(password) ? "text-green-600" : "text-muted-foreground"}>
                  {/[A-Z]/.test(password) ? "✓" : "○"} One uppercase letter
                </p>
                <p className={/[a-z]/.test(password) ? "text-green-600" : "text-muted-foreground"}>
                  {/[a-z]/.test(password) ? "✓" : "○"} One lowercase letter
                </p>
                <p className={/[0-9]/.test(password) ? "text-green-600" : "text-muted-foreground"}>
                  {/[0-9]/.test(password) ? "✓" : "○"} One number
                </p>
                <p className={/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password) ? "text-green-600" : "text-muted-foreground"}>
                  {/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password) ? "✓" : "○"} One special character (!@#$%...)
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Confirm Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input 
                className={`${inputCls} pl-10 pr-10 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden`}
                type={showConfirm ? "text" : "password"}
                placeholder="••••••••" 
                value={confirmPassword} 
                onChange={e => { setConfirmPassword(e.target.value); setError(""); }} 
                autoComplete="new-password"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-destructive font-mono leading-relaxed">{error}</p>}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
            {loading ? "Creating Account..." : "Create Account"}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 border-t border-border"></div>
          <span className="text-xs text-muted-foreground">OR</span>
          <div className="flex-1 border-t border-border"></div>
        </div>

        {/* Google Sign-Up */}
        <button
          onClick={handleGoogleSignup}
          disabled={googleLoading || loading}
          className="w-full py-2.5 px-4 rounded bg-card border-2 border-border hover:bg-secondary transition-colors flex items-center justify-center gap-3 text-sm font-medium text-foreground disabled:opacity-40 disabled:cursor-not-allowed shadow-sm">
          {googleLoading ? (
            <>
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <span>Signing up...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <p className="text-center text-sm text-muted-foreground mt-6">
          Already have an account? <a href="/" className="text-foreground font-semibold hover:text-primary transition-colors">Sign in</a>
        </p>
      </div>
    </div>
  );
}
