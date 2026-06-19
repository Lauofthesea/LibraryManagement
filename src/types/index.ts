// Type definitions for the Library Management System

export type UserRole = "student" | "librarian" | "admin";

export interface User {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: Date;
  lastLogin: Date;
  mfaEnabled: boolean;
  // ISO 27001 — A.9: Access Control
  passwordChangedAt?: Date;
  failedLoginAttempts?: number;
  lockedUntil?: Date;
  mustChangePassword?: boolean;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  genre: string;
  year: number;
  copies: number;
  available: number;
  dewey: string;
  isbn?: string;
  addedBy: string;
  addedAt: Date;
  updatedAt: Date;
}

export interface Loan {
  id: string;
  memberId: string;
  memberName: string;
  bookId: string;
  bookTitle: string;
  issuedAt: Date;
  dueDate: Date;
  returnedAt?: Date;
  status: "active" | "overdue" | "returned";
  issuedBy: string;
  returnedBy?: string;
}

export interface Member {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  joined: Date;
  totalLoans: number;
  activeLoans: number;
  status: "active" | "overdue" | "suspended";
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  resourceType: "book" | "loan" | "member" | "auth" | "security" | "system";
  resourceId?: string;
  details: Record<string, any>;
  timestamp: Date;
  ipAddress?: string;
  // ISO 27001 — A.12.4: Logging & Monitoring
  severity?: "info" | "warning" | "critical";
  outcome?: "success" | "failure";
  sessionId?: string;
}

export interface SessionInfo {
  userId: string;
  lastActivity: number;
  loginTime: number;
  expiresAt: number;
}

// ISO 27001 — A.12.6: Technical Vulnerability Management
export interface SecurityEvent {
  id: string;
  type:
    | "failed_login"
    | "account_locked"
    | "account_unlocked"
    | "suspicious_activity"
    | "password_changed"
    | "session_expired"
    | "unauthorized_access"
    | "data_export"
    | "privilege_escalation";
  userId?: string;
  email?: string;
  ipAddress?: string;
  timestamp: Date;
  details: string;
  resolved: boolean;
}

// ISO 27001 — A.18.1: Compliance with Legal & Contractual Requirements
export interface DataRetentionPolicy {
  resourceType: string;
  retentionDays: number;
  legalBasis: string;
  lastReviewDate: Date;
}

// ISO 27001 — A.9.4: System & Application Access Control
export interface AccessControlEntry {
  role: UserRole;
  resource: string;
  actions: string[];
  conditions?: string;
}

// ISO 27001 — A.12.1: Operational Procedures
export interface PasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSpecialChars: boolean;
  maxAgeDays: number;
  historyCount: number;
  maxFailedAttempts: number;
  lockoutDurationMinutes: number;
}

export const PASSWORD_POLICY: PasswordPolicy = {
  minLength: 12,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  maxAgeDays: 90,
  historyCount: 5,
  maxFailedAttempts: 5,
  lockoutDurationMinutes: 30,
};

// ISO 27001 A.9.4.2 — Multi-Factor Authentication
export interface MFAChallenge {
  uid: string;
  code: string;         // 6-digit OTP
  expiresAt: number;    // epoch ms
  used: boolean;
}

// ISO 27001 A.9.4.2 — Password Reset Token
export interface PasswordResetToken {
  uid: string;
  email: string;
  token: string;
  expiresAt: number;    // epoch ms — 15 minutes
  used: boolean;
}

// ISO 27001 A.9.4.6 — CSRF Token
export interface CSRFToken {
  token: string;
  sessionId: string;
  createdAt: number;
}

