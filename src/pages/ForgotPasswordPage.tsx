// Forgot Password Page - Firebase Password Reset
import { useState } from "react";
import { Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebase/config";

const inputCls = "w-full px-3 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address");
      return;
    }

    setLoading(true);

    try {
      // Send Firebase password reset email
      await sendPasswordResetEmail(auth, email);
      setSuccess(true);
    } catch (error: any) {
      console.error("Password reset error:", error);
      
      if (error.code === "auth/user-not-found") {
        setError("No account found with this email address");
      } else if (error.code === "auth/invalid-email") {
        setError("Invalid email address");
      } else if (error.code === "auth/too-many-requests") {
        setError("Too many requests. Please try again later");
      } else {
        setError("Failed to send reset email. Please try again");
      }
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
              <CheckCircle2 size={32} className="text-emerald-600" />
            </div>
            <h1 className="text-3xl text-foreground text-center" style={{ fontFamily: "'Crimson Pro', serif" }}>
              Check Your Email
            </h1>
            <p className="text-sm text-muted-foreground mt-3 text-center max-w-sm">
              We've sent a password reset link to <span className="font-semibold text-foreground">{email}</span>
            </p>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
            <div className="space-y-3 text-sm text-muted-foreground">
              <p className="flex items-start gap-2">
                <span className="text-primary mt-0.5">1.</span>
                <span>Check your email inbox (and spam folder)</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="text-primary mt-0.5">2.</span>
                <span>Click the password reset link in the email</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="text-primary mt-0.5">3.</span>
                <span>Enter your new password</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="text-primary mt-0.5">4.</span>
                <span>Return here and sign in with your new password</span>
              </p>
            </div>

            <div className="pt-4 border-t border-border">
              <button
                onClick={() => window.location.href = '/'}
                className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Back to Sign In
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-muted-foreground mt-4">
            Didn't receive the email?{" "}
            <button
              onClick={() => setSuccess(false)}
              className="text-primary hover:underline"
            >
              Try again
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <Mail size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>
            Reset Password
          </h1>
          <p className="text-sm text-muted-foreground mt-2 text-center">
            Enter your email and we'll send you a link to reset your password
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Email Address
            </label>
            <input
              className={inputCls}
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              disabled={loading}
              required
              autoFocus
            />
          </div>

          {error && (
            <div className="p-3 rounded bg-destructive/10 border border-destructive/20">
              <p className="text-xs text-destructive">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !email}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? "Sending..." : "Send Reset Link"}
          </button>

          <button
            type="button"
            onClick={() => window.location.href = '/'}
            className="w-full py-2.5 rounded border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors flex items-center justify-center gap-2"
          >
            <ArrowLeft size={14} />
            Back to Sign In
          </button>
        </form>

        <div className="mt-6 p-4 bg-card/60 border border-border rounded-lg">
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground">Note:</span> The password reset link will expire in 1 hour. 
            If you don't receive the email, check your spam folder or try again.
          </p>
        </div>
      </div>
    </div>
  );
}
