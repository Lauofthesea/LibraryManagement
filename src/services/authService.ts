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
} from "firebase/auth";
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { User, UserRole, SessionInfo } from "../types";
import { validateEmail, validatePassword } from "../utils/validation";
import { logAuditEvent } from "./auditService";

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Session management
 */
let sessionTimer: NodeJS.Timeout | null = null;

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
 * Sign in with email and password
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

    // Check if MFA is required
    const mfaInfo = multiFactor(firebaseUser);
    const requiresMFA = mfaInfo.enrolledFactors.length > 0;

    // Get user data from Firestore
    const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
    
    if (!userDoc.exists()) {
      throw new Error("User profile not found");
    }

    const userData = userDoc.data() as User;

    // Update last login
    await updateDoc(doc(db, "users", firebaseUser.uid), {
      lastLogin: serverTimestamp(),
    });

    // Start session timeout
    startSessionTimeout(onSessionTimeout);

    // Log audit event
    await logAuditEvent({
      userId: firebaseUser.uid,
      userName: userData.displayName,
      action: "login",
      resourceType: "auth",
      details: { email, mfaEnabled: requiresMFA },
    });

    return {
      user: {
        ...userData,
        uid: firebaseUser.uid,
      },
      requiresMFA,
    };
  } catch (error: any) {
    throw new Error(error.message || "Failed to sign in");
  }
}

/**
 * Sign up new user
 */
export async function signUp(
  email: string,
  password: string,
  displayName: string,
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

  if (!displayName.trim()) {
    throw new Error("Display name is required");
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
      mfaEnabled: false,
    };

    await setDoc(doc(db, "users", firebaseUser.uid), {
      ...userData,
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
 * Sign out
 */
export async function signOutUser(): Promise<void> {
  const user = auth.currentUser;
  
  if (user) {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const userData = userDoc.data();

    await logAuditEvent({
      userId: user.uid,
      userName: userData?.displayName || "Unknown",
      action: "logout",
      resourceType: "auth",
      details: {},
    });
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

  const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
  
  if (!userDoc.exists()) {
    return null;
  }

  const userData = userDoc.data();
  
  return {
    uid: firebaseUser.uid,
    email: userData.email,
    displayName: userData.displayName,
    role: userData.role,
    createdAt: userData.createdAt?.toDate() || new Date(),
    lastLogin: userData.lastLogin?.toDate() || new Date(),
    mfaEnabled: userData.mfaEnabled || false,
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
