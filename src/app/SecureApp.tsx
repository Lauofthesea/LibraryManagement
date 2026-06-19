import { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";
import { User } from "../types";
import { getCurrentUserProfile, signOutUser, onUserActivity } from "../services/authService";
import { LoginForm } from "../components/auth/LoginForm";
import App from "./App";
import { Clock } from "lucide-react";

export default function SecureApp() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Check authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const profile = await getCurrentUserProfile();
        setUser(profile);
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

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
    setUser(loggedInUser);
    setSessionExpired(false);
  };

  const handleLogout = async () => {
    try {
      await signOutUser();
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
