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
