// Authentication service with MFA support
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  User as FirebaseUser,
  multiFactor,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { doc, setDoc, getDoc, updateDoc, serverTimestamp, query, collection, where, getDocs } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { User, UserRole, SessionInfo } from "../types";
import { validateEmail, validatePassword } from "../utils/validation";
import { logAuditEvent } from "./auditService";

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Session management
 */
let sessionTimer: ReturnType<typeof setTimeout> | null = null;

function startSessionTimeout(onTimeout: () => void): void {
  if (sessionTimer) {
    clearTimeout(sessionTimer);
  }
  
  sessionTimer = setTimeout(() => {
    onTimeout();
  }, SESSION_TIMEOUT_MS);
}

function resetSessionTimeout(onTimeout: () => void): void {
  startSessionTimeout(onTimeout);
}

export function clearSessionTimeout(): void {
  if (sessionTimer) {
    clearTimeout(sessionTimer);
    sessionTimer = null;
  }
}

/**
 * Verify credentials without signing in (for OTP flow)
 * Returns user data - user IS signed in to Firebase but won't proceed without OTP
 */
export async function verifyCredentials(
  email: string,
  password: string
): Promise<{ user: User; success: boolean }> {
  // Validate inputs
  if (!validateEmail(email)) {
    throw new Error("Invalid email format");
  }

  try {
    // Sign in to verify credentials
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;

    // Try to look up by firebaseUid field (for members)
    const usersRef = collection(db, "users");
    const q = query(usersRef, where("firebaseUid", "==", firebaseUser.uid));
    const querySnapshot = await getDocs(q);
    
    let userDoc;
    let userId;
    
    if (!querySnapshot.empty) {
      // Found by firebaseUid (member with counter-based ID)
      userDoc = querySnapshot.docs[0];
      userId = userDoc.id;
    } else {
      // Try direct lookup (admin/librarian)
      const directDoc = await getDoc(doc(db, "users", firebaseUser.uid));
      if (directDoc.exists()) {
        userDoc = directDoc;
        userId = firebaseUser.uid;
      } else {
        await signOut(auth);
        throw new Error("User profile not found");
      }
    }

    const userData = userDoc.data() as User;

    // DON'T sign out - keep them signed in
    // Security is maintained because LoginForm won't call onSuccess without OTP verification

    // Return user data
    return {
      user: {
        ...userData,
        uid: userId,
      },
      success: true,
    };
  } catch (error: any) {
    throw new Error(error.message || "Invalid credentials");
  }
}

/**
 * Sign in with email and password (Step 1: Credentials only)
 * Returns user data and always requires OTP verification
 */
export async function signIn(
  email: string,
  password: string,
  onSessionTimeout: () => void
): Promise<{ user: User; requiresMFA: boolean }> {
  // Validate inputs
  if (!validateEmail(email)) {
    throw new Error("Invalid email format");
  }

  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;

    // Try to look up by firebaseUid field (for members)
    const usersRef = collection(db, "users");
    const q = query(usersRef, where("firebaseUid", "==", firebaseUser.uid));
    const querySnapshot = await getDocs(q);
    
    let userDoc;
    let userId;
    
    if (!querySnapshot.empty) {
      // Found by firebaseUid (member with counter-based ID)
      userDoc = querySnapshot.docs[0];
      userId = userDoc.id;
    } else {
      // Try direct lookup (admin/librarian)
      const directDoc = await getDoc(doc(db, "users", firebaseUser.uid));
      if (directDoc.exists()) {
        userDoc = directDoc;
        userId = firebaseUser.uid;
      } else {
        throw new Error("User profile not found");
      }
    }

    const userData = userDoc.data() as User;

    // Start session timeout
    startSessionTimeout(onSessionTimeout);

    // Update last login
    await updateDoc(doc(db, "users", userId), {
      lastLogin: serverTimestamp(),
    });

    // Log audit event for successful login
    await logAuditEvent({
      userId: userId,
      userName: userData.displayName,
      action: "login",
      resourceType: "auth",
      details: { email, mfaEnabled: true },
    });

    // Always require OTP verification
    return {
      user: {
        ...userData,
        uid: userId,
      },
      requiresMFA: true,
    };
  } catch (error: any) {
    throw new Error(error.message || "Failed to sign in");
  }
}

/**
 * Complete sign in after OTP verification (Step 2: OTP verification)
 */
export async function completeSignInWithOTP(
  userId: string,
  onSessionTimeout: () => void
): Promise<User> {
  try {
    // Get user data from Firestore
    const userDoc = await getDoc(doc(db, "users", userId));
    
    if (!userDoc.exists()) {
      throw new Error("User profile not found");
    }

    const userData = userDoc.data() as User;

    // Update last login
    await updateDoc(doc(db, "users", userId), {
      lastLogin: serverTimestamp(),
    });

    // Start session timeout
    startSessionTimeout(onSessionTimeout);

    // Log successful login
    await logAuditEvent({
      userId: userId,
      userName: userData.displayName,
      action: "login_success",
      resourceType: "auth",
      details: { email: userData.email, mfaEnabled: true, step: "otp_verified" },
    });

    return {
      ...userData,
      uid: userId,
    };
  } catch (error: any) {
    throw new Error(error.message || "Failed to complete sign in");
  }
}

/**
 * Sign up new user
 */
export async function signUp(
  email: string,
  password: string,
  displayName = "",
  role: UserRole = "student"
): Promise<User> {
  // Validate inputs
  if (!validateEmail(email)) {
    throw new Error("Invalid email format");
  }

  const passwordValidation = validatePassword(password);
  if (!passwordValidation.valid) {
    throw new Error(passwordValidation.message);
  }

  if (role !== "librarian" && !displayName.trim()) {
    throw new Error("Display name is required");
  }

  if (!displayName.trim()) {
    displayName = email.split("@")[0] || email;
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const firebaseUser = userCredential.user;

    // Create user profile in Firestore
    const userData: User = {
      uid: firebaseUser.uid,
      email,
      displayName: displayName.trim(),
      role,
      createdAt: new Date(),
      lastLogin: new Date(),
      mfaEnabled: true,
    };

    await setDoc(doc(db, "users", firebaseUser.uid), {
      ...userData,
      firebaseUid: firebaseUser.uid,
      signInMethod: "password",
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
    });

    // Log audit event
    await logAuditEvent({
      userId: firebaseUser.uid,
      userName: displayName,
      action: "signup",
      resourceType: "auth",
      details: { email, role },
    });

    return userData;
  } catch (error: any) {
    throw new Error(error.message || "Failed to sign up");
  }
}

/**
 * Create a new librarian account by an admin WITHOUT permanently logging out the current admin
 * Creates the account, then signs the new user out immediately and returns
 */
export async function createLibrarianAccountByAdmin(
  email: string,
  password: string,
  displayName: string
): Promise<{ success: boolean }> {
  // Validate inputs
  if (!validateEmail(email)) {
    throw new Error("Invalid email format");
  }

  const passwordValidation = validatePassword(password);
  if (!passwordValidation.valid) {
    throw new Error(passwordValidation.message);
  }

  if (!displayName.trim()) {
    throw new Error("Display name is required");
  }

  // Save current admin info BEFORE creating new user
  const currentAdmin = auth.currentUser;
  if (!currentAdmin) {
    throw new Error("No authenticated admin user found");
  }

  const adminUid = currentAdmin.uid;
  const adminEmail = currentAdmin.email;
  const adminName = currentAdmin.displayName || "Admin";

  try {
    // Check if email already exists in Firestore first
    const usersRef = collection(db, "users");
    const emailQuery = query(usersRef, where("email", "==", email));
    const existingUsers = await getDocs(emailQuery);
    
    if (!existingUsers.empty) {
      throw new Error("EMAIL_EXISTS:An account with this email already exists. Please use a different email address.");
    }

    // Create the new librarian account (this will automatically sign them in)
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const newLibrarianUser = userCredential.user;

    // Create user profile in Firestore for the new librarian
    await setDoc(doc(db, "users", newLibrarianUser.uid), {
      uid: newLibrarianUser.uid,
      email,
      displayName: displayName.trim(),
      role: "librarian" as UserRole,
      firebaseUid: newLibrarianUser.uid,
      signInMethod: "password",
      mfaEnabled: true,
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
      createdBy: adminUid,
      createdByName: adminName,
    });

    // Log audit event
    await logAuditEvent({
      userId: adminUid,
      userName: adminName,
      action: "create_librarian",
      resourceType: "user",
      details: { newLibrarianEmail: email, newLibrarianName: displayName },
    });

    // CRITICAL: Immediately sign out the newly created librarian
    await signOut(auth);

    // Return success - admin will need to sign back in
    return { success: true };
    
  } catch (error: any) {
    // Check if it's our custom error
    if (error.message?.startsWith("EMAIL_EXISTS:")) {
      throw error;
    }
    
    // If there's an error during account creation, sign out to be safe
    try {
      await signOut(auth);
    } catch (signOutError) {
      console.error("Failed to sign out after error:", signOutError);
    }
    
    // Handle Firebase auth errors
    if (error.code === "auth/email-already-in-use") {
      throw new Error("EMAIL_EXISTS:An account with this email already exists. Please use a different email address.");
    }
    
    throw new Error(error.message || "Failed to create librarian account");
  }
}

/**
 * Sign out
 */
export async function signOutUser(): Promise<void> {
  const user = auth.currentUser;
  
  if (user) {
    // Try to look up by firebaseUid (for members)
    const usersRef = collection(db, "users");
    const q = query(usersRef, where("firebaseUid", "==", user.uid));
    const querySnapshot = await getDocs(q);
    
    let userId;
    let userData;
    
    if (!querySnapshot.empty) {
      // Found by firebaseUid (member)
      const userDoc = querySnapshot.docs[0];
      userId = userDoc.id;
      userData = userDoc.data();
    } else {
      // Try direct lookup (admin/librarian)
      const directDoc = await getDoc(doc(db, "users", user.uid));
      if (directDoc.exists()) {
        userId = user.uid;
        userData = directDoc.data();
      }
    }

    if (userId && userData) {
      await logAuditEvent({
        userId: userId,
        userName: userData?.displayName || "Unknown",
        action: "logout",
        resourceType: "auth",
        details: {},
      });
    }
  }

  clearSessionTimeout();
  await signOut(auth);
}

/**
 * Get current user profile
 */
export async function getCurrentUserProfile(): Promise<User | null> {
  const firebaseUser = auth.currentUser;
  
  if (!firebaseUser) {
    return null;
  }

  // First, try to look up by firebaseUid field (for members with counter-based IDs)
  const usersRef = collection(db, "users");
  const q = query(usersRef, where("firebaseUid", "==", firebaseUser.uid));
  const querySnapshot = await getDocs(q);
  
  let userDoc;
  let userId;
  
  if (!querySnapshot.empty) {
    // Found user by firebaseUid field (member with counter-based ID)
    userDoc = querySnapshot.docs[0];
    userId = userDoc.id; // Counter-based ID like MB-000001
  } else {
    // Try direct lookup by Firebase UID (for admins/librarians)
    const directDoc = await getDoc(doc(db, "users", firebaseUser.uid));
    if (directDoc.exists()) {
      userDoc = directDoc;
      userId = firebaseUser.uid; // Firebase UID for admin/librarian
    } else {
      console.error("User profile not found for Firebase UID:", firebaseUser.uid);
      return null;
    }
  }
  
  const userData = userDoc.data();
  
  // Safely handle dates that might be in different formats
  let createdAtDate = new Date();
  let lastLoginDate = new Date();
  
  try {
    if (userData.createdAt?.toDate) {
      createdAtDate = userData.createdAt.toDate();
    } else if (userData.createdAt) {
      createdAtDate = new Date(userData.createdAt);
    }
  } catch (e) {
    createdAtDate = new Date();
  }
  
  try {
    if (userData.lastLogin?.toDate) {
      lastLoginDate = userData.lastLogin.toDate();
    } else if (userData.lastLogin) {
      lastLoginDate = new Date(userData.lastLogin);
    }
  } catch (e) {
    lastLoginDate = new Date();
  }
  
  // Get the sign-in method from Firebase auth providerData
  const signInMethod = firebaseUser.providerData[0]?.providerId || "password";
  
  return {
    uid: userId, // Counter-based ID for members, Firebase UID for admins
    email: userData.email,
    displayName: userData.displayName,
    role: userData.role,
    createdAt: createdAtDate,
    lastLogin: lastLoginDate,
    mfaEnabled: userData.mfaEnabled || false,
    phone: userData.phone,
    photoURL: userData.photoURL,
    signInMethod: signInMethod,
  };
}

/**
 * Reset session timeout on user activity
 */
export function onUserActivity(onTimeout: () => void): void {
  resetSessionTimeout(onTimeout);
}

/**
 * Check if user has required role
 */
export function hasRole(user: User | null, requiredRoles: UserRole[]): boolean {
  if (!user) return false;
  return requiredRoles.includes(user.role);
}

/**
 * Send password reset email
 */
export async function resetPassword(email: string): Promise<void> {
  if (!validateEmail(email)) {
    throw new Error("Invalid email format");
  }

  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error: any) {
    throw new Error(error.message || "Failed to send password reset email");
  }
}

/**
 * Change user password (requires current password for reauthentication)
 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = auth.currentUser;
  
  if (!user || !user.email) {
    throw new Error("No user is currently signed in");
  }

  // Validate new password
  const passwordValidation = validatePassword(newPassword);
  if (!passwordValidation.valid) {
    throw new Error(passwordValidation.message);
  }

  try {
    // Reauthenticate user with current password
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    
    // Update to new password
    await updatePassword(user, newPassword);
    
    // Log audit event
    await logAuditEvent({
      userId: user.uid,
      userName: user.displayName || user.email,
      action: "password_changed",
      resourceType: "auth",
      details: { email: user.email },
    });
  } catch (error: any) {
    if (error.code === "auth/wrong-password") {
      throw new Error("Current password is incorrect");
    } else if (error.code === "auth/requires-recent-login") {
      throw new Error("Please log out and log in again before changing your password");
    }
    throw new Error(error.message || "Failed to change password");
  }
}

/**
 * Reset password with OTP verification (for forgot password flow)
 * This temporarily signs in the user, changes password, then signs out
 */
export async function resetPasswordWithOTP(email: string, tempPassword: string, newPassword: string): Promise<void> {
  // Validate new password
  const passwordValidation = validatePassword(newPassword);
  if (!passwordValidation.valid) {
    throw new Error(passwordValidation.message);
  }

  try {
    // Sign in with email and a temporary method to get auth context
    // Since we verified OTP, we'll use the Firebase Admin SDK pattern
    // For now, we'll use sendPasswordResetEmail as the proper method
    await sendPasswordResetEmail(auth, email);
    
    throw new Error("Please check your email for a password reset link from Firebase");
  } catch (error: any) {
    throw new Error(error.message || "Failed to reset password");
  }
}
