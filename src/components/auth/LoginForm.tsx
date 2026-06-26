import { useState, useEffect } from "react";
import { BookOpen, AlertCircle, Loader2, Mail, Info, Clock, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import { signIn } from "../../services/authService";
import { signInWithGoogle } from "../../services/googleAuthService";
import { sendOTPToEmail, verifyOTP, resendOTP } from "../../services/otpService";
import { User } from "../../types";

interface LoginFormProps {
  onSuccess: (user: User) => void;
  onSessionTimeout: () => void;
}

// Field component
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

const inputCls = "w-full px-3 py-2 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition";

export function LoginForm({ onSuccess, onSessionTimeout }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [successMessage, setSuccessMessage] = useState("");

  // Check for librarian creation success message on mount
  useEffect(() => {
    const librarianCreated = sessionStorage.getItem('librarianCreated');
    if (librarianCreated) {
      try {
        const data = JSON.parse(librarianCreated);
        // Show message for 30 seconds or if timestamp is less than 1 minute old
        if (Date.now() - data.timestamp < 60000) {
          setSuccessMessage(
            `Librarian account created successfully.\n\n` +
            `Email: ${data.email}\n` +
            `Name: ${data.name}\n\n` +
            `You were signed out. Please sign back in to continue.`
          );
          // Clear after showing
          setTimeout(() => {
            sessionStorage.removeItem('librarianCreated');
          }, 30000);
        } else {
          sessionStorage.removeItem('librarianCreated');
        }
      } catch (e) {
        sessionStorage.removeItem('librarianCreated');
      }
    }
  }, []);

  const reset = () => {
    setEmail("");
    setPassword("");
    setError("");
    setStep("credentials");
    setOtpCode("");
    setOtpError("");
    setLoading(false);
    setOtpLoading(false);
    setPendingUser(null);
    setResendCountdown(0);
    setGoogleLoading(false);
  };

  // Countdown timer for resend button
  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  const handleGoogleSignIn = async () => {
    setError("");
    setGoogleLoading(true);

    try {
      const result = await signInWithGoogle();

      if (!result.success) {
        setError(result.message || "Google sign-in failed");
        setGoogleLoading(false);
        return;
      }

      const userProfile = result.user;

      // Set email for OTP and store user
      setEmail(userProfile.email);
      setPendingUser(userProfile);

      // DON'T sign out - keep Firebase session active
      // Just require OTP verification before allowing app access

      // Send OTP
      const otpResult = await sendOTPToEmail(userProfile.email);
      if (otpResult.success) {
        setStep("otp");
        setResendCountdown(30);
      } else {
        setError(otpResult.message);
      }
      setGoogleLoading(false);
    } catch (err: any) {
      setError("Google sign-in failed. Please try again.");
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // Verify credentials and sign in to Firebase
      const result = await signIn(email, password, onSessionTimeout);
      
      // Store user data and auth method
      setPendingUser(result.user);
      
      // Don't sign out - keep Firebase session
      // Just require OTP before allowing app access
      
      // Send OTP
      const otpResult = await sendOTPToEmail(email);
      if (otpResult.success) {
        setStep("otp");
        setResendCountdown(30);
      } else {
        setError(otpResult.message);
      }
      setLoading(false);
    } catch (err: any) {
      setError(err.message || "Failed to sign in");
      setLoading(false);
    }
  };

  const handleOTPSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError("");
    setOtpLoading(true);

    try {
      const result = await verifyOTP(email, otpCode);
      
      if (result.valid && pendingUser) {
        // OTP verified! User is already signed in to Firebase
        // Just complete the login by calling onSuccess
        onSuccess(pendingUser);
      } else {
        setOtpError(result.message);
        setOtpLoading(false);
      }
    } catch (err: any) {
      setOtpError("Failed to verify code. Please try again.");
      setOtpLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (resendCountdown > 0) return;
    
    setOtpError("");
    setOtpLoading(true);
    
    try {
      const result = await resendOTP(email);
      if (result.success) {
        setOtpError("");
        setOtpCode("");
        setResendCountdown(30);
        setOtpError("✓ New code sent to your email!");
        setTimeout(() => setOtpError(""), 3000);
      } else {
        setOtpError(result.message);
      }
    } catch (err: any) {
      setOtpError("Failed to resend code. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  // OTP Verification Step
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
              We've sent a 6-digit verification code to<br />
              <span className="font-semibold text-foreground">{email}</span>
            </p>
          </div>
          <form onSubmit={handleOTPSubmit} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
            <Field label="Verification Code">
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
            </Field>
            {otpError && (
              <p className={`text-xs font-mono leading-relaxed ${otpError.startsWith('✓') ? 'text-green-600' : 'text-destructive'}`}>
                {otpError}
              </p>
            )}
            <button 
              type="submit" 
              disabled={otpCode.length !== 6 || otpLoading}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
              {otpLoading ? "Verifying..." : "Verify & Sign In"}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button 
                type="button" 
                onClick={reset} 
                className="text-muted-foreground hover:text-foreground transition-colors">
                ← Back to sign in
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
          <div className="mt-4 p-3 bg-card/60 border border-border rounded-lg text-xs text-muted-foreground space-y-2">
            <p className="flex items-center gap-2">
              <Info size={14} className="text-primary" />
              <span>Check your email inbox and spam folder</span>
            </p>
            <p className="flex items-center gap-2">
              <Clock size={14} className="text-primary" />
              <span>Code expires in 10 minutes</span>
            </p>
            
          </div>
        </div>
      </div>
    );
  }

  // Credentials Step
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-4xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Athenaeum</h1>
          <p className="text-sm text-muted-foreground mt-1">Library Management System</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
          {/* Success message for librarian creation */}
          {successMessage && (
            <div className="flex items-start gap-2 p-4 rounded bg-green-50 border border-green-200">
              <CheckCircle2 size={16} className="text-green-600 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-xs text-green-800 whitespace-pre-line">{successMessage}</p>
                <button 
                  type="button"
                  onClick={() => setSuccessMessage("")}
                  className="text-xs text-green-600 hover:text-green-700 mt-2 underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          
          <Field label="Email Address">
            <input
              className={inputCls}
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(""); }}
              autoComplete="email"
              disabled={loading || googleLoading}
              required
            />
          </Field>
          <Field label="Password">
            <div className="relative">
              <input
                className={`${inputCls} [&::-ms-reveal]:hidden [&::-ms-clear]:hidden`}
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(""); }}
                autoComplete="current-password"
                disabled={loading || googleLoading}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                disabled={loading || googleLoading}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>

          {/* Forgot password link */}
          <div className="flex justify-end -mt-2">
            <button 
              type="button"
              onClick={() => window.location.href = '/forgot-password'}
              className="text-xs text-primary hover:underline"
              disabled={loading || googleLoading}
            >
              Forgot password?
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
              <AlertCircle size={14} className="text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive">{error}</p>
            </div>
          )}
          <button
            type="submit"
            disabled={loading || googleLoading || !email || !password}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Signing in...
              </>
            ) : (
              "Continue →"
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 border-t border-border"></div>
          <span className="text-xs text-muted-foreground">OR</span>
          <div className="flex-1 border-t border-border"></div>
        </div>

        {/* Google Sign-In Button */}
        <button
          onClick={handleGoogleSignIn}
          disabled={googleLoading || loading}
          className="w-full py-2.5 px-4 rounded bg-card border-2 border-border hover:bg-secondary transition-colors flex items-center justify-center gap-3 text-sm font-medium text-foreground disabled:opacity-40 disabled:cursor-not-allowed shadow-sm">
          {googleLoading ? (
            <>
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <span>Signing in...</span>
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

        {/* Sign up link */}
        <div className="space-y-2 text-center text-sm text-muted-foreground mt-6">
          <p>
            Don't have an account? <button onClick={() => window.location.href = '/signup'} className="text-foreground font-semibold hover:text-primary transition-colors">Sign up</button>
          </p>
        </div>
      </div>
    </div>
  );
}
