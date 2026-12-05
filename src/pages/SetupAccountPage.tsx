// Setup Account Page - Password Setup for Google Sign-Up
import { useState, useEffect } from "react";
import { BookOpen, Lock, Eye, EyeOff, CheckCircle2, AlertCircle } from "lucide-react";
import { auth } from "../firebase/config";
import { EmailAuthProvider, linkWithCredential } from "firebase/auth";
import { onAuthStateChanged } from "firebase/auth";

export default function SetupAccountPage() {
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // Check if user is signed in with Google
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUserEmail(user.email || "");
        setUserName(user.displayName || "");
        setChecking(false);
      } else {
        // No user signed in, redirect to signup
        setError("Please sign up with Google first.");
        setChecking(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const validatePassword = (): boolean => {
    if (!password) {
      setError("Please enter a password");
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!validatePassword()) {
      return;
    }

    setLoading(true);

    try {
      const user = auth.currentUser;
      if (!user || !user.email) {
        setError("No user found. Please sign up again.");
        setLoading(false);
        return;
      }

      // Link email/password credentials to the Google account
      const credential = EmailAuthProvider.credential(user.email, password);
      await linkWithCredential(user, credential);

      setSuccess(true);
      
      // Mark OTP as verified so user doesn't need to verify again
      sessionStorage.setItem('otpVerified', 'true');
      
      // Auto-login: Keep user signed in and redirect to app
      setTimeout(() => {
        window.location.href = '/'; // Redirect to root (will show App since user is authenticated)
      }, 2000);
    } catch (err: any) {
      if (err.code === "auth/provider-already-linked") {
        setError("This account already has a password. Please sign in.");
      } else if (err.code === "auth/email-already-in-use") {
        setError("Email already in use with another account.");
      } else {
        setError(err.message || "Failed to set password. Please try again.");
      }
    }

    setLoading(false);
  };

  // Loading state
  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg mx-auto animate-pulse">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Error state (not signed in)
  if (error && !userEmail) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-destructive flex items-center justify-center mb-4 shadow-lg">
              <AlertCircle size={26} className="text-destructive-foreground" />
            </div>
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Error</h1>
            <p className="text-sm text-muted-foreground text-center">{error}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6 text-center">
            <button 
              onClick={() => window.location.href = '/signup'}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
              Go to Sign Up
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Success state
  if (success) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-green-600 flex items-center justify-center mb-4 shadow-lg">
              <CheckCircle2 size={26} className="text-white" />
            </div>
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Account Setup Complete!</h1>
            <p className="text-sm text-muted-foreground text-center">Your password has been set successfully.</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6 text-center">
            <p className="text-sm text-muted-foreground mb-4">
              Welcome! Redirecting to your dashboard...
            </p>
            <p className="text-xs text-muted-foreground">You're being signed in automatically...</p>
            <div className="w-full h-2 bg-secondary rounded-full overflow-hidden mt-4">
              <div className="h-full bg-primary animate-pulse" style={{ width: "100%" }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Main form
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Setup Your Password</h1>
          <p className="text-sm text-muted-foreground text-center">Complete your account setup</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
          {/* Name (read-only) */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</label>
            <input
              type="text"
              value={userName}
              disabled
              className="w-full px-3 py-2 bg-secondary text-foreground border border-border rounded-md text-sm opacity-60 cursor-not-allowed"
            />
          </div>

          {/* Email (read-only) */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email Address</label>
            <input
              type="email"
              value={userEmail}
              disabled
              className="w-full px-3 py-2 bg-secondary text-foreground border border-border rounded-md text-sm opacity-60 cursor-not-allowed"
            />
          </div>

          <div className="border-t border-border my-2"></div>

          <p className="text-xs text-muted-foreground text-center">
            Set a password for email/password login
          </p>

          {/* Password */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(""); }}
                placeholder="Min 12 chars, A-Z, a-z, 0-9, !@#..."
                disabled={loading}
                className="w-full pl-10 pr-10 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Confirm Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setError(""); }}
                placeholder="Confirm your password"
                disabled={loading}
                className="w-full pl-10 pr-10 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Password requirements */}
          <div className="bg-secondary/50 rounded-md p-3 text-xs text-muted-foreground">
            <p className="font-medium mb-2">Password Requirements (ISO 27001):</p>
            <ul className="space-y-1">
              <li className={password.length >= 12 ? "text-green-600" : ""}>
                {password.length >= 12 ? "✓" : "○"} At least 12 characters
              </li>
              <li className={/[A-Z]/.test(password) ? "text-green-600" : ""}>
                {/[A-Z]/.test(password) ? "✓" : "○"} One uppercase letter (A-Z)
              </li>
              <li className={/[a-z]/.test(password) ? "text-green-600" : ""}>
                {/[a-z]/.test(password) ? "✓" : "○"} One lowercase letter (a-z)
              </li>
              <li className={/[0-9]/.test(password) ? "text-green-600" : ""}>
                {/[0-9]/.test(password) ? "✓" : "○"} One number (0-9)
              </li>
              <li className={/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password) ? "text-green-600" : ""}>
                {/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password) ? "✓" : "○"} One special character (!@#$%...)
              </li>
              <li className={password && confirmPassword && password === confirmPassword ? "text-green-600" : ""}>
                {password && confirmPassword && password === confirmPassword ? "✓" : "○"} Passwords match
              </li>
            </ul>
          </div>

          {/* Error message */}
          {error && (
            <div className="bg-destructive/10 border border-destructive/20 rounded-md p-3 text-xs text-destructive">
              {error}
            </div>
          )}

          {/* Submit button */}
          <button
            type="submit"
            disabled={loading || !password || !confirmPassword}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-2 disabled:opacity-40 disabled:cursor-not-allowed">
            {loading ? "Setting Password..." : "Set Password & Continue"}
          </button>
        </form>

        <p className="text-xs text-center text-muted-foreground mt-4">
          Already have a password? <a href="/" className="text-primary hover:underline">Sign in</a>
        </p>
      </div>
    </div>
  );
}
