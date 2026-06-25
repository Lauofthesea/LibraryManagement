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
  phone?: string;
  photoURL?: string;
  signInMethod?: "password" | "google.com";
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
  cover?: string;
  synopsis?: string;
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
  returnRequested?: boolean;
  returnRequestedAt?: Date;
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
  photoURL?: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  resourceType: "book" | "loan" | "member" | "auth";
  resourceId?: string;
  details: Record<string, any>;
  timestamp: Date;
  ipAddress?: string;
}

export interface SessionInfo {
  userId: string;
  lastActivity: number;
  loginTime: number;
  expiresAt: number;
}

export interface BorrowRequest {
  id: string;
  memberId: string;
  memberName: string;
  bookId: string;
  bookTitle: string;
  requestedAt: Date;
  status: "pending" | "accepted" | "rejected" | "fulfilled" | "cancelled";
  pickupBy?: string;
  rejectionReason?: string;
}

export interface Reservation {
  id: string;
  memberId: string;
  memberName: string;
  bookId: string;
  bookTitle: string;
  reservedAt: Date;
  status: "waiting" | "ready" | "claimed" | "cancelled" | "expired" | "pending" | "rejected";
  queuePosition: number;
  claimBy?: Date;
  notifiedAt?: Date;
  rejectionReason?: string;
}
