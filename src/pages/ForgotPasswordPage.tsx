// Forgot Password Page - Password Reset with OTP Verification
import { useState, useEffect } from "react";
import { BookOpen, Mail, Lock, Eye, EyeOff, CheckCircle2, ArrowLeft } from "lucide-react";
import { sendOTPToEmail, verifyOTP } from "../services/otpService";
import { auth } from "../firebase/config";
import { signOut, sendPasswordResetEmail } from "firebase/auth";

const inputCls = "w-full px-3 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "otp" | "password" | "success">("email");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  // Ensure user is signed out when accessing forgot password page
  useEffect(() => {
    const ensureSignedOut = async () => {
      if (auth.currentUser) {
        await signOut(auth);
        sessionStorage.removeItem('otpVerified');
      }
    };
    ensureSignedOut();
  }, []);

  // Countdown timer
  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address");
      return;
    }

    setLoading(true);

    try {
      const result = await sendOTPToEmail(email);
      
      if (result.success) {
        setStep("otp");
        setResendCountdown(30);
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError("Failed to send verification code. Please try again.");
    }

    setLoading(false);
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await verifyOTP(email, otpCode);
      
      if (result.valid) {
        setStep("password");
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError("Failed to verify code. Please try again.");
    }

    setLoading(false);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      // Since OTP is verified, send Firebase password reset email
      // This is the secure standard method
      await sendPasswordResetEmail(auth, email);
      
      setStep("success");
      setTimeout(() => {
        window.location.href = '/';
      }, 5000);
    } catch (err: any) {
      if (err.code === "auth/user-not-found") {
        setError("No account found with this email");
      } else {
        setError("Failed to send reset email. Please try again.");
      }
    }

    setLoading(false);
  };

  const handleResendOTP = async () => {
    if (resendCountdown > 0) return;
    
    setError("");
    setLoading(true);
    
    try {
      const result = await sendOTPToEmail(email);
      if (result.success) {
        setResendCountdown(30);
        setError("✓ New code sent to your email!");
        setTimeout(() => setError(""), 3000);
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError("Failed to resend code. Please try again.");
    }
    
    setLoading(false);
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
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Check Your Email</h1>
            <p className="text-sm text-muted-foreground text-center">We've sent a password reset link to your email.</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex flex-col gap-4 text-center">
              <div className="p-4 bg-secondary/50 rounded-lg">
                <Mail size={32} className="mx-auto text-primary mb-2" />
                <p className="text-sm text-foreground font-medium mb-1">Email sent to:</p>
                <p className="text-sm text-primary font-semibold">{email}</p>
              </div>
              <div className="text-xs text-muted-foreground text-left space-y-2">
                <p>✓ Click the link in the email</p>
                <p>✓ Enter your new password</p>
                <p>✓ Log in with your new password</p>
              </div>
              <p className="text-xs text-muted-foreground">
                Redirecting to login in 5 seconds...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // New password screen
  if (step === "password") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
              <Lock size={26} className="text-primary-foreground" />
            </div>
            <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Reset Password</h1>
            <p className="text-sm text-muted-foreground mt-2 text-center">Enter your new password</p>
          </div>

          <form onSubmit={handleResetPassword} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">New Password</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input 
                  className={`${inputCls} pl-10 pr-10`}
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter new password" 
                  value={newPassword} 
                  onChange={e => { setNewPassword(e.target.value); setError(""); }} 
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Confirm Password</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input 
                  className={`${inputCls} pl-10 pr-10`}
                  type={showConfirm ? "text" : "password"}
                  placeholder="Confirm new password" 
                  value={confirmPassword} 
                  onChange={e => { setConfirmPassword(e.target.value); setError(""); }} 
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

            <div className="bg-secondary/50 rounded-md p-3 text-xs text-muted-foreground">
              <p className="font-medium mb-1">Password Requirements:</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li className={newPassword.length >= 6 ? "text-green-600" : ""}>At least 6 characters</li>
                <li className={newPassword && confirmPassword && newPassword === confirmPassword ? "text-green-600" : ""}>Passwords match</li>
              </ul>
            </div>

            {error && <p className="text-xs text-destructive font-mono leading-relaxed">{error}</p>}

            <button 
              type="submit" 
              disabled={loading || !newPassword || !confirmPassword}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
              {loading ? "Resetting..." : "Reset Password"}
            </button>

            <button 
              type="button" 
              onClick={() => window.location.href = '/'}
              className="text-xs text-center text-muted-foreground hover:text-foreground transition-colors">
              ← Back to login
            </button>
          </form>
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
            <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Check your email</h1>
            <p className="text-sm text-muted-foreground mt-2 text-center">
              We've sent a verification code to<br />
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
                  setError(""); 
                }}
                maxLength={6}
                autoFocus
                disabled={loading}
              />
            </div>

            {error && (
              <p className={`text-xs font-mono leading-relaxed ${error.startsWith('✓') ? 'text-green-600' : 'text-destructive'}`}>
                {error}
              </p>
            )}

            <button 
              type="submit" 
              disabled={otpCode.length !== 6 || loading}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
              {loading ? "Verifying..." : "Verify Code"}
            </button>

            <div className="flex items-center justify-between text-xs">
              <button 
                type="button" 
                onClick={() => setStep("email")}
                className="text-muted-foreground hover:text-foreground transition-colors">
                ← Change email
              </button>
              <button 
                type="button" 
                onClick={handleResendOTP}
                disabled={resendCountdown > 0 || loading}
                className="text-primary hover:opacity-80 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed">
                {resendCountdown > 0 ? `Resend (${resendCountdown}s)` : "Resend code"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Email input screen
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Forgot Password?</h1>
          <p className="text-sm text-muted-foreground mt-2 text-center">
            Enter your email to receive a verification code
          </p>
        </div>

        <form onSubmit={handleSendOTP} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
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
                autoFocus
                disabled={loading}
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive font-mono leading-relaxed">{error}</p>}

          <button 
            type="submit" 
            disabled={loading || !email}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
            {loading ? "Sending..." : "Send Verification Code"}
          </button>

          <button 
            type="button" 
            onClick={() => window.location.href = '/'}
            className="flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft size={12} />
            <span>Back to login</span>
          </button>
        </form>
      </div>
    </div>
  );
}
