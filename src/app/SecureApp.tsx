import { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";
import { User } from "../types";
import { getCurrentUserProfile, signOutUser, onUserActivity } from "../services/authService";
import { LoginForm } from "../components/auth/LoginForm";
import App from "./App";
import SignupPage from "../pages/SignupPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import SetupAccountPage from "../pages/SetupAccountPage";
import InitializeCountersPage from "../pages/InitializeCountersPage";
import { Clock } from "lucide-react";

export default function SecureApp() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  // Track if OTP is verified - persist across refreshes
  const [otpVerified, setOtpVerified] = useState(() => {
    return sessionStorage.getItem('otpVerified') === 'true';
  });

  // Check for special routes first (before auth check)
  if (window.location.pathname === '/signup') {
    return <SignupPage />;
  }
  
  if (window.location.pathname === '/forgot-password') {
    return <ForgotPasswordPage />;
  }
  
  if (window.location.pathname === '/setup-account') {
    return <SetupAccountPage />;
  }
  
  if (window.location.pathname === '/initialize-counters') {
    return <InitializeCountersPage />;
  }

  // Check authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && otpVerified) {
        // Only set user if OTP has been verified
        const profile = await getCurrentUserProfile();
        setUser(profile);
      } else if (!firebaseUser) {
        // User signed out
        setUser(null);
        setOtpVerified(false);
      }
      // If firebaseUser exists but otpVerified is false, stay on LoginForm
      setLoading(false);
    });

    return () => unsubscribe();
  }, [otpVerified]);

  // Track user activity for session timeout
  useEffect(() => {
    if (!user) return;

    const handleActivity = () => {
      onUserActivity(handleSessionTimeout);
    };

    // Listen for user activity
    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    events.forEach((event) => window.addEventListener(event, handleActivity));

    return () => {
      events.forEach((event) => window.removeEventListener(event, handleActivity));
    };
  }, [user]);

  const handleSessionTimeout = () => {
    setSessionExpired(true);
    handleLogout();
  };

  const handleLoginSuccess = (loggedInUser: User) => {
    console.log("🎉 SecureApp: handleLoginSuccess called with user:", loggedInUser.email);
    setOtpVerified(true); // Mark OTP as verified
    sessionStorage.setItem('otpVerified', 'true'); // Persist to session storage
    setUser(loggedInUser);
    setSessionExpired(false);
    console.log("🎉 SecureApp: User state updated, should show App now");
  };

  const handleLogout = async () => {
    try {
      await signOutUser();
      sessionStorage.removeItem('otpVerified'); // Clear OTP verified flag
      setOtpVerified(false);
      setUser(null);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  // Show session expired message
  if (sessionExpired && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full">
          <div className="bg-card border border-border rounded-lg shadow-lg p-8 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10 mb-4">
              <Clock size={32} className="text-destructive" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>
              Session Expired
            </h2>
            <p className="text-muted-foreground mb-6">
              Your session has timed out due to inactivity. Please sign in again to continue.
            </p>
            <button
              onClick={() => setSessionExpired(false)}
              className="w-full py-2.5 bg-primary text-primary-foreground rounded font-medium text-sm hover:opacity-90 transition-opacity"
            >
              Sign In Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show authentication forms
  if (!user) {
    return (
      <LoginForm
        onSuccess={handleLoginSuccess}
        onSessionTimeout={handleSessionTimeout}
      />
    );
  }

  // Show main app with user context
  return <App currentUser={user} />;
}
