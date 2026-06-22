// Setup Account Page - Member Password Creation
import { useState, useEffect } from "react";
import { BookOpen, Lock, Eye, EyeOff, CheckCircle2, AlertCircle } from "lucide-react";
import { verifyInvitationToken, completeMemberRegistration } from "../services/memberInvitationService";

interface Invitation {
  email: string;
  name: string;
  phone?: string;
}

export default function SetupAccountPage() {
  const [token, setToken] = useState("");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // Get token from URL
    const params = new URLSearchParams(window.location.search);
    const inviteToken = params.get('token');
    
    if (inviteToken) {
      setToken(inviteToken);
      verifyToken(inviteToken);
    } else {
      setError("No invitation token found in URL.");
      setVerifying(false);
    }
  }, []);

  const verifyToken = async (token: string) => {
    setVerifying(true);
    const result = await verifyInvitationToken(token);
    
    if (result.valid && result.invitation) {
      setInvitation({
        email: result.invitation.email,
        name: result.invitation.name,
        phone: result.invitation.phone,
      });
    } else {
      setError(result.message);
    }
    setVerifying(false);
  };

  const validatePassword = (): boolean => {
    if (!password) {
      setError("Please enter a password");
      return false;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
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
      const result = await completeMemberRegistration(token, password);
      
      if (result.success) {
        setSuccess(true);
        setTimeout(() => {
          window.location.href = '/'; // Redirect to login after 3 seconds
        }, 3000);
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError("An unexpected error occurred. Please try again.");
    }

    setLoading(false);
  };

  // Loading state
  if (verifying) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg mx-auto animate-pulse">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <p className="text-muted-foreground">Verifying invitation...</p>
        </div>
      </div>
    );
  }

  // Error state (invalid/expired token)
  if (error && !invitation) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-destructive flex items-center justify-center mb-4 shadow-lg">
              <AlertCircle size={26} className="text-destructive-foreground" />
            </div>
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Invalid Invitation</h1>
            <p className="text-sm text-muted-foreground text-center">{error}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6 text-center">
            <p className="text-sm text-muted-foreground mb-4">
              This invitation link may have expired or is invalid.
            </p>
            <button 
              onClick={() => window.location.href = '/'}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
              Go to Login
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
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Account Created!</h1>
            <p className="text-sm text-muted-foreground text-center">Your account has been successfully created.</p>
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

  // Main form
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>Welcome to Athenaeum</h1>
          <p className="text-sm text-muted-foreground text-center">Complete your account setup</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
          {/* Name (read-only) */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</label>
            <input
              type="text"
              value={invitation?.name || ""}
              disabled
              className="w-full px-3 py-2 bg-secondary text-foreground border border-border rounded-md text-sm opacity-60 cursor-not-allowed"
            />
          </div>

          {/* Email (read-only) */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email Address</label>
            <input
              type="email"
              value={invitation?.email || ""}
              disabled
              className="w-full px-3 py-2 bg-secondary text-foreground border border-border rounded-md text-sm opacity-60 cursor-not-allowed"
            />
          </div>

          <div className="border-t border-border my-2"></div>

          <p className="text-xs text-muted-foreground text-center">
            Create a password to secure your account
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
                placeholder="Enter password (min 6 characters)"
                disabled={loading}
                className="w-full pl-10 pr-10 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary"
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
                className="w-full pl-10 pr-10 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary"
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
            <p className="font-medium mb-1">Password Requirements:</p>
            <ul className="list-disc list-inside space-y-0.5">
              <li className={password.length >= 6 ? "text-green-600" : ""}>At least 6 characters</li>
              <li className={password && confirmPassword && password === confirmPassword ? "text-green-600" : ""}>Passwords match</li>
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
            {loading ? "Creating Account..." : "Create Account & Continue"}
          </button>
        </form>

        <p className="text-xs text-center text-muted-foreground mt-4">
          Already have an account? <a href="/" className="text-primary hover:underline">Sign in</a>
        </p>
      </div>
    </div>
  );
}
