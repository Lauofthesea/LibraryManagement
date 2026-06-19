/**
 * Mock auth service — no Firebase required.
 * Users are stored in localStorage so they persist across page refreshes.
 *
 * ISO 27001 Controls implemented here:
 *  A.9.4.2  — Secure log-on procedures (lockout, rate limiting, session ID)
 *  A.9.4.3  — Password management (history, expiry, strength)
 *  A.12.4   — Logging and monitoring (all auth events audited)
 *  A.16.1   — Security incident logging
 */
import { User, UserRole, PASSWORD_POLICY } from "../types";
import { validateEmail, validatePassword } from "../utils/validation";
import {
  recordFailedLogin,
  clearFailedLogins,
  getAccountLockoutMs,
  isPasswordReused,
  recordPasswordChange,
  isPasswordExpired,
  createSession,
  invalidateSession,
  touchSession,
  logAuditEvent,
  logSecurityEvent,
  checkRateLimit,
} from "./securityService";

// ── Storage keys ─────────────────────────────────────────────
const USERS_KEY = "mock_users";
const SESSION_KEY = "mock_session";

// ── ISO 27001 A.9.4.2 — Session timeout ──────────────────────
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

// ── Storage helpers ──────────────────────────────────────────

function getUsers(): Record<string, User & { password: string }> {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveUsers(users: Record<string, User & { password: string }>) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

interface StoredSession {
  uid: string;
  sessionId: string;
  lastActivity: number;
}

function saveSession(uid: string, sessionId: string) {
  const session: StoredSession = { uid, sessionId, lastActivity: Date.now() };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearStoredSession() {
  localStorage.removeItem(SESSION_KEY);
}

function getStoredSession(): StoredSession | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function updateSessionActivity() {
  const s = getStoredSession();
  if (s) {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ ...s, lastActivity: Date.now() })
    );
  }
}

// ── ISO 27001 A.9.4.2 — Inactivity session timer ─────────────

let sessionTimer: ReturnType<typeof setTimeout> | null = null;
let currentSessionId: string | null = null;

function startSessionTimeout(onTimeout: () => void) {
  if (sessionTimer) clearTimeout(sessionTimer);
  sessionTimer = setTimeout(onTimeout, SESSION_TIMEOUT_MS);
}

export function clearSessionTimeout() {
  if (sessionTimer) {
    clearTimeout(sessionTimer);
    sessionTimer = null;
  }
}

export function onUserActivity(onTimeout: () => void) {
  updateSessionActivity();
  if (currentSessionId) touchSession(currentSessionId);
  startSessionTimeout(onTimeout);
}

// ── ISO 27001 A.9.4.2 — Sign In ──────────────────────────────

export async function signIn(
  email: string,
  password: string,
  onSessionTimeout: () => void
): Promise<{ user: User; requiresMFA: boolean }> {
  // A.9.1 — Rate limit login attempts
  if (!checkRateLimit("login", email)) {
    logSecurityEvent({
      type: "suspicious_activity",
      email,
      timestamp: new Date(),
      details: "Login rate limit exceeded",
      resolved: false,
    });
    throw new Error("Too many login attempts. Please wait before trying again.");
  }

  if (!validateEmail(email)) {
    throw new Error("Invalid email format");
  }

  // A.9.4.3 — Check account lockout before attempting auth
  const lockoutMs = getAccountLockoutMs(email);
  if (lockoutMs > 0) {
    const minutesLeft = Math.ceil(lockoutMs / 60_000);
    throw new Error(
      `Account is temporarily locked due to too many failed attempts. Try again in ${minutesLeft} minute${minutesLeft !== 1 ? "s" : ""}.`
    );
  }

  const users = getUsers();
  const entry = Object.values(users).find(
    (u) => u.email.toLowerCase() === email.toLowerCase()
  );

  // A.12.4 — Log failure but don't reveal whether user exists
  if (!entry || entry.password !== password) {
    const { attempts, locked } = recordFailedLogin(email);

    logAuditEvent({
      userId: entry?.uid ?? "unknown",
      userName: email,
      action: "login_failed",
      resourceType: "auth",
      details: { email, attempt: attempts, locked },
      severity: locked ? "critical" : attempts >= 3 ? "warning" : "info",
      outcome: "failure",
    });

    logSecurityEvent({
      type: "failed_login",
      email,
      timestamp: new Date(),
      details: `Failed login attempt ${attempts}/${PASSWORD_POLICY.maxFailedAttempts}`,
      resolved: false,
    });

    if (locked) {
      throw new Error(
        `Account locked after ${PASSWORD_POLICY.maxFailedAttempts} failed attempts. Try again in ${PASSWORD_POLICY.lockoutDurationMinutes} minutes.`
      );
    }
    throw new Error("Invalid email or password");
  }

  // A.9.4.3 — Clear failed attempts on success
  clearFailedLogins(email);

  // A.9.4.2 — Create a secure session
  const sessionId = createSession(entry.uid);
  currentSessionId = sessionId;

  const user: User = {
    uid: entry.uid,
    email: entry.email,
    displayName: entry.displayName,
    role: entry.role,
    createdAt: new Date(entry.createdAt),
    lastLogin: new Date(),
    mfaEnabled: entry.mfaEnabled ?? false,
    passwordChangedAt: entry.passwordChangedAt
      ? new Date(entry.passwordChangedAt as any)
      : undefined,
    mustChangePassword: entry.mustChangePassword,
  };

  // Update last login
  users[entry.uid] = { ...entry, lastLogin: new Date() };
  saveUsers(users);
  saveSession(user.uid, sessionId);
  startSessionTimeout(onSessionTimeout);

  // A.12.4 — Audit successful login
  logAuditEvent({
    userId: user.uid,
    userName: user.displayName,
    action: "login",
    resourceType: "auth",
    details: { email, role: user.role },
    severity: "info",
    outcome: "success",
    sessionId,
  });

  return { user, requiresMFA: false };
}

// ── ISO 27001 A.9.4.3 — Sign Up ──────────────────────────────

export async function signUp(
  email: string,
  password: string,
  displayName: string,
  role: UserRole = "student"
): Promise<User> {
  // A.9.1 — Rate limit sign-up
  if (!checkRateLimit("signup", email)) {
    throw new Error("Too many signup attempts. Please wait before trying again.");
  }

  if (!validateEmail(email)) throw new Error("Invalid email format");

  const passwordValidation = validatePassword(password);
  if (!passwordValidation.valid) throw new Error(passwordValidation.message);

  if (!displayName.trim()) throw new Error("Display name is required");

  const users = getUsers();
  const exists = Object.values(users).some(
    (u) => u.email.toLowerCase() === email.toLowerCase()
  );
  if (exists) throw new Error("An account with this email already exists");

  const uid = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date();

  const user: User = {
    uid,
    email: email.trim(),
    displayName: displayName.trim(),
    role,
    createdAt: now,
    lastLogin: now,
    mfaEnabled: false,
    passwordChangedAt: now,
  };

  users[uid] = { ...user, password };
  saveUsers(users);

  // A.9.4.3 — Record initial password in history to prevent immediate reuse
  recordPasswordChange(uid, password);

  // A.12.4 — Audit account creation
  logAuditEvent({
    userId: uid,
    userName: displayName,
    action: "signup",
    resourceType: "auth",
    details: { email, role },
    severity: "info",
    outcome: "success",
  });

  return user;
}

// ── ISO 27001 A.9.4.3 — Change Password ──────────────────────

export async function changePassword(
  uid: string,
  currentPassword: string,
  newPassword: string,
  performedBy: string
): Promise<void> {
  const users = getUsers();
  const entry = users[uid];
  if (!entry) throw new Error("User not found");

  // Verify current password
  if (entry.password !== currentPassword) {
    logAuditEvent({
      userId: uid,
      userName: entry.displayName,
      action: "password_change_failed",
      resourceType: "auth",
      details: { reason: "incorrect_current_password" },
      severity: "warning",
      outcome: "failure",
    });
    throw new Error("Current password is incorrect");
  }

  // Validate new password strength
  const pwValidation = validatePassword(newPassword);
  if (!pwValidation.valid) throw new Error(pwValidation.message);

  // A.9.4.3 — Prevent password reuse
  if (isPasswordReused(uid, newPassword)) {
    throw new Error(
      `Cannot reuse any of your last ${PASSWORD_POLICY.historyCount} passwords`
    );
  }

  // Update password
  users[uid] = {
    ...entry,
    password: newPassword,
    passwordChangedAt: new Date(),
    mustChangePassword: false,
  };
  saveUsers(users);

  // Record in history
  recordPasswordChange(uid, newPassword);

  // A.12.4 — Audit password change
  logAuditEvent({
    userId: uid,
    userName: performedBy,
    action: "password_changed",
    resourceType: "auth",
    details: { changedBy: performedBy },
    severity: "info",
    outcome: "success",
  });

  logSecurityEvent({
    type: "password_changed",
    userId: uid,
    timestamp: new Date(),
    details: `Password changed by ${performedBy}`,
    resolved: true,
  });
}

// ── ISO 27001 A.12.3 — Sign Out ──────────────────────────────

export async function signOutUser(): Promise<void> {
  const session = getStoredSession();

  if (session) {
    // A.12.4 — Audit logout
    const users = getUsers();
    const user = users[session.uid];
    logAuditEvent({
      userId: session.uid,
      userName: user?.displayName ?? "Unknown",
      action: "logout",
      resourceType: "auth",
      details: { sessionId: session.sessionId },
      severity: "info",
      outcome: "success",
      sessionId: session.sessionId,
    });

    // A.9.4.2 — Invalidate session token
    invalidateSession(session.sessionId);
  }

  clearSessionTimeout();
  clearStoredSession();
  currentSessionId = null;
}

// ── ISO 27001 A.9.4.2 — Session Restore ─────────────────────

export async function getCurrentUserProfile(): Promise<User | null> {
  const session = getStoredSession();
  if (!session) return null;

  // A.9.4.2 — Enforce session timeout
  if (Date.now() - session.lastActivity > SESSION_TIMEOUT_MS) {
    logAuditEvent({
      userId: session.uid,
      userName: "System",
      action: "session_expired",
      resourceType: "auth",
      details: { reason: "inactivity" },
      severity: "info",
      outcome: "success",
    });
    logSecurityEvent({
      type: "session_expired",
      userId: session.uid,
      timestamp: new Date(),
      details: "Session expired due to inactivity",
      resolved: true,
    });
    clearStoredSession();
    return null;
  }

  const users = getUsers();
  const entry = users[session.uid];
  if (!entry) return null;

  currentSessionId = session.sessionId;

  return {
    uid: entry.uid,
    email: entry.email,
    displayName: entry.displayName,
    role: entry.role,
    createdAt: new Date(entry.createdAt),
    lastLogin: new Date(entry.lastLogin),
    mfaEnabled: entry.mfaEnabled ?? false,
    passwordChangedAt: entry.passwordChangedAt
      ? new Date(entry.passwordChangedAt as any)
      : undefined,
    mustChangePassword: entry.mustChangePassword,
  };
}

export function hasRole(user: User | null, requiredRoles: UserRole[]): boolean {
  if (!user) return false;
  return requiredRoles.includes(user.role);
}

// ── ISO 27001 A.9.4.3 — Password Expiry Check ────────────────

export function checkPasswordExpiry(user: User): boolean {
  return isPasswordExpired(user.passwordChangedAt);
}

// ── CONTROL #4 — Multi-Factor Authentication (A.9.4.2) ────────

const MFA_CHALLENGES_KEY = "iso_mfa_challenges";
const MFA_OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * ISO 27001 A.9.4.2 — Generate a 6-digit OTP for MFA.
 *
 * In production, this code would be sent via:
 *   - SMS (Twilio, AWS SNS)
 *   - Email (SendGrid, SES)
 *   - Authenticator app (TOTP — RFC 6238 / Google Authenticator)
 *
 * In this mock the OTP is returned and shown on screen.
 *
 * SECURITY PROPERTIES:
 *   - 6-digit numeric code (1,000,000 possibilities)
 *   - Expires after 10 minutes (MFA_OTP_TTL_MS)
 *   - Single-use: invalidated immediately after verification
 *   - Cryptographically random via crypto.getRandomValues
 *
 * SECURITY TESTS:
 *   TEST-MFA-01: Verify OTP is 6 digits
 *   TEST-MFA-02: Verify OTP expires after 10 minutes
 *   TEST-MFA-03: Verify expired OTP is rejected
 *   TEST-MFA-04: Verify OTP cannot be reused after successful verification
 *   TEST-MFA-05: Verify wrong OTP is rejected with generic error
 */
export function generateMFACode(uid: string): string {
  // Cryptographically random 6-digit OTP
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const code = String(array[0] % 1_000_000).padStart(6, "0");

  const challenges: Record<string, any> = (() => {
    try {
      return JSON.parse(localStorage.getItem(MFA_CHALLENGES_KEY) || "{}");
    } catch {
      return {};
    }
  })();

  challenges[uid] = {
    uid,
    code,
    expiresAt: Date.now() + MFA_OTP_TTL_MS,
    used: false,
  };
  localStorage.setItem(MFA_CHALLENGES_KEY, JSON.stringify(challenges));

  logAuditEvent({
    userId: uid,
    userName: "System",
    action: "mfa_code_generated",
    resourceType: "auth",
    details: { expiresInMinutes: 10 },
    severity: "info",
    outcome: "success",
  });

  return code;
}

/**
 * ISO 27001 A.9.4.2 — Verify the submitted MFA OTP.
 * Returns true on success, false on failure (generic — no detail).
 */
export function verifyMFACode(uid: string, submittedCode: string): boolean {
  const challenges: Record<string, any> = (() => {
    try {
      return JSON.parse(localStorage.getItem(MFA_CHALLENGES_KEY) || "{}");
    } catch {
      return {};
    }
  })();

  const challenge = challenges[uid];

  if (!challenge) {
    logAuditEvent({
      userId: uid,
      userName: "Unknown",
      action: "mfa_failed",
      resourceType: "auth",
      details: { reason: "no_challenge" },
      severity: "warning",
      outcome: "failure",
    });
    return false;
  }

  if (challenge.used) {
    logAuditEvent({
      userId: uid,
      userName: "Unknown",
      action: "mfa_failed",
      resourceType: "auth",
      details: { reason: "code_already_used" },
      severity: "warning",
      outcome: "failure",
    });
    return false;
  }

  if (Date.now() > challenge.expiresAt) {
    logAuditEvent({
      userId: uid,
      userName: "Unknown",
      action: "mfa_failed",
      resourceType: "auth",
      details: { reason: "code_expired" },
      severity: "warning",
      outcome: "failure",
    });
    return false;
  }

  if (challenge.code !== submittedCode) {
    logAuditEvent({
      userId: uid,
      userName: "Unknown",
      action: "mfa_failed",
      resourceType: "auth",
      details: { reason: "wrong_code" },
      severity: "warning",
      outcome: "failure",
    });
    return false;
  }

  // Mark as used — single-use OTP
  challenges[uid].used = true;
  localStorage.setItem(MFA_CHALLENGES_KEY, JSON.stringify(challenges));

  logAuditEvent({
    userId: uid,
    userName: "Unknown",
    action: "mfa_verified",
    resourceType: "auth",
    details: {},
    severity: "info",
    outcome: "success",
  });

  return true;
}

/**
 * Enable MFA for a user account.
 */
export function enableMFA(uid: string): void {
  const users: Record<string, User & { password: string }> = (() => {
    try { return JSON.parse(localStorage.getItem("mock_users") || "{}"); } catch { return {}; }
  })();
  if (users[uid]) {
    users[uid] = { ...users[uid], mfaEnabled: true };
    localStorage.setItem("mock_users", JSON.stringify(users));
    logAuditEvent({
      userId: uid,
      userName: users[uid].displayName,
      action: "mfa_enabled",
      resourceType: "auth",
      details: {},
      severity: "info",
      outcome: "success",
    });
  }
}
