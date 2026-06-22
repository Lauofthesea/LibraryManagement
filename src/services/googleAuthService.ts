// Google Authentication Service
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { sendOTPToEmail } from "./otpService";

/**
 * Sign in or sign up with Google
 * Returns user data and whether they need OTP verification
 */
export async function signInWithGoogle(): Promise<{
  success: boolean;
  user?: any;
  isNewUser: boolean;
  message?: string;
}> {
  try {
    const provider = new GoogleAuthProvider();
    
    // Force account selection every time
    provider.setCustomParameters({
      prompt: 'select_account'
    });

    // Open Google sign-in popup
    const result = await signInWithPopup(auth, provider);
    const firebaseUser = result.user;

    // Check if user profile exists in Firestore
    const userDocRef = doc(db, "users", firebaseUser.uid);
    const userDoc = await getDoc(userDocRef);

    const isNewUser = !userDoc.exists();

    if (isNewUser) {
      // New user - create profile
      const userData = {
        email: firebaseUser.email || "",
        displayName: firebaseUser.displayName || "",
        role: "student", // Members are students
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
        mfaEnabled: true,
        status: "active",
        photoURL: firebaseUser.photoURL || "",
      };

      await setDoc(userDocRef, userData);

      console.log("✅ New user account created:", firebaseUser.email);

      return {
        success: true,
        user: {
          uid: firebaseUser.uid,
          ...userData,
        },
        isNewUser: true,
      };
    } else {
      // Existing user - get profile
      const userData = userDoc.data();

      // Update last login
      await setDoc(userDocRef, {
        ...userData,
        lastLogin: serverTimestamp(),
      }, { merge: true });

      console.log("✅ Existing user logged in:", firebaseUser.email);

      return {
        success: true,
        user: {
          uid: firebaseUser.uid,
          email: userData.email,
          displayName: userData.displayName,
          role: userData.role,
          status: userData.status,
          photoURL: userData.photoURL || firebaseUser.photoURL || "",
        },
        isNewUser: false,
      };
    }
  } catch (error: any) {
    console.error("Google sign-in error:", error);

    // Handle specific errors
    if (error.code === "auth/popup-closed-by-user") {
      return {
        success: false,
        isNewUser: false,
        message: "Sign-in cancelled. Please try again.",
      };
    }

    if (error.code === "auth/popup-blocked") {
      return {
        success: false,
        isNewUser: false,
        message: "Pop-up blocked. Please allow pop-ups and try again.",
      };
    }

    return {
      success: false,
      isNewUser: false,
      message: error.message || "Failed to sign in with Google. Please try again.",
    };
  }
}

/**
 * Send OTP after Google authentication
 */
export async function sendOTPAfterGoogleAuth(email: string): Promise<{
  success: boolean;
  message: string;
}> {
  return await sendOTPToEmail(email);
}
