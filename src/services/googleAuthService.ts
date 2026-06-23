// Google Authentication Service
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, query, collection, where, getDocs } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { sendOTPToEmail } from "./otpService";
import { getNextId } from "./counterService";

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

    // First, check if an account with this email already exists (admin/librarian)
    const emailQuery = query(collection(db, "users"), where("email", "==", firebaseUser.email));
    const emailSnapshot = await getDocs(emailQuery);
    
    if (!emailSnapshot.empty) {
      // Account with this email exists - link Google auth to it
      const existingDoc = emailSnapshot.docs[0];
      const existingData = existingDoc.data();
      const existingId = existingDoc.id;
      
      console.log("✅ Linking Google auth to existing account:", firebaseUser.email);
      
      // Update the existing account with Google info
      await setDoc(doc(db, "users", existingId), {
        ...existingData,
        firebaseUid: firebaseUser.uid, // Link Firebase UID
        photoURL: firebaseUser.photoURL || existingData.photoURL || "",
        lastLogin: serverTimestamp(),
      }, { merge: true });
      
      return {
        success: true,
        user: {
          uid: existingId,
          firebaseUid: firebaseUser.uid,
          email: existingData.email,
          displayName: existingData.displayName,
          role: existingData.role, // Keep existing role (admin/librarian)
          status: existingData.status,
          photoURL: firebaseUser.photoURL || existingData.photoURL || "",
        },
        isNewUser: false,
      };
    }

    // Check if user exists by firebaseUid (already used Google before)
    const usersRef = collection(db, "users");
    const q = query(usersRef, where("firebaseUid", "==", firebaseUser.uid));
    const querySnapshot = await getDocs(q);

    const isNewUser = querySnapshot.empty;

    if (isNewUser) {
      // Generate counter-based member ID (only for students)
      const memberId = await getNextId("members");
      console.log("Generated member ID for Google user:", memberId);

      // New user - create profile with counter-based ID
      const userData = {
        firebaseUid: firebaseUser.uid, // Store Firebase UID for auth lookup
        email: firebaseUser.email || "",
        displayName: firebaseUser.displayName || "",
        role: "student", // Google signup is only for students/members
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
        mfaEnabled: true,
        status: "active",
        photoURL: firebaseUser.photoURL || "",
      };

      await setDoc(doc(db, "users", memberId), userData);

      console.log("✅ New user account created:", firebaseUser.email);

      return {
        success: true,
        user: {
          uid: memberId, // Use counter-based ID
          firebaseUid: firebaseUser.uid,
          ...userData,
        },
        isNewUser: true,
      };
    } else {
      // Existing user - get profile
      const userDoc = querySnapshot.docs[0];
      const userData = userDoc.data();
      const memberId = userDoc.id;

      // Update last login
      await setDoc(doc(db, "users", memberId), {
        ...userData,
        lastLogin: serverTimestamp(),
      }, { merge: true });

      console.log("✅ Existing user logged in:", firebaseUser.email);

      return {
        success: true,
        user: {
          uid: memberId, // Use counter-based ID
          firebaseUid: firebaseUser.uid,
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
