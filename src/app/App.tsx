import { useState, useRef, useEffect } from "react";
import {
  BookOpen, Users, ClipboardList, BarChart2, Search, Bell,
  BookMarked, AlertCircle, CheckCircle2, Clock, RotateCcw,
  Plus, Filter, Download, LogOut, X, ChevronDown, Trash2,
  Ban, MoreHorizontal, Mail, Calendar, BookCopy, ShieldOff,
  ShieldCheck, Settings, Bookmark, History, ChevronRight,
  Send, Check, Package, BellRing, Info, Phone, Upload,
  Sun, Moon, Edit, Eye, EyeOff, Lock,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line,
} from "recharts";
import { auth, db } from "../firebase/config";
import { doc, updateDoc } from "firebase/firestore";
import { changePassword, getCurrentUserProfile, signIn, createLibrarianAccountByAdmin } from "../services/authService";
import { signInWithGoogle } from "../services/googleAuthService";
import { sendOTPToEmail, verifyOTP, resendOTP } from "../services/otpService";
import { getAllBooks, addBook as addBookToFirebase, updateBook as updateBookInFirebase, deleteBook as deleteBookFromFirebase } from "../services/bookService";
import { getAllLoans, issueLoan as issueLoanToFirebase, returnLoan as returnLoanInFirebase, requestLoanReturn, updateLoanStatus, getMemberLoans } from "../services/loanService";
import { getAllMembers, addMember as addMemberToFirebase, deleteMember as deleteMemberFromFirebase, suspendMember as suspendMemberInFirebase, reinstateMember as reinstateMemberInFirebase } from "../services/memberService";
import {
  getAllBorrowRequests,
  getMemberBorrowRequests,
  createBorrowRequest,
  updateBorrowRequestStatus,
  getAllReservations,
  getMemberReservations,
  createReservation,
  updateReservationStatus,
  approveReservation,
} from "../services/requestService";
import { getUserNotifications, getLibrarianNotifications, createNotification, markAllNotificationsAsRead, markNotificationAsRead } from "../services/notificationService";
import { uploadBookCover, uploadAvatar, deleteImage } from "../services/storageService";
import type { Book as FirebaseBook, Loan as FirebaseLoan, Member as FirebaseMember, User, BorrowRequest as FirebaseBorrowRequest, Reservation as FirebaseReservation } from "../types";
import { formatDate, formatDateTime, toDateString, parseDate, todayWithTime } from "../utils/dateFormat";
interface AppProps {
  currentUser: User;
}

// ── Adapters to convert between Firebase types and UI types ──
function firebaseBookToUI(book: FirebaseBook): Book {
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    genre: book.genre,
    year: book.year,
    copies: book.copies,
    available: book.available,
    dewey: book.dewey,
    cover: (book as any).cover || undefined, // Use cover from database if available
    synopsis: (book as any).synopsis || undefined, // Use synopsis from database if available
  };
}

function firebaseLoanToUI(loan: FirebaseLoan): Loan {
  return {
    id: loan.id,
    member: loan.memberName,
    memberId: loan.memberId,
    book: loan.bookTitle,
    bookId: loan.bookId,
    due: toDateString(loan.dueDate),
    issued: loan.issuedAt.toISOString(), // Keep full timestamp with time
    status: loan.status as LoanStatus,
    returnRequested: loan.returnRequested || false,
  };
}

function firebaseMemberToUI(member: FirebaseMember): Member {
  // Safely handle joined date
  let joinedDateStr = "Unknown";
  try {
    if (member.joined) {
      joinedDateStr = member.joined.toISOString(); // Keep full timestamp with time
    }
  } catch (e) {
  }
  
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    phone: (member as any).phone || undefined, // Include phone from database
    joined: joinedDateStr,
    loans: member.totalLoans,
    active: member.activeLoans,
    status: member.status as MemberStatus,
    photoURL: (member as any).photoURL || undefined, // Include photoURL from database
  };
}

function firebaseBorrowRequestToUI(request: FirebaseBorrowRequest): BorrowRequest {
  return {
    id: request.id,
    memberId: request.memberId,
    memberName: request.memberName,
    bookId: request.bookId,
    bookTitle: request.bookTitle,
    requestedAt: toDateString(request.requestedAt),
    status: request.status,
    pickupBy: request.pickupBy,
    rejectionReason: request.rejectionReason,
  };
}

function firebaseReservationToUI(reservation: FirebaseReservation): Reservation {
  return {
    id: reservation.id,
    memberId: reservation.memberId,
    memberName: reservation.memberName,
    bookId: reservation.bookId,
    bookTitle: reservation.bookTitle,
    reservedAt: toDateString(reservation.reservedAt),
    status: reservation.status,
    queuePosition: reservation.queuePosition,
    claimBy: reservation.claimBy ? toDateString(reservation.claimBy) : undefined,
    notifiedAt: reservation.notifiedAt ? toDateString(reservation.notifiedAt) : undefined,
    rejectionReason: reservation.rejectionReason,
  };
}

function firebaseNotificationToUI(notification: any): AppNotification {
  return {
    id: notification.id,
    to: notification.to,
    type: notification.type,
    message: notification.message,
    createdAt: toDateString(notification.createdAt),
    read: notification.read,
    relatedBookId: notification.relatedBookId,
    relatedRequestId: notification.relatedRequestId,
    relatedReservationId: notification.relatedReservationId,
    relatedLoanId: notification.relatedLoanId,
  };
}

// ── Types ─────────────────────────────────────────────────────
type View = "catalog" | "loans" | "members" | "reports" | "requests";
type MemberView = "home" | "mybooks" | "history" | "browse";
type LoanStatus = "active" | "overdue" | "returned";
type MemberStatus = "active" | "overdue" | "suspended";
type Role = "admin" | "member";
type RequestStatus = "pending" | "accepted" | "rejected" | "fulfilled" | "cancelled";
type ReservationStatus = "waiting" | "ready" | "claimed" | "cancelled" | "expired" | "pending" | "rejected";

interface Book {
  id: string; title: string; author: string; genre: string;
  year: number; copies: number; available: number; dewey: string;
  cover?: string; synopsis?: string;
}
interface Loan {
  id: string; member: string; memberId: string; book: string; bookId: string;
  due: string; issued: string; status: LoanStatus;
  returnRequested?: boolean; returnRequestedAt?: string;
}
interface Member {
  id: string; name: string; email: string; phone?: string; joined: string;
  loans: number; active: number; status: MemberStatus;
  photoURL?: string;
}
interface BorrowRequest {
  id: string;
  memberId: string; memberName: string;
  bookId: string; bookTitle: string;
  requestedAt: string;
  status: RequestStatus;
  pickupBy?: string;
  rejectionReason?: string;
}
interface Reservation {
  id: string;
  memberId: string; memberName: string;
  bookId: string; bookTitle: string;
  reservedAt: string;
  status: ReservationStatus;
  queuePosition: number;
  claimBy?: string;
  notifiedAt?: string;
  rejectionReason?: string;
}
interface AppNotification {
  id: string;
  to: "librarian" | string;
  type: string;
  message: string;
  createdAt: string;
  read: boolean;
  relatedBookId?: string;
  relatedRequestId?: string;
  relatedReservationId?: string;
  relatedLoanId?: string;
}

// ── Helpers ───────────────────────────────────────────────────
function todayStr() { return toDateString(new Date()); }
function addDays(dateStr: string, days: number) {
  const d = parseDate(dateStr); 
  d.setDate(d.getDate() + days);
  return toDateString(d);
}
function daysUntil(dateStr: string) {
  return Math.ceil((parseDate(dateStr).getTime() - new Date().getTime()) / 86400000);
}
function initials(name: string) { return name.split(" ").map(n => n[0]).join("").slice(0, 2); }
function useClickOutside(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) cb(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, cb]);
}
function nid() { return `ID-${Date.now()}-${Math.floor(Math.random() * 1000)}`; }

// ── Sorting Functions ─────────────────────────────────────────
function sortLoans(loans: Loan[]): Loan[] {
  return [...loans].sort((a, b) => {
    // Priority: overdue > active > returned
    const statusOrder: Record<LoanStatus, number> = { overdue: 0, active: 1, returned: 2 };
    const aOrder = statusOrder[a.status];
    const bOrder = statusOrder[b.status];
    
    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }
    
    // Within same status
    if (a.status === "returned") {
      // Returned: oldest first (at bottom)
      const aDate = loans.find(l => l.id === a.id) ? new Date(a.issued).getTime() : 0;
      const bDate = loans.find(l => l.id === b.id) ? new Date(b.issued).getTime() : 0;
      return aDate - bDate;
    } else {
      // Active/Overdue: newest first (at top)
      return new Date(b.issued).getTime() - new Date(a.issued).getTime();
    }
  });
}

function sortBorrowRequests(requests: BorrowRequest[]): BorrowRequest[] {
  return [...requests].sort((a, b) => {
    // Priority: pending > accepted > rejected/fulfilled/cancelled
    const statusOrder: Record<RequestStatus, number> = { 
      pending: 0, 
      accepted: 1, 
      rejected: 2, 
      fulfilled: 2,
      cancelled: 3 
    };
    const aOrder = statusOrder[a.status];
    const bOrder = statusOrder[b.status];
    
    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }
    
    // Within same status: newest first
    return new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime();
  });
}

function sortReservations(reservations: Reservation[]): Reservation[] {
  return [...reservations].sort((a, b) => {
    // Priority: ready > pending > waiting > rejected/expired/claimed/cancelled
    const statusOrder: Record<ReservationStatus, number> = { 
      ready: 0, 
      pending: 1,
      waiting: 2, 
      rejected: 3,
      expired: 3,
      claimed: 4,
      cancelled: 4
    };
    const aOrder = statusOrder[a.status];
    const bOrder = statusOrder[b.status];
    
    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }
    
    // Within waiting: sort by queue position
    if (a.status === "waiting" && b.status === "waiting") {
      return a.queuePosition - b.queuePosition;
    }
    
    // Others: newest first
    return new Date(b.reservedAt).getTime() - new Date(a.reservedAt).getTime();
  });
}

// ── Initial Data (for borrow requests, reservations, notifications - not yet in Firebase) ──────────────────────────────────────────────
const initialBorrowRequests: BorrowRequest[] = [];
const initialReservations: Reservation[] = [];
const initialNotifications: AppNotification[] = [];

const loansByMonth = [
  { month: "Jan", issued: 112, returned: 98 },
  { month: "Feb", issued: 134, returned: 121 },
  { month: "Mar", issued: 148, returned: 140 },
  { month: "Apr", issued: 129, returned: 118 },
  { month: "May", issued: 156, returned: 145 },
  { month: "Jun", issued: 84, returned: 71 },
];
const genreData = [
  { genre: "Fiction", count: 312 }, { genre: "Science", count: 187 },
  { genre: "Philosophy", count: 143 }, { genre: "History", count: 98 },
  { genre: "Art", count: 76 }, { genre: "Memoir", count: 61 },
];
const GENRES = ["Fiction", "Science", "Philosophy", "History", "Art", "Memoir", "Psychology", "Biography", "Technology", "Other"];

// ── Shared UI ─────────────────────────────────────────────────
function Modal({ title, onClose, children, size = "md" }: {
  title: string; onClose: () => void; children: React.ReactNode; size?: "md" | "lg";
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative bg-card border border-border rounded-xl shadow-2xl w-full z-10 max-h-[90vh] flex flex-col ${size === "lg" ? "max-w-2xl" : "max-w-md"}`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h3 className="font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif", fontSize: "1.2rem" }}>{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 overflow-y-auto [&::-webkit-scrollbar]:hidden">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

const inputCls = "w-full px-3 py-2 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition";

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { cls: string; icon: React.ReactNode }> = {
    active:    { cls: "bg-emerald-100 text-emerald-800", icon: <Clock size={11} /> },
    overdue:   { cls: "bg-red-100 text-red-700",         icon: <AlertCircle size={11} /> },
    returned:  { cls: "bg-stone-200 text-stone-600",     icon: <CheckCircle2 size={11} /> },
    suspended: { cls: "bg-amber-100 text-amber-700",     icon: <Ban size={11} /> },
    pending:   { cls: "bg-blue-100 text-blue-700",       icon: <Clock size={11} /> },
    accepted:  { cls: "bg-emerald-100 text-emerald-700", icon: <CheckCircle2 size={11} /> },
    rejected:  { cls: "bg-red-100 text-red-700",         icon: <X size={11} /> },
    fulfilled: { cls: "bg-stone-200 text-stone-600",     icon: <Check size={11} /> },
    cancelled: { cls: "bg-stone-200 text-stone-500",     icon: <Ban size={11} /> },
    waiting:   { cls: "bg-amber-100 text-amber-700",     icon: <Clock size={11} /> },
    ready:     { cls: "bg-emerald-100 text-emerald-700", icon: <BellRing size={11} /> },
    claimed:   { cls: "bg-stone-200 text-stone-600",     icon: <Package size={11} /> },
    expired:   { cls: "bg-red-100 text-red-600",         icon: <AlertCircle size={11} /> },
  };
  const s = map[status] ?? map.active;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-medium ${s.cls}`}>
      {s.icon}{status}
    </span>
  );
}

function RejectRequestModal({ 
  onClose, 
  onConfirm, 
  type 
}: { 
  onClose: () => void; 
  onConfirm: (reason: string) => void;
  type: "request" | "reservation";
}) {
  const [reason, setReason] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim()) {
      onConfirm(reason.trim());
    }
  };

  return (
    <Modal title={`Reject ${type === "request" ? "Request" : "Reservation"}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Reason for Rejection">
          <textarea
            className="w-full px-3 py-2 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition min-h-[100px]"
            placeholder={`Explain why this ${type} is being rejected...`}
            value={reason}
            onChange={e => setReason(e.target.value)}
            required
            autoFocus
          />
        </Field>
        <div className="flex gap-3 pt-2">
          <button 
            type="button" 
            onClick={onClose} 
            className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            className="flex-1 px-4 py-2 rounded bg-destructive text-destructive-foreground text-sm hover:opacity-90 transition-opacity font-medium"
          >
            Reject {type === "request" ? "Request" : "Reservation"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ── Create Librarian Account Modal ────────────────────────────
function CreateLibrarianAccountModal({ onClose, onConfirm }: {
  onClose: () => void;
  onConfirm: (email: string, name: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const validateInputs = (): boolean => {
    if (!email.trim()) {
      setError("Email is required");
      return false;
    }
    if (!name.trim()) {
      setError("Display name is required");
      return false;
    }
    if (!password) {
      setError("Password is required");
      return false;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters");
      return false;
    }
    if (!/[A-Z]/.test(password)) {
      setError("Password must contain at least one uppercase letter");
      return false;
    }
    if (!/[a-z]/.test(password)) {
      setError("Password must contain at least one lowercase letter");
      return false;
    }
    if (!/[0-9]/.test(password)) {
      setError("Password must contain at least one number");
      return false;
    }
    if (!/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password)) {
      setError("Password must contain at least one special character");
      return false;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!validateInputs()) {
      return;
    }

    setLoading(true);

    try {
      await onConfirm(email.trim(), name.trim(), password);
      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setError(err.message || "Failed to create librarian account");
    }

    setLoading(false);
  };

  return (
    <Modal title="Create New Librarian Account" onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Email */}
        <Field label="Email Address">
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(""); }}
            placeholder="librarian@example.com"
            disabled={loading || success}
            className={inputCls}
            autoFocus
            required
          />
        </Field>

        {/* Display Name */}
        <Field label="Display Name">
          <input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(""); }}
            placeholder="Full Name"
            disabled={loading || success}
            className={inputCls}
            required
          />
        </Field>

        <div className="border-t border-border my-2" />

        {/* Password */}
        <Field label="Password">
          <div className="relative">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              placeholder="Min 12 chars, A-Z, a-z, 0-9, !@#..."
              disabled={loading || success}
              className="w-full pl-10 pr-10 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        {/* Confirm Password */}
        <Field label="Confirm Password">
          <div className="relative">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type={showConfirm ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setError(""); }}
              placeholder="Confirm your password"
              disabled={loading || success}
              className="w-full pl-10 pr-10 py-2 bg-background text-foreground border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
              required
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        {/* Password requirements */}
        <div className="bg-secondary/50 rounded-md p-3 text-xs text-muted-foreground">
          <p className="font-medium mb-2">Password Requirements (ISO 27001):</p>
          <ul className="space-y-1">
            <li className={password.length >= 12 ? "text-green-600" : ""}>
              {password.length >= 12 ? "✓" : "○"} At least 12 characters
            </li>
            <li className={/[A-Z]/.test(password) ? "text-green-600" : ""}>
              {/[A-Z]/.test(password) ? "✓" : "○"} One uppercase letter (A-Z)
            </li>
            <li className={/[a-z]/.test(password) ? "text-green-600" : ""}>
              {/[a-z]/.test(password) ? "✓" : "○"} One lowercase letter (a-z)
            </li>
            <li className={/[0-9]/.test(password) ? "text-green-600" : ""}>
              {/[0-9]/.test(password) ? "✓" : "○"} One number (0-9)
            </li>
            <li className={/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password) ? "text-green-600" : ""}>
              {/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password) ? "✓" : "○"} One special character (!@#$%...)
            </li>
            <li className={password && confirmPassword && password === confirmPassword ? "text-green-600" : ""}>
              {password && confirmPassword && password === confirmPassword ? "✓" : "○"} Passwords match
            </li>
          </ul>
        </div>

        {/* Error message */}
        {error && (
          <div className="bg-destructive/10 border border-destructive/20 rounded-md p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {/* Success message */}
        {success && (
          <div className="bg-green-100 border border-green-200 rounded-md p-3 text-xs text-green-700 flex items-center gap-2">
            <CheckCircle2 size={14} /> Librarian account created successfully!
          </div>
        )}

        {/* Security note */}
        <div className="bg-blue-50 border border-blue-200 rounded-md p-3 text-xs text-blue-800">
          <p className="font-medium mb-1">Security Note:</p>
          <p>Please securely communicate the login credentials to the new librarian through a secure channel (in person, encrypted message, etc.). Do not share passwords via plain email or SMS.</p>
        </div>

        {/* Buttons */}
        <div className="flex gap-3 pt-2">
          <button 
            type="button" 
            onClick={onClose} 
            disabled={loading || success}
            className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={loading || success || !email.trim() || !name.trim() || !password || !confirmPassword}
            className="flex-1 px-4 py-2 rounded bg-primary text-primary-foreground text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Creating..." : success ? "Created!" : "Create Account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StatCard({ label, value, sub, icon: Icon, accent = false }: {
  label: string; value: string | number; sub?: string; icon: React.ElementType; accent?: boolean;
}) {
  return (
    <div className={`rounded-lg border border-border p-5 flex flex-col gap-3 ${accent ? "bg-primary text-primary-foreground" : "bg-card text-card-foreground"}`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-mono uppercase tracking-widest ${accent ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{label}</span>
        <div className={`w-8 h-8 rounded flex items-center justify-center ${accent ? "bg-white/10" : "bg-secondary"}`}>
          <Icon size={16} className={accent ? "text-primary-foreground/80" : "text-muted-foreground"} />
        </div>
      </div>
      <div>
        <p className="text-3xl font-semibold" style={{ fontFamily: "'Crimson Pro', serif" }}>{value}</p>
        {sub && <p className={`text-xs mt-1 ${accent ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{sub}</p>}
      </div>
    </div>
  );
}

// ── Settings Modal ─────────────────────────────────────────────
function SettingsModal({ onClose, darkMode, setDarkMode, currentName, onSaveName, currentEmail, currentPhone, currentPhotoURL, signInMethod }: {
  onClose: () => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  currentName: string;
  onSaveName: (name: string) => void;
  currentEmail?: string;
  currentPhone?: string;
  currentPhotoURL?: string;
  signInMethod?: string; // "password" | "google.com" | etc
}) {
  const [tab, setTab] = useState<"appearance" | "account">("appearance");
  const [name, setName] = useState(currentName);
  const [email, setEmail] = useState(currentEmail || "");
  const [phone, setPhone] = useState(currentPhone || "");
  
  // Get clean avatar URL (skip blob URLs from old uploads)
  const getCleanAvatarUrl = () => {
    if (!currentPhotoURL) return "/avatar-placeholder.jpg";
    if (currentPhotoURL.startsWith("blob:")) return "/avatar-placeholder.jpg"; // Ignore old blob URLs
    return currentPhotoURL;
  };
  
  const [avatarUrl, setAvatarUrl] = useState(getCleanAvatarUrl());
  const [avatarPreview, setAvatarPreview] = useState(getCleanAvatarUrl());
  const [avatarFile, setAvatarFile] = useState<File | null>(null); // Store the actual file
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  
  // Password change states (separate)
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passSaved, setPassSaved] = useState(false);
  const [passError, setPassError] = useState("");

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { 
      setAvatarFile(file); // Store file for later upload
      const url = URL.createObjectURL(file); 
      setAvatarPreview(url);
      setAvatarUrl(""); // Clear URL input
    }
  };
  const handleAvatarUrl = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarUrl(e.target.value); 
    setAvatarPreview(e.target.value);
    setAvatarFile(null); // Clear file if user enters URL
  };

  // Unified save for profile fields (name, phone, avatar)
  const saveProfileChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");
    setProfileSaving(true);

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Not signed in");
      }

      // Get the actual user document ID (could be counter-based like MB-000001 or Firebase UID)
      const userProfile = await getCurrentUserProfile();
      if (!userProfile) {
        throw new Error("User profile not found");
      }

      const updates: any = {};
      let hasChanges = false;

      // Save name
      if (name.trim() && name.trim() !== currentName) {
        updates.displayName = name.trim();
        onSaveName(name.trim());
        hasChanges = true;
      }

      // Save phone
      if (phone.trim() !== currentPhone) {
        updates.phone = phone.trim();
        hasChanges = true;
      }

      // Upload avatar if file was selected
      if (avatarFile) {
        const uploadedUrl = await uploadAvatar(avatarFile, userProfile.uid);
        updates.photoURL = uploadedUrl || "";
        hasChanges = true;
      } else if (avatarUrl && avatarUrl !== currentPhotoURL) {
        // Use URL if provided
        updates.photoURL = avatarUrl;
        hasChanges = true;
      }

      // Update Firestore using the correct document ID
      if (hasChanges) {
        await updateDoc(doc(db, "users", userProfile.uid), updates);
      }

      setProfileSaved(true);
      setTimeout(() => {
        setProfileSaved(false);
        // Reload page to reflect avatar changes
        if (updates.photoURL) {
          window.location.reload();
        }
      }, 1500);
    } catch (error: any) {
      console.error("❌ Failed to save profile:", error);
      setProfileError(error.message || "Failed to save changes");
    }

    setProfileSaving(false);
  };

  const savePass = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError("");
    
    // Validate inputs
    if (!oldPass || !newPass || !confirmPass) {
      setPassError("All fields are required");
      return;
    }
    
    if (newPass.length < 6) {
      setPassError("New password must be at least 6 characters");
      return;
    }
    
    if (newPass !== confirmPass) {
      setPassError("Passwords do not match");
      return;
    }
    
    try {
      await changePassword(oldPass, newPass);
      setPassSaved(true);
      setOldPass("");
      setNewPass("");
      setConfirmPass("");
      setShowOldPass(false);
      setShowNewPass(false);
      setShowConfirmPass(false);
      setTimeout(() => setPassSaved(false), 2500);
    } catch (error: any) {
      console.error("Password change error:", error);
      
      // Handle specific error cases
      if (error.code === "auth/wrong-password") {
        setPassError("Current password is incorrect");
      } else if (error.code === "auth/invalid-login-credentials" || error.message?.includes("INVALID_LOGIN_CREDENTIALS")) {
        // User may have signed in with Google and not set a password yet
        setPassError("Incorrect current password. If you signed in with Google, you may need to set a password first using 'Forgot Password'.");
      } else if (error.code === "auth/user-not-found") {
        setPassError("User not found. Please try logging in again.");
      } else if (error.code === "auth/requires-recent-login") {
        setPassError("For security, please log out and log in again before changing your password.");
      } else if (error.message) {
        setPassError(error.message);
      } else {
        setPassError("Failed to change password. Please try again.");
      }
    }
  };

  return (
    <Modal title="Settings" onClose={onClose} size="lg">
      <div className="flex flex-col gap-5 -mt-1">
        <div className="flex gap-2">
          {([
            { id: "appearance" as const, label: "Appearance", icon: Sun },
            { id: "account" as const, label: "Account", icon: Users },
          ]).map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded text-sm font-medium transition-colors ${tab === t.id ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}>
              <t.icon size={14} />{t.label}
            </button>
          ))}
        </div>

        {tab === "appearance" && (
          <div className="flex flex-col gap-4">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Theme</p>
            <div className="grid grid-cols-2 gap-3">
              {([
                { value: false, label: "Light", icon: Sun, desc: "Default light interface" },
                { value: true, label: "Dark", icon: Moon, desc: "Dark mode" },
              ] as const).map(opt => (
                <button key={String(opt.value)} onClick={() => setDarkMode(opt.value)}
                  className={`flex flex-col items-center gap-3 p-5 rounded-xl border-2 transition-all ${darkMode === opt.value ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border hover:border-primary/30 bg-card"}`}>
                  <opt.icon size={22} className={darkMode === opt.value ? "text-primary" : "text-muted-foreground"} />
                  <div className="text-center">
                    <p className={`text-sm font-semibold ${darkMode === opt.value ? "text-primary" : "text-foreground"}`}>{opt.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                  </div>
                  {darkMode === opt.value && <div className="w-2 h-2 rounded-full bg-primary" />}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "account" && (
          <div className="flex flex-col gap-6">
            <form onSubmit={saveProfileChanges} className="flex flex-col gap-6">
              {/* Avatar */}
              <div className="flex flex-col gap-3">
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Profile Photo</p>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-primary/10 border border-border flex items-center justify-center shrink-0">
                    <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex flex-col gap-2 flex-1">
                    <input className={inputCls} placeholder="https://... (paste image URL)" value={avatarUrl.startsWith("blob:") ? "" : avatarUrl} onChange={handleAvatarUrl} />
                    <button type="button" onClick={() => avatarFileRef.current?.click()}
                      className="flex items-center justify-center gap-2 px-3 py-2 rounded border border-dashed border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-secondary/50 transition-all">
                      <Upload size={13} /> Upload photo
                    </button>
                    <input ref={avatarFileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarFile} />
                  </div>
                </div>
                {avatarPreview && avatarPreview !== "/avatar-placeholder.jpg" && (
                  <button type="button" onClick={() => { setAvatarUrl("/avatar-placeholder.jpg"); setAvatarPreview("/avatar-placeholder.jpg"); }}
                    className="text-xs text-destructive hover:text-destructive/80 transition-colors w-fit">Remove photo</button>
                )}
              </div>

              <div className="border-t border-border" />

              {/* Display Name */}
              <div className="flex flex-col gap-3">
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Display Name</p>
                <input className={`${inputCls}`} value={name} onChange={e => setName(e.target.value)} placeholder="Your display name" />
              </div>

              {/* Phone Number */}
              <div className="flex flex-col gap-3">
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Phone Number</p>
                <input className={`${inputCls}`} value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 234 567 8900" type="tel" />
              </div>

              {/* Email Address */}
              <div className="flex flex-col gap-3">
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Email Address</p>
                <input className={`${inputCls}`} value={email} placeholder="your@email.com" type="email" disabled />
                <p className="text-xs text-muted-foreground">Email cannot be changed for security reasons</p>
              </div>

              {/* Save Button for Profile */}
              {profileError && <p className="text-xs text-destructive font-mono bg-destructive/10 p-2 rounded border border-destructive/20">{profileError}</p>}
              {profileSaved && <p className="text-xs text-emerald-600 font-medium flex items-center gap-1.5"><CheckCircle2 size={12} /> Profile updated successfully!</p>}
              
              <button type="submit" disabled={profileSaving} className="px-4 py-2.5 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium w-fit disabled:opacity-40 disabled:cursor-not-allowed">
                {profileSaving ? "Saving..." : "Save Changes"}
              </button>
            </form>

            <div className="border-t border-border" />

            {/* Password Change - Separate form with its own button */}
            <form onSubmit={savePass} className="flex flex-col gap-3">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Change Password</p>
            <Field label="Current Password">
              <div className="relative">
                <input className={inputCls} type={showOldPass ? "text" : "password"} placeholder="••••••••" value={oldPass} onChange={e => { setOldPass(e.target.value); setPassError(""); }} autoComplete="current-password" />
                <button
                    type="button"
                    onClick={() => setShowOldPass(!showOldPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showOldPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              <Field label="New Password">
                <div className="relative">
                  <input className={inputCls} type={showNewPass ? "text" : "password"} placeholder="••••••••" value={newPass} onChange={e => { setNewPass(e.target.value); setPassError(""); }} autoComplete="new-password" />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              <Field label="Confirm New Password">
                <div className="relative">
                  <input className={inputCls} type={showConfirmPass ? "text" : "password"} placeholder="••••••••" value={confirmPass} onChange={e => { setConfirmPass(e.target.value); setPassError(""); }} autoComplete="new-password" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showConfirmPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              {passError && <p className="text-xs text-destructive font-mono bg-destructive/10 p-2 rounded border border-destructive/20">{passError}</p>}
              {passSaved && <p className="text-xs text-emerald-600 font-medium flex items-center gap-1.5"><CheckCircle2 size={12} /> Password updated successfully!</p>}
              <button type="submit" className="px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium w-fit">Update Password</button>
            </form>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Book Detail Modal ─────────────────────────────────────────
function BookDetailModal({ book, memberId, borrowRequests, reservations, loans, onClose, onRequestBorrow, onReserve, onCancelRequest, onCancelReservation }: {
  book: Book; memberId: string;
  borrowRequests: BorrowRequest[]; reservations: Reservation[]; loans: Loan[];
  onClose: () => void;
  onRequestBorrow: (bookId: string) => void;
  onReserve: (bookId: string) => void;
  onCancelRequest: (reqId: string) => void;
  onCancelReservation: (resId: string) => void;
}) {
  const myRequest = borrowRequests.find(r => r.bookId === book.id && r.memberId === memberId && (r.status === "pending" || r.status === "accepted"));
  const myReservation = reservations.find(r => r.bookId === book.id && r.memberId === memberId && (r.status === "waiting" || r.status === "ready"));
  const myActiveLoan = loans.find(l => l.bookId === book.id && l.memberId === memberId && (l.status === "active" || l.status === "overdue"));
  const queueForBook = reservations.filter(r => r.bookId === book.id && r.status === "waiting").sort((a, b) => a.queuePosition - b.queuePosition);
  
  // Count ALL pending requests and reservations for this member
  const totalPendingRequests = borrowRequests.filter(r => r.memberId === memberId && (r.status === "pending" || r.status === "accepted")).length;
  const totalPendingReservations = reservations.filter(r => r.memberId === memberId && (r.status === "waiting" || r.status === "ready")).length;
  
  // Get clean cover URL (skip blob URLs from old uploads)
  const getCoverUrl = () => {
    if (!book.cover) return "/book-cover-placeholder.png";
    if (book.cover.startsWith("blob:")) return "/book-cover-placeholder.png"; // Ignore old blob URLs
    return book.cover;
  };

  return (
    <Modal title="" onClose={onClose} size="lg">
      <div className="flex flex-col gap-6 -mt-2">
        <div className="flex justify-center">
          <div className="w-36 h-52 rounded-xl overflow-hidden bg-secondary shadow-lg">
            <img src={getCoverUrl()} alt={book.title} className="w-full h-full object-cover" />
          </div>
        </div>
        <div className="text-center">
          <h2 className="text-2xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{book.title}</h2>
          <p className="text-muted-foreground mt-1">{book.author} · {book.year}</p>
          <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
            {book.genre.split(',').map((g, i) => (
              <span key={i} className="px-2.5 py-1 rounded bg-secondary text-xs text-muted-foreground">{g.trim()}</span>
            ))}
            <span className={`px-2.5 py-1 rounded text-xs font-mono font-medium ${book.available > 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
              {book.available > 0 ? `${book.available} available` : "All copies out"}
            </span>
          </div>
          {queueForBook.length > 0 && (
            <p className="text-xs text-muted-foreground mt-2">{queueForBook.length} person{queueForBook.length > 1 ? "s" : ""} in queue</p>
          )}
        </div>
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">About this book</p>
          <p className={`text-sm leading-relaxed ${book.synopsis ? "text-foreground" : "text-muted-foreground"}`}>
            {book.synopsis || "No description available for this title."}
          </p>
        </div>
        <div className="flex gap-3 pt-1 border-t border-border">
          {myActiveLoan ? (
            <div className="flex-1 flex flex-col gap-2">
              <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <BookMarked size={14} className="text-emerald-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-emerald-800">Currently Borrowed</p>
                  <p className="text-xs text-emerald-600">Due {formatDate(parseDate(myActiveLoan.due))}</p>
                </div>
                <StatusBadge status={myActiveLoan.status} />
              </div>
            </div>
          ) : book.available > 0 ? (
            myRequest ? (
              <div className="flex-1 flex flex-col gap-2">
                <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-blue-50 border border-blue-200">
                  <Clock size={14} className="text-blue-600 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-blue-800">Request {myRequest.status}</p>
                    {myRequest.pickupBy && <p className="text-xs text-blue-600">Pick up by {formatDate(parseDate(myRequest.pickupBy))}</p>}
                  </div>
                  <StatusBadge status={myRequest.status} />
                </div>
                {myRequest.status === "pending" && (
                  <button onClick={() => { onCancelRequest(myRequest.id); onClose(); }}
                    className="w-full py-2 rounded border border-destructive/30 text-destructive text-sm hover:bg-destructive/10 transition-colors">
                    Cancel Request
                  </button>
                )}
              </div>
            ) : (
              <button onClick={() => { onRequestBorrow(book.id); onClose(); }}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
                <Send size={14} /> Request to Borrow {totalPendingRequests > 0 && `(${totalPendingRequests})`}
              </button>
            )
          ) : (
            myReservation ? (
              <div className="flex-1 flex flex-col gap-2">
                <div className={`flex items-center gap-2 px-4 py-3 rounded-lg border ${myReservation.status === "ready" ? "bg-emerald-50 border-emerald-200" : "bg-amber-50 border-amber-200"}`}>
                  <BellRing size={14} className={myReservation.status === "ready" ? "text-emerald-600" : "text-amber-600"} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${myReservation.status === "ready" ? "text-emerald-800" : "text-amber-800"}`}>
                      {myReservation.status === "ready" ? "Book is ready for pickup!" : `#${myReservation.queuePosition} in queue`}
                    </p>
                    {myReservation.claimBy && <p className={`text-xs ${myReservation.status === "ready" ? "text-emerald-600" : "text-amber-600"}`}>Claim by {formatDate(parseDate(myReservation.claimBy))}</p>}
                  </div>
                  <StatusBadge status={myReservation.status} />
                </div>
                <button onClick={() => { onCancelReservation(myReservation.id); onClose(); }}
                  className="w-full py-2 rounded border border-destructive/30 text-destructive text-sm hover:bg-destructive/10 transition-colors">
                  Cancel Reservation
                </button>
              </div>
            ) : (
              <button onClick={() => { onReserve(book.id); onClose(); }}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg bg-accent text-accent-foreground text-sm font-medium hover:opacity-90 transition-opacity">
                <Bookmark size={14} /> Reserve Book {totalPendingReservations > 0 && `(${totalPendingReservations})`}
              </button>
            )
          )}
        </div>
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// ADMIN COMPONENTS
// ══════════════════════════════════════════════════════════════

function UserMenu({ currentUser, onLogout, onOpenSettings, notifications, onMarkAllRead, onMarkAsRead, adminName, onNavigate }: {
  currentUser: User;
  onLogout: () => void;
  onOpenSettings: () => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkAsRead: (notificationId: string) => void;
  adminName: string;
  onNavigate?: (view: View) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nRef = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  useClickOutside(nRef, () => setShowNotifs(false));

  const libNotifs = notifications.filter(n => n.to === "librarian");
  const unread = libNotifs.filter(n => !n.read).length;
  const nameInitials = adminName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
  const roleLabel = currentUser.role === 'admin' ? 'Head Librarian' : 'Librarian';
  
  // Get avatar from currentUser (photoURL stored in Firestore)
  const avatarUrl = (currentUser as any).photoURL || "/avatar-placeholder.jpg";

  const handleNotificationClick = (notification: AppNotification) => {
    // Mark this notification as read
    if (!notification.read) {
      onMarkAsRead(notification.id);
    }
    
    setShowNotifs(false);
    // Navigate to Requests tab for new request notifications
    if (onNavigate && notification.type === "new_request") {
      onNavigate("requests");
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="relative" ref={nRef}>
        <button onClick={() => setShowNotifs(v => !v)} className="relative p-2 rounded hover:bg-secondary transition-colors">
          <Bell size={16} className="text-muted-foreground" />
          {unread > 0 && <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-destructive-foreground text-xs rounded-full flex items-center justify-center font-bold">!</span>}
        </button>
        {showNotifs && (
          <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <p className="text-sm font-medium text-foreground">Notifications</p>
              {unread > 0 && <button onClick={onMarkAllRead} className="text-xs text-muted-foreground hover:text-primary transition-colors font-mono">Mark all read</button>}
            </div>
            <div className="max-h-72 overflow-y-auto [&::-webkit-scrollbar]:hidden">
              {libNotifs.length === 0
                ? <p className="text-sm text-muted-foreground px-4 py-6 text-center">No notifications.</p>
                : libNotifs.slice().reverse().map(n => (
                  <div 
                    key={n.id} 
                    onClick={() => handleNotificationClick(n)}
                    className={`px-4 py-3 border-b border-border last:border-0 cursor-pointer hover:bg-secondary/50 transition-colors ${!n.read ? "bg-primary/5" : ""}`}
                  >
                    <p className="text-xs text-foreground leading-relaxed">{n.message}</p>
                    <p className="text-xs text-muted-foreground font-mono mt-1">{n.createdAt}</p>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
      <div className="w-px h-6 bg-border" />
      <div className="relative" ref={ref}>
        <button onClick={() => setOpen(v => !v)} className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-secondary transition-colors">
          <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center text-xs font-semibold text-primary-foreground overflow-hidden">
            <img src={avatarUrl} alt={adminName} className="w-full h-full object-cover" />
          </div>
          <div className="text-left hidden sm:block">
            <p className="text-xs font-medium text-foreground leading-none">{adminName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{roleLabel}</p>
          </div>
          <ChevronDown size={13} className={`text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="absolute right-0 top-full mt-2 w-56 bg-card border border-border rounded-xl shadow-xl py-1.5 z-50">
            <div className="px-4 py-3 border-b border-border mb-1">
              <p className="text-sm font-medium text-foreground">{adminName}</p>
              <p className="text-xs text-muted-foreground mt-1">{currentUser.email}</p>
              <p className="text-xs text-primary mt-1.5">{roleLabel}</p>
            </div>
            <button onClick={() => { setOpen(false); onOpenSettings(); }} className="w-full flex items-center gap-3 px-4 py-2 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
              <Settings size={14} />
              <span className="text-sm">Settings</span>
            </button>
            <div className="border-t border-border mt-1 pt-1">
              <button onClick={() => { setOpen(false); onLogout(); }} className="w-full flex items-center gap-3 px-4 py-2 text-destructive hover:bg-destructive/10 transition-colors">
                <LogOut size={14} />
                <span className="text-sm">Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AddBookModal({ onClose, onAdd, bookCount }: {
  onClose: () => void;
  onAdd: (b: Book) => Promise<boolean>;
  bookCount: number;
}) {
  const [form, setForm] = useState({ title: "", author: "", year: "", copies: "", dewey: "", cover: "", synopsis: "" });
  const [selectedGenres, setSelectedGenres] = useState<string[]>(["Fiction"]);
  const [customGenre, setCustomGenre] = useState("");
  const [showGenrePicker, setShowGenrePicker] = useState(false);
  const [coverPreview, setCoverPreview] = useState("/book-cover-placeholder.png");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const genrePickerRef = useRef<HTMLDivElement>(null);
  
  useClickOutside(genrePickerRef, () => setShowGenrePicker(false));
  
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      const url = URL.createObjectURL(file);
      setCoverPreview(url);
      setForm(f => ({ ...f, cover: "" }));
    }
  };

  const handleCoverUrl = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, cover: e.target.value }));
    setCoverPreview(e.target.value);
    setCoverFile(null);
  };

  const toggleGenre = (genre: string) => {
    if (genre === "Other") {
      // Don't toggle "Other", just let user type custom genre
      return;
    }
    setSelectedGenres(prev => 
      prev.includes(genre) 
        ? prev.filter(g => g !== genre)
        : [...prev, genre]
    );
  };

  const addCustomGenre = () => {
    if (customGenre.trim() && !selectedGenres.includes(customGenre.trim())) {
      setSelectedGenres(prev => [...prev, customGenre.trim()]);
      setCustomGenre("");
    }
  };

  const removeGenre = (genre: string) => {
    setSelectedGenres(prev => prev.filter(g => g !== genre));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.author || !form.copies) return;
    if (selectedGenres.length === 0) {
      setError("Please select at least one genre");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const bookId = `LB-0${51 + bookCount}`;
      
      let coverUrl = form.cover;
      if (coverFile) {
        coverUrl = await uploadBookCover(coverFile, bookId);
      }
      
      // Join multiple genres with comma
      const genreString = selectedGenres.join(", ");
      
      await onAdd({
        id: bookId,
        title: form.title, 
        author: form.author, 
        genre: genreString,
        year: parseInt(form.year) || new Date().getFullYear(),
        copies: parseInt(form.copies) || 1,
        available: parseInt(form.copies) || 1,
        dewey: form.dewey || "—",
        cover: coverUrl || undefined,
        synopsis: form.synopsis || undefined,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to add book. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Add New Book" onClose={onClose} size="lg">
      <form onSubmit={submit} className="flex flex-col gap-5">
        {/* Cover Photo Section - Centered */}
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="w-36 h-52 rounded-xl overflow-hidden bg-secondary shadow-lg border border-border">
            <img src={coverPreview || "/book-cover-placeholder.png"} alt="Cover preview" className="w-full h-full object-cover" />
          </div>
          
          <div className="flex flex-col gap-2 w-full max-w-xs">
            <input className={`${inputCls} text-center`} placeholder="Paste image URL" value={form.cover.startsWith("blob:") ? "" : form.cover} onChange={handleCoverUrl} disabled={submitting} />
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted-foreground font-mono">or</span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={submitting}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-dashed border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-secondary/50 transition-all disabled:opacity-50">
              <Upload size={15} /> Upload from computer
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
            {coverPreview && (
              <button type="button" onClick={() => { setForm(f => ({ ...f, cover: "" })); setCoverPreview(""); }}
                className="text-xs text-destructive hover:text-destructive/80 transition-colors">
                Remove cover
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-border" />

        {/* Book Details */}
        <Field label="Title"><input className={inputCls} placeholder="Book title" value={form.title} onChange={set("title")} required disabled={submitting} /></Field>
        <Field label="Author"><input className={inputCls} placeholder="Author name" value={form.author} onChange={set("author")} required disabled={submitting} /></Field>
        
        <div className="grid grid-cols-2 gap-4">
          {/* Genre Picker with Multiple Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Genres</label>
            <div className="relative" ref={genrePickerRef}>
              <button
                type="button"
                onClick={() => setShowGenrePicker(!showGenrePicker)}
                disabled={submitting}
                className="w-full px-3 py-2 rounded border border-border bg-input-background text-sm text-foreground text-left flex items-center justify-between hover:border-primary/50 transition-colors disabled:opacity-50"
              >
                <span className="truncate">
                  {selectedGenres.length === 0 ? "Select genres..." : `${selectedGenres.length} selected`}
                </span>
                <ChevronDown size={14} className={`transition-transform ${showGenrePicker ? "rotate-180" : ""}`} />
              </button>
              
              {showGenrePicker && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg z-20 max-h-64 overflow-y-auto">
                  <div className="p-2 space-y-1">
                    {GENRES.filter(g => g !== "Other").map(genre => (
                      <label key={genre} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-secondary cursor-pointer transition-colors">
                        <input
                          type="checkbox"
                          checked={selectedGenres.includes(genre)}
                          onChange={() => toggleGenre(genre)}
                          className="rounded border-border"
                          disabled={submitting}
                        />
                        <span className="text-sm text-foreground">{genre}</span>
                      </label>
                    ))}
                    
                    {/* Custom Genre Input */}
                    <div className="border-t border-border mt-2 pt-2 px-3 pb-2">
                      <p className="text-xs text-muted-foreground mb-2">Other (custom):</p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customGenre}
                          onChange={(e) => setCustomGenre(e.target.value)}
                          onKeyPress={(e) => e.key === "Enter" && (e.preventDefault(), addCustomGenre())}
                          placeholder="Type custom genre..."
                          className="flex-1 px-2 py-1.5 rounded border border-border bg-background text-sm"
                          disabled={submitting}
                        />
                        <button
                          type="button"
                          onClick={addCustomGenre}
                          disabled={!customGenre.trim() || submitting}
                          className="px-3 py-1.5 rounded bg-primary text-primary-foreground text-sm hover:opacity-90 transition-opacity disabled:opacity-40"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            {/* Selected Genres Tags */}
            {selectedGenres.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1">
                {selectedGenres.map(genre => (
                  <span key={genre} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-secondary text-xs text-foreground">
                    {genre}
                    <button
                      type="button"
                      onClick={() => removeGenre(genre)}
                      disabled={submitting}
                      className="hover:text-destructive transition-colors"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
          
          <Field label="Year"><input className={inputCls} placeholder="e.g. 1984" value={form.year} onChange={set("year")} type="number" disabled={submitting} /></Field>
        </div>
        <Field label="Copies"><input className={inputCls} placeholder="1" value={form.copies} onChange={set("copies")} type="number" min="1" required disabled={submitting} /></Field>

        <Field label="Synopsis">
          <textarea className={`${inputCls} resize-none`} placeholder="Brief description of the book..." value={form.synopsis} onChange={set("synopsis")} rows={3} disabled={submitting} />
        </Field>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={submitting} className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50">
            {submitting ? "Adding…" : "Add Book"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditBookModal({ book, onClose, onSave, currentUser }: {
  book: Book;
  onClose: () => void;
  onSave: () => void;
  currentUser: User;
}) {
  const [form, setForm] = useState({ 
    title: book.title, 
    author: book.author, 
    genre: book.genre,
    year: book.year.toString(), 
    copies: book.copies.toString(), 
    available: book.available.toString(),
    dewey: book.dewey,
    cover: book.cover || "",
    synopsis: book.synopsis || "",
  });
  
  // Use a clean initial preview (skip blob URLs from database)
  const getInitialPreview = () => {
    if (!book.cover) return "/book-cover-placeholder.png";
    if (book.cover.startsWith("blob:")) return "/book-cover-placeholder.png"; // Ignore old blob URLs
    if (book.cover.startsWith("data:image")) return book.cover; // Base64 is OK
    return book.cover; // Regular URL is OK
  };
  
  const [coverPreview, setCoverPreview] = useState(getInitialPreview());
  const [coverFile, setCoverFile] = useState<File | null>(null); // Store the actual file
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  
  // Log the initial book cover for debugging
  useEffect(() => {
  }, []);
  
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file); // Store file for later upload
      const url = URL.createObjectURL(file);
      setCoverPreview(url);
      setForm(f => ({ ...f, cover: "" })); // Clear URL input
    }
  };

  const handleCoverUrl = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, cover: e.target.value }));
    setCoverPreview(e.target.value);
    setCoverFile(null); // Clear file if user enters URL
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.author || !form.copies || !form.available) return;
    setError("");
    setSubmitting(true);
    try {
      // Upload new cover image if file was selected
      let coverUrl = form.cover; // Use URL if provided
      if (coverFile) {
        // Delete old cover if it exists and is a Firebase Storage URL
        if (book.cover) {
          await deleteImage(book.cover);
        }
        coverUrl = await uploadBookCover(coverFile, book.id);
      }
      
      
      await updateBookInFirebase(
        book.id,
        {
          title: form.title,
          author: form.author,
          genre: form.genre,
          year: parseInt(form.year) || new Date().getFullYear(),
          copies: parseInt(form.copies) || 1,
          available: parseInt(form.available) || 0,
          dewey: form.dewey,
          isbn: undefined,
          cover: coverUrl || "",  // Use empty string instead of undefined so it updates
          synopsis: form.synopsis || undefined,
        } as any,
        currentUser.uid,
        currentUser.displayName
      );
      onSave();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to update book. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Edit Book" onClose={onClose} size="lg">
      <form onSubmit={submit} className="flex flex-col gap-5">
        {/* Cover Photo Section - Top Center */}
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="w-36 h-52 rounded-xl overflow-hidden bg-secondary shadow-lg border border-border">
            <img src={coverPreview || "/book-cover-placeholder.png"} alt="Cover preview" className="w-full h-full object-cover" />
          </div>
          
          <div className="flex flex-col gap-2 w-full max-w-xs">
            <input className={`${inputCls} text-center`} placeholder="Paste image URL" value={form.cover.startsWith("blob:") ? "" : form.cover} onChange={handleCoverUrl} disabled={submitting} />
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted-foreground font-mono">or</span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={submitting}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-dashed border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-secondary/50 transition-all disabled:opacity-50">
              <Upload size={15} /> Upload from computer
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
            {coverPreview && (
              <button type="button" onClick={() => { setForm(f => ({ ...f, cover: "" })); setCoverPreview(""); }}
                className="text-xs text-destructive hover:text-destructive/80 transition-colors">
                Remove cover
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-border" />

        {/* Book Details */}
        <Field label="Title"><input className={inputCls} placeholder="Book title" value={form.title} onChange={set("title")} required disabled={submitting} /></Field>
        <Field label="Author"><input className={inputCls} placeholder="Author name" value={form.author} onChange={set("author")} required disabled={submitting} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Genre"><select className={inputCls} value={form.genre} onChange={set("genre")} disabled={submitting}>{GENRES.map(g => <option key={g}>{g}</option>)}</select></Field>
          <Field label="Year"><input className={inputCls} placeholder="e.g. 1984" value={form.year} onChange={set("year")} type="number" disabled={submitting} /></Field>
        </div>
        <Field label="Synopsis">
          <textarea className={`${inputCls} resize-none`} placeholder="Brief description of the book..." value={form.synopsis} onChange={set("synopsis")} rows={4} disabled={submitting} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Total Copies"><input className={inputCls} placeholder="1" value={form.copies} onChange={set("copies")} type="number" min="1" required disabled={submitting} /></Field>
          <Field label="Available"><input className={inputCls} placeholder="0" value={form.available} onChange={set("available")} type="number" min="0" required disabled={submitting} /></Field>
        </div>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={submitting} className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50">
            {submitting ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AddMemberModal({ onClose, onAdd }: { onClose: () => void; onAdd: (m: Member) => Promise<boolean> }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.phone) return;
    setError("");
    setSubmitting(true);
    try {
      await onAdd({
        id: `MB-${300 + Math.floor(Math.random() * 100)}`, name: form.name, email: form.email,
        phone: form.phone, joined: todayStr(), loans: 0, active: 0, status: "active",
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to register member. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Register New Member" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Full Name"><input className={inputCls} placeholder="Member full name" value={form.name} onChange={set("name")} required disabled={submitting} /></Field>
        <Field label="Email Address"><input className={inputCls} placeholder="email@example.com" type="email" value={form.email} onChange={set("email")} required disabled={submitting} /></Field>
        <Field label="Phone Number"><input className={inputCls} placeholder="+1 234 567 8900" type="tel" value={form.phone} onChange={set("phone")} required disabled={submitting} /></Field>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={submitting} className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50">
            {submitting ? "Registering…" : "Register Member"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function IssueLoanModal({ books, members, onClose, onAdd }: {
  books: Book[]; members: Member[]; onClose: () => void; onAdd: (l: Loan) => Promise<boolean>;
}) {
  const [memberId, setMemberId] = useState("");
  const [bookId, setBookId] = useState("");
  const [due, setDue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = members.find(m => m.id === memberId);
    const book = books.find(b => b.id === bookId);
    if (!member || !book || !due) return;
    setError("");
    setSubmitting(true);
    try {
      await onAdd({
        id: `LN-${2855 + Math.floor(Math.random() * 100)}`, member: member.name, memberId: member.id,
        book: book.title, bookId: book.id, due, issued: todayStr(), status: "active",
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to issue loan. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Issue Borrow" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Member">
          <select className={inputCls} value={memberId} onChange={e => setMemberId(e.target.value)} required disabled={submitting}>
            <option value="">Select member…</option>
            {members.filter(m => m.status !== "suspended").map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Field>
        <Field label="Book">
          <select className={inputCls} value={bookId} onChange={e => setBookId(e.target.value)} required disabled={submitting}>
            <option value="">Select book…</option>
            {books.filter(b => b.available > 0).map(b => <option key={b.id} value={b.id}>{b.title} ({b.available} avail.)</option>)}
          </select>
        </Field>
        <Field label="Due Date"><input className={inputCls} type="date" value={due} onChange={e => setDue(e.target.value)} required min={todayStr()} disabled={submitting} /></Field>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={submitting} className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50">
            {submitting ? "Issuing…" : "Issue Borrow"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AcceptRequestModal({ request, onClose, onAccept }: {
  request: BorrowRequest; onClose: () => void; onAccept: (id: string, pickupBy: string) => Promise<boolean>;
}) {
  const defaultPickup = addDays(todayStr(), 3);
  const [pickupBy, setPickupBy] = useState(defaultPickup);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleAccept = async () => {
    setError("");
    setSubmitting(true);
    try {
      await onAccept(request.id, pickupBy);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to accept request. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Accept Borrow Request" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="p-4 bg-secondary/60 rounded-lg">
          <p className="text-sm font-medium text-foreground">{request.memberName}</p>
          <p className="text-xs text-muted-foreground mt-1">is requesting to borrow</p>
          <p className="text-base font-semibold text-foreground mt-1" style={{ fontFamily: "'Crimson Pro', serif" }}>{request.bookTitle}</p>
        </div>
        <Field label="Pickup Deadline">
          <input className={inputCls} type="date" value={pickupBy} onChange={e => setPickupBy(e.target.value)} min={todayStr()} disabled={submitting} />
          <p className="text-xs text-muted-foreground">Member must pick up the book by this date.</p>
        </Field>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex gap-3">
          <button onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50">Cancel</button>
          <button onClick={handleAccept} disabled={submitting}
            className="flex-1 px-4 py-2 rounded bg-emerald-600 text-white text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50">
            {submitting ? "Accepting…" : "Accept & Notify"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// Confirmation modal for admin receiving a returned book
function AdminConfirmReturnModal({ loan, onClose, onConfirm }: {
  loan: Loan;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const days = daysUntil(loan.due);
  const isOverdue = loan.status === "overdue";
  const isEarly = days > 0;

  return (
    <Modal title="Confirm Book Received" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="bg-secondary/50 p-4 rounded-lg">
          <p className="text-sm font-medium text-foreground mb-2">Return Details:</p>
          <p className="text-sm text-foreground font-semibold">{loan.book}</p>
          <p className="text-xs text-muted-foreground mt-1">Member: {loan.member}</p>
          <p className="text-xs text-muted-foreground">Loan ID: {loan.id}</p>
          <p className="text-xs text-muted-foreground">Due Date: {formatDate(parseDate(loan.due))}</p>
        </div>

        {isEarly && (
          <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
            <p className="text-xs text-emerald-700">
              <span className="font-semibold">Early Return:</span> The member returned this book {days} day{days !== 1 ? 's' : ''} before the due date.
            </p>
          </div>
        )}

        {isOverdue && (
          <div className="bg-red-50 border border-red-200 p-3 rounded-lg">
            <p className="text-xs text-red-600">
              <span className="font-semibold">Overdue Return:</span> This book was due {Math.abs(days)} day{Math.abs(days) !== 1 ? 's' : ''} ago.
            </p>
          </div>
        )}

        <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
          <p className="text-xs text-blue-700">
            The member has requested to return this book. Please confirm you have physically received the book before proceeding.
          </p>
        </div>

        <div className="flex gap-2 mt-2">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded bg-card border border-border text-foreground text-sm hover:bg-secondary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="flex-1 px-4 py-2 rounded bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors"
          >
            Confirm Received
          </button>
        </div>
      </div>
    </Modal>
  );
}

// Confirmation modal for marking loan as overdue
function MarkOverdueModal({ loan, onClose, onConfirm }: {
  loan: Loan;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const days = daysUntil(loan.due);
  const isNotYetOverdue = days >= 0;

  return (
    <Modal title="Mark Borrow as Overdue" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="bg-secondary/50 p-4 rounded-lg">
          <p className="text-sm font-medium text-foreground mb-2">Borrow Details:</p>
          <p className="text-sm text-foreground font-semibold">{loan.book}</p>
          <p className="text-xs text-muted-foreground mt-1">Member: {loan.member}</p>
          <p className="text-xs text-muted-foreground">Borrow ID: {loan.id}</p>
          <p className="text-xs text-muted-foreground">Due Date: {formatDate(parseDate(loan.due))}</p>
        </div>

        {isNotYetOverdue && (
          <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg">
            <p className="text-xs text-amber-700">
              <span className="font-semibold">Not Yet Overdue:</span> This borrow still has {days} day{days !== 1 ? 's' : ''} remaining before the due date.
            </p>
          </div>
        )}

        <div className="bg-red-50 border border-red-200 p-3 rounded-lg">
          <p className="text-xs text-red-600">
            Marking this borrow as overdue will notify the member and update their status. This action can be reversed if needed.
          </p>
        </div>

        <div className="flex gap-2 mt-2">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded bg-card border border-border text-foreground text-sm hover:bg-secondary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="flex-1 px-4 py-2 rounded bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors"
          >
            Mark as Overdue
          </button>
        </div>
      </div>
    </Modal>
  );
}

// Confirmation modal for returning a book (member-side)
function ReturnLoanConfirmModal({ loan, onClose, onConfirm }: {
  loan: Loan;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const days = daysUntil(loan.due);
  const isOverdue = loan.status === "overdue";
  const isEarly = days > 0;

  return (
    <Modal title="Request Book Return" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="bg-secondary/50 p-4 rounded-lg">
          <p className="text-sm font-medium text-foreground mb-2">Book Details:</p>
          <p className="text-sm text-foreground font-semibold">{loan.book}</p>
          <p className="text-xs text-muted-foreground mt-1">Due: {formatDate(parseDate(loan.due))}</p>
        </div>

        {isEarly && (
          <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
            <p className="text-xs text-emerald-700">
              <span className="font-semibold">Early Return:</span> You're returning this book {days} day{days !== 1 ? 's' : ''} early.
            </p>
          </div>
        )}

        {isOverdue && (
          <div className="bg-red-50 border border-red-200 p-3 rounded-lg">
            <p className="text-xs text-red-600">
              <span className="font-semibold">Overdue:</span> This book was due {Math.abs(days)} day{Math.abs(days) !== 1 ? 's' : ''} ago.
            </p>
          </div>
        )}

        <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
          <p className="text-xs text-blue-700">
            This will send a return request to the librarian. Please return the physical book to the library.
          </p>
        </div>

        <div className="flex gap-2 mt-2">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded bg-card border border-border text-foreground text-sm hover:bg-secondary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="flex-1 px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Request Return
          </button>
        </div>
      </div>
    </Modal>
  );
}

function DeleteBookModal({ book, onClose, onConfirm }: { book: Book; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal title="Delete Book" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 p-4 rounded-lg bg-destructive/10 border border-destructive/20">
          <AlertCircle size={18} className="text-destructive shrink-0 mt-0.5" />
          <div>
            <p className="text-sm text-foreground font-medium">Are you sure you want to delete this book?</p>
            <p className="text-xs text-muted-foreground mt-1">This action cannot be undone. The book will be permanently removed from the catalog.</p>
          </div>
        </div>
        <div className="p-3 rounded-lg bg-secondary border border-border">
          <p className="text-sm font-semibold text-foreground">{book.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{book.author} · {book.year}</p>
        </div>
        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
          <button onClick={onConfirm} className="flex-1 px-4 py-2 rounded bg-destructive text-destructive-foreground text-sm hover:opacity-90 transition-opacity font-medium">Delete Book</button>
        </div>
      </div>
    </Modal>
  );
}

function AdminBookDetailModal({ book, onClose, onEdit, onDelete }: { book: Book; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  return (
    <Modal title="" onClose={onClose} size="lg">
      <div className="flex flex-col gap-6 -mt-2">
        {/* Cover Photo - Top Center */}
        <div className="flex justify-center">
          <div className="w-36 h-52 rounded-xl overflow-hidden bg-secondary shadow-lg">
            {book.cover
              ? <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
              : <div className="w-full h-full flex items-center justify-center"><BookOpen size={40} className="text-muted-foreground/30" /></div>}
          </div>
        </div>

        {/* Book Information */}
        <div className="text-center">
          <h2 className="text-2xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{book.title}</h2>
          <p className="text-muted-foreground mt-1">{book.author} · {book.year}</p>
          <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
            {book.genre.split(',').map((g, i) => (
              <span key={i} className="px-2.5 py-1 rounded bg-secondary text-xs text-muted-foreground">{g.trim()}</span>
            ))}
            <span className={`px-2.5 py-1 rounded text-xs font-mono font-medium ${book.available > 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
              {book.available > 0 ? `${book.available} available` : "All copies out"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-2 font-mono">ID: {book.id}</p>
        </div>

        {/* Synopsis */}
        {book.synopsis && (
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Synopsis</p>
            <p className="text-sm text-foreground leading-relaxed">{book.synopsis}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-3 pt-1 border-t border-border">
          <button onClick={onEdit} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg bg-accent text-accent-foreground text-sm font-medium hover:opacity-90 transition-opacity">
            <Edit size={14} /> Edit Book
          </button>
          <button onClick={onDelete} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg border border-destructive/30 text-destructive text-sm hover:bg-destructive/10 transition-colors font-medium">
            <Trash2 size={14} /> Delete Book
          </button>
        </div>
      </div>
    </Modal>
  );
}

function DeleteMemberModal({ member, onClose, onConfirm }: {
  member: Member; onClose: () => void; onConfirm: (member: Member) => Promise<boolean>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleConfirm = async () => {
    setError("");
    setSubmitting(true);
    try {
      await onConfirm(member);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to delete member. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Delete Member" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-4 p-4 bg-destructive/8 border border-destructive/20 rounded-lg">
          <div className="w-9 h-9 rounded-full bg-destructive/15 flex items-center justify-center shrink-0"><Trash2 size={16} className="text-destructive" /></div>
          <div>
            <p className="text-sm font-medium text-foreground">{member.name}</p>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">{member.id} · {member.email}</p>
            <p className="text-xs text-muted-foreground mt-2">This will permanently remove the member and all records. This action cannot be undone.</p>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive leading-relaxed">{error}</p>
          </div>
        )}

        <div className="flex gap-3">
          <button onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors disabled:opacity-50">Cancel</button>
          <button onClick={handleConfirm} disabled={submitting} className="flex-1 px-4 py-2 rounded bg-destructive text-destructive-foreground text-sm hover:opacity-90 transition-opacity font-medium disabled:opacity-50">
            {submitting ? "Deleting…" : "Delete Member"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function LogoutModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal title="Sign Out" onClose={onClose}>
      <p className="text-sm text-muted-foreground mb-6">Are you sure you want to sign out of Athenaeum?</p>
      <div className="flex gap-3">
        <button onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
        <button onClick={onConfirm} className="flex-1 px-4 py-2 rounded bg-destructive text-destructive-foreground text-sm hover:opacity-90 transition-opacity font-medium">Sign Out</button>
      </div>
    </Modal>
  );
}

function MemberPanel({ member, loans, onClose, onSuspend, onDelete }: {
  member: Member; loans: Loan[]; onClose: () => void; onSuspend: () => void; onDelete: () => void;
}) {
  const memberLoans = loans.filter(l => l.memberId === member.id);
  const isSuspended = member.status === "suspended";
  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-end">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-card border-l border-border flex flex-col shadow-2xl overflow-y-auto [&::-webkit-scrollbar]:hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Member Profile</p>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground"><X size={16} /></button>
        </div>
        <div className="px-6 py-6 border-b border-border">
          <div className="flex items-start gap-4">
            <div className={`w-14 h-14 rounded-full flex items-center justify-center text-lg font-semibold shrink-0 overflow-hidden ${isSuspended ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"}`}>
              <img src={(member as any).photoURL || "/avatar-placeholder.jpg"} alt={member.name} className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{member.name}</h2>
              <p className="text-xs font-mono text-muted-foreground mt-0.5">{member.id}</p>
              <div className="mt-2"><StatusBadge status={member.status} /></div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 mt-5">
            <div className="flex items-center gap-3 text-sm"><Mail size={14} className="text-muted-foreground shrink-0" /><span className="text-foreground">{member.email}</span></div>
            {member.phone && <div className="flex items-center gap-3 text-sm"><Phone size={14} className="text-muted-foreground shrink-0" /><span className="text-foreground font-mono">{member.phone}</span></div>}
            <div className="flex items-center gap-3 text-sm"><Calendar size={14} className="text-muted-foreground shrink-0" /><span className="text-foreground">Member since <span className="font-mono">{formatDateTime(member.joined)}</span></span></div>
            <div className="flex items-center gap-3 text-sm"><BookCopy size={14} className="text-muted-foreground shrink-0" /><span className="text-foreground">{member.loans} total loans · {member.active} currently active</span></div>
          </div>
        </div>
        <div className="px-6 py-5 flex-1">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Loan History</p>
          {memberLoans.length === 0
            ? <p className="text-sm text-muted-foreground">No loan records found.</p>
            : <div className="flex flex-col gap-3">{memberLoans.map(loan => (
              <div key={loan.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-secondary/50 border border-border">
                <div className="min-w-0"><p className="text-sm font-medium text-foreground truncate">{loan.book}</p><p className="text-xs font-mono text-muted-foreground mt-0.5">Due {formatDate(parseDate(loan.due))}</p></div>
                <StatusBadge status={loan.status} />
              </div>
            ))}</div>}
        </div>
        <div className="px-6 py-4 border-t border-border flex gap-3 shrink-0">
          <button onClick={onSuspend} className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border text-sm font-medium transition-colors ${isSuspended ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"}`}>
            {isSuspended ? <><ShieldCheck size={14} /> Reinstate</> : <><ShieldOff size={14} /> Suspend</>}
          </button>
          <button onClick={onDelete} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-destructive/30 bg-destructive/8 text-destructive text-sm font-medium hover:bg-destructive/15 transition-colors">
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

function MemberRowMenu({ member, onSuspend, onDelete, onView }: { member: Member; onSuspend: () => void; onDelete: () => void; onView: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const isSuspended = member.status === "suspended";
  return (
    <div className="relative" ref={ref}>
      <button onClick={e => { e.stopPropagation(); setOpen(v => !v); }} className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"><MoreHorizontal size={15} /></button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-44 bg-card border border-border rounded-lg shadow-xl py-1 z-50">
          <button onClick={() => { setOpen(false); onView(); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-foreground hover:bg-secondary transition-colors"><Users size={13} /> View Profile</button>
          <button onClick={() => { setOpen(false); onSuspend(); }} className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${isSuspended ? "text-emerald-700 hover:bg-emerald-50" : "text-amber-700 hover:bg-amber-50"}`}>
            {isSuspended ? <><ShieldCheck size={13} /> Reinstate</> : <><ShieldOff size={13} /> Suspend</>}
          </button>
          <div className="border-t border-border my-1" />
          <button onClick={() => { setOpen(false); onDelete(); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"><Trash2 size={13} /> Delete Member</button>
        </div>
      )}
    </div>
  );
}

function AdminCatalogView({ search, books, onAddBook, onEditBook, onViewBook, onDeleteBook }: { 
  search: string; 
  books: Book[]; 
  onAddBook: () => void; 
  onEditBook: (book: Book) => void;
  onViewBook: (book: Book) => void;
  onDeleteBook: (book: Book) => void;
}) {
  const [genreFilter, setGenreFilter] = useState("All");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [showFilter, setShowFilter] = useState(false);
  const [showSort, setShowSort] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  useClickOutside(filterRef, () => setShowFilter(false));
  useClickOutside(sortRef, () => setShowSort(false));
  
  // Extract all unique genres from books (split multi-genre books)
  const allGenres = Array.from(
    new Set(
      books.flatMap(b => 
        b.genre.split(',').map(g => g.trim())
      )
    )
  ).sort();
  
  // Move "Other" to the end if it exists
  const otherIndex = allGenres.indexOf("Other");
  if (otherIndex > -1) {
    allGenres.splice(otherIndex, 1);
    allGenres.push("Other");
  }
  
  const genres = ["All", ...allGenres];
  
  // Filter books by genre (check if any of the book's genres match the filter)
  const filtered = books.filter(b => {
    const matchSearch = b.title.toLowerCase().includes(search.toLowerCase()) || 
                       b.author.toLowerCase().includes(search.toLowerCase()) || 
                       b.genre.toLowerCase().includes(search.toLowerCase());
    
    if (!matchSearch) return false;
    
    if (genreFilter === "All") return true;
    
    // Check if the selected genre is in the book's genre list
    const bookGenres = b.genre.split(',').map(g => g.trim());
    return bookGenres.includes(genreFilter);
  });
  
  // Sort books
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "newest") {
      // Newest first - parse the book ID to get the number (LB-051, LB-052, etc.)
      const aNum = parseInt(a.id.replace(/\D/g, '')) || 0;
      const bNum = parseInt(b.id.replace(/\D/g, '')) || 0;
      return bNum - aNum; // Descending (newest first)
    } else if (sortBy === "oldest") {
      // Oldest first
      const aNum = parseInt(a.id.replace(/\D/g, '')) || 0;
      const bNum = parseInt(b.id.replace(/\D/g, '')) || 0;
      return aNum - bNum; // Ascending (oldest first)
    } else {
      // Sort by title alphabetically
      return a.title.localeCompare(b.title);
    }
  });
  
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Book Catalog</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{books.length} titles · {books.reduce((a, b) => a + b.copies, 0)} total copies</p>
        </div>
        <div className="flex gap-2">
          {/* Sort Dropdown */}
          <div className="relative" ref={sortRef}>
            <button onClick={() => setShowSort(v => !v)} className={`flex items-center gap-2 px-3 py-2 rounded border border-border text-sm transition-colors ${showSort ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary"}`}>
              <BarChart2 size={14} /> Sort: {sortBy === "newest" ? "Newest" : sortBy === "oldest" ? "Oldest" : "A-Z"}
            </button>
            {showSort && (
              <div className="absolute top-full right-0 mt-1 bg-card border border-border rounded-lg shadow-lg py-1 z-20 min-w-36">
                <button onClick={() => { setSortBy("newest"); setShowSort(false); }} className={`w-full text-left px-4 py-2 text-sm transition-colors ${sortBy === "newest" ? "text-primary font-medium" : "text-foreground hover:bg-secondary"}`}>Newest First</button>
                <button onClick={() => { setSortBy("oldest"); setShowSort(false); }} className={`w-full text-left px-4 py-2 text-sm transition-colors ${sortBy === "oldest" ? "text-primary font-medium" : "text-foreground hover:bg-secondary"}`}>Oldest First</button>
                <button onClick={() => { setSortBy("title"); setShowSort(false); }} className={`w-full text-left px-4 py-2 text-sm transition-colors ${sortBy === "title" ? "text-primary font-medium" : "text-foreground hover:bg-secondary"}`}>Title (A-Z)</button>
              </div>
            )}
          </div>
          
          {/* Genre Filter */}
          <div className="relative" ref={filterRef}>
            <button onClick={() => setShowFilter(v => !v)} className={`flex items-center gap-2 px-3 py-2 rounded border border-border text-sm transition-colors ${showFilter || genreFilter !== "All" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary"}`}>
              <Filter size={14} /> {genreFilter === "All" ? "Genre" : genreFilter}
            </button>
            {showFilter && (
              <div className="absolute top-full right-0 mt-1 bg-card border border-border rounded-lg shadow-lg py-1 z-20 min-w-36 max-h-64 overflow-y-auto">
                {genres.map(g => <button key={g} onClick={() => { setGenreFilter(g); setShowFilter(false); }} className={`w-full text-left px-4 py-2 text-sm transition-colors ${genreFilter === g ? "text-primary font-medium" : "text-foreground hover:bg-secondary"}`}>{g}</button>)}
              </div>
            )}
          </div>
          
          <button onClick={onAddBook} className="flex items-center gap-2 px-3 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity"><Plus size={14} /> Add Book</button>
        </div>
      </div>
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-secondary/50">
            <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">ID</th>
            <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Title</th>
            <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden md:table-cell">Author</th>
            <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Genre</th>
            <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Avail.</th>
            <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Copies</th>
            <th className="px-4 py-3"></th>
          </tr></thead>
          <tbody>
            {sorted.map(book => (
              <tr key={book.id} className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors cursor-pointer" onClick={() => onViewBook(book)}>
                <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">{book.id}</td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-col">
                    <span className="font-medium text-foreground">{book.title}</span>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-muted-foreground hidden md:table-cell">{book.author}</td>
                <td className="px-4 py-3.5 hidden lg:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {book.genre.split(',').map((g, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground text-xs">{g.trim()}</span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-center"><span className={`font-mono text-sm font-medium ${book.available === 0 ? "text-destructive" : "text-emerald-700"}`}>{book.available}</span></td>
                <td className="px-4 py-3.5 text-center font-mono text-sm text-muted-foreground">{book.copies}</td>
                <td className="px-4 py-3.5">
                  <button 
                    onClick={(e) => { e.stopPropagation(); onEditBook(book); }}
                    className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-primary"
                    title="Edit book"
                  >
                    <Edit size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && <div className="px-4 py-12 text-center text-muted-foreground text-sm">No books match your search.</div>}
      </div>
    </div>
  );
}

function AdminLoansView({ search, loans, books, reservations, onIssueLoan, onReturn, onMarkOverdue, onRefresh }: {
  search: string; loans: Loan[]; books: Book[]; reservations: Reservation[];
  onIssueLoan: () => void; onReturn: (id: string) => void; onMarkOverdue: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<"all" | "active" | "overdue" | "returned">("all");
  const [confirmReturn, setConfirmReturn] = useState<Loan | null>(null);
  const [confirmOverdue, setConfirmOverdue] = useState<Loan | null>(null);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [refreshing, setRefreshing] = useState(false);
  
  // Apply sorting first
  const sortedLoans = sortOrder === "newest" ? sortLoans(loans) : [...sortLoans(loans)].reverse();
  
  // Then apply search and status filter
  const filtered = sortedLoans.filter(l => {
    const matchSearch = l.member.toLowerCase().includes(search.toLowerCase()) || l.book.toLowerCase().includes(search.toLowerCase());
    return matchSearch && (filter === "all" || l.status === filter);
  });
  
  const loanCounts = {
    all: loans.length,
    active: loans.filter(l => l.status === "active").length,
    overdue: loans.filter(l => l.status === "overdue").length,
    returned: loans.filter(l => l.status === "returned").length,
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      {confirmReturn && (
        <AdminConfirmReturnModal
          loan={confirmReturn}
          onClose={() => setConfirmReturn(null)}
          onConfirm={() => onReturn(confirmReturn.id)}
        />
      )}
      {confirmOverdue && (
        <MarkOverdueModal
          loan={confirmOverdue}
          onClose={() => setConfirmOverdue(null)}
          onConfirm={() => onMarkOverdue(confirmOverdue.id)}
        />
      )}
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Borrowed Books</h2>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 px-3 py-2 rounded bg-secondary text-secondary-foreground text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              title="Refresh borrowed books"
            >
              <RotateCcw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh
            </button>
            <button onClick={onIssueLoan} className="flex items-center gap-2 px-3 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity"><Plus size={14} /> Issue Borrow</button>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {(["all", "active", "overdue", "returned"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${filter === f ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}>{f} ({loanCounts[f]})</button>
          ))}
          <div className="ml-auto">
            <select 
              className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value as typeof sortOrder)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>
        <div className="bg-card rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-secondary/50">
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Borrow ID</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Member</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden md:table-cell">Book</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Due</th>
              <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Status</th>
              <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Action</th>
              <th className="px-4 py-3"></th>
            </tr></thead>
            <tbody>
              {filtered.map(loan => {
                const waiters = reservations.filter(r => r.bookId === loan.bookId && r.status === "waiting").length;
                return (
                  <tr key={loan.id} className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors">
                    <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">{loan.id}</td>
                    <td className="px-4 py-3.5"><div className="font-medium text-foreground">{loan.member}</div></td>
                    <td className="px-4 py-3.5 text-muted-foreground hidden md:table-cell">{loan.book}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-foreground hidden lg:table-cell">{formatDate(parseDate(loan.due))}</td>
                    <td className="px-4 py-3.5 text-center"><StatusBadge status={loan.status} /></td>
                    <td className="px-4 py-3.5 text-center hidden lg:table-cell">
                      {waiters > 0 && <span className="text-xs font-mono text-amber-700 bg-amber-100 px-2 py-0.5 rounded">{waiters} waiting</span>}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="flex flex-col gap-2 items-center justify-center">
                        {loan.returnRequested ? (
                          <button onClick={() => setConfirmReturn(loan)} className="flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-3 py-1.5 rounded transition-colors font-medium">
                            <RotateCcw size={12} /> Confirm Received
                          </button>
                        ) : loan.status === "returned" ? (
                          <span className="text-xs text-muted-foreground">Returned</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Awaiting return request</span>
                        )}
                        {loan.status === "active" && !loan.returnRequested && (
                          <button onClick={() => setConfirmOverdue(loan)} className="text-xs text-amber-700 hover:text-amber-900 transition-colors">
                            Mark Overdue
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && <div className="px-4 py-12 text-center text-muted-foreground text-sm">No borrowed books found.</div>}
        </div>
      </div>
    </>
  );
}

function AdminMembersView({ search, members, loans, onSuspend, onDelete }: {
  search: string; members: Member[]; loans: Loan[];
  onSuspend: (id: string) => void; onDelete: (member: Member) => Promise<boolean>;
}) {
  const [statusFilter, setStatusFilter] = useState<"all" | MemberStatus>("all");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Member | null>(null);
  const filtered = members.filter(m => {
    const matchSearch = m.name.toLowerCase().includes(search.toLowerCase()) || m.email.toLowerCase().includes(search.toLowerCase());
    return matchSearch && (statusFilter === "all" || m.status === statusFilter);
  });
  const counts = { all: members.length, active: members.filter(m => m.status === "active").length, overdue: members.filter(m => m.status === "overdue").length, suspended: members.filter(m => m.status === "suspended").length };
  return (
    <>
      {selectedMember && <MemberPanel member={selectedMember} loans={loans} onClose={() => setSelectedMember(null)} onSuspend={() => { onSuspend(selectedMember.id); setSelectedMember(null); }} onDelete={() => { setConfirmDelete(selectedMember); setSelectedMember(null); }} />}
      {confirmDelete && <DeleteMemberModal member={confirmDelete} onClose={() => setConfirmDelete(null)} onConfirm={onDelete} />}
      <div className="flex flex-col gap-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div><h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Members</h2></div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {(["all", "active", "overdue", "suspended"] as const).map(key => (
            <button key={key} onClick={() => setStatusFilter(key)} className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${statusFilter === key ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}>
              {key} ({counts[key]})
            </button>
          ))}
        </div>
        <div className="bg-card rounded-lg border border-border overflow-visible">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-secondary/50">
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Member</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden md:table-cell">Email</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Phone</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Joined</th>
              <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Times Borrowed</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Status</th>
              <th className="px-4 py-3 w-10"></th>
            </tr></thead>
            <tbody>
              {filtered.map(member => (
                <tr key={member.id} onClick={() => setSelectedMember(member)} className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors cursor-pointer group">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 overflow-hidden ${member.status === "suspended" ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"}`}>
                        <img src={(member as any).photoURL || "/avatar-placeholder.jpg"} alt={member.name} className="w-full h-full object-cover" />
                      </div>
                      <div><p className="font-medium text-foreground group-hover:text-primary transition-colors">{member.name}</p><p className="text-xs font-mono text-muted-foreground">{member.id}</p></div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground text-sm hidden md:table-cell">{member.email}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground hidden lg:table-cell">{member.phone ?? "—"}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground hidden lg:table-cell">{formatDateTime(member.joined)}</td>
                  <td className="px-4 py-3.5 text-center font-mono text-sm text-foreground">{member.loans}</td>
                  <td className="px-4 py-3.5"><StatusBadge status={member.status} /></td>
                  <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}><MemberRowMenu member={member} onView={() => setSelectedMember(member)} onSuspend={() => onSuspend(member.id)} onDelete={() => setConfirmDelete(member)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <div className="px-4 py-12 text-center text-muted-foreground text-sm">No members found.</div>}
        </div>
      </div>
    </>
  );
}

function AdminRequestsView({ borrowRequests, reservations, loans, books, onAcceptRequest, onRejectRequest, onMarkClaimed, onCancelReservation, onConfirmBorrowed, onApproveReservation, onRejectReservation, onRefresh }: {
  borrowRequests: BorrowRequest[];
  reservations: Reservation[];
  loans: Loan[];
  books: Book[];
  onAcceptRequest: (id: string, pickupBy: string) => Promise<boolean>;
  onRejectRequest: (id: string, rejectionReason?: string) => void;
  onMarkClaimed: (id: string) => void;
  onCancelReservation: (id: string) => void;
  onConfirmBorrowed: (id: string) => void;
  onApproveReservation: (id: string) => void;
  onRejectReservation: (id: string, rejectionReason?: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [acceptTarget, setAcceptTarget] = useState<BorrowRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<BorrowRequest | null>(null);
  const [rejectReservationTarget, setRejectReservationTarget] = useState<Reservation | null>(null);
  const [reqTab, setReqTab] = useState<"requests" | "reservations">("requests");
  const [requestStatusFilter, setRequestStatusFilter] = useState<"all" | RequestStatus>("all");
  const [reservationStatusFilter, setReservationStatusFilter] = useState<"all" | ReservationStatus>("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [refreshing, setRefreshing] = useState(false);

  const pendingRequests = borrowRequests.filter(r => r.status === "pending");
  
  // Apply sorting with order
  const sortedRequestsBase = sortBorrowRequests(borrowRequests);
  const sortedReservationsBase = sortReservations(reservations);
  
  const sortedRequests = sortOrder === "newest" ? sortedRequestsBase : [...sortedRequestsBase].reverse();
  const sortedReservations = sortOrder === "newest" ? sortedReservationsBase : [...sortedReservationsBase].reverse();
  
  // Apply filter
  const filteredRequests = requestStatusFilter === "all" 
    ? sortedRequests 
    : sortedRequests.filter(r => r.status === requestStatusFilter);
  
  const filteredReservations = reservationStatusFilter === "all"
    ? sortedReservations
    : sortedReservations.filter(r => r.status === reservationStatusFilter);
  
  const activeReservations = reservations.filter(r => r.status === "waiting" || r.status === "ready");

  const getBookById = (id: string) => books.find(b => b.id === id);
  const getActiveLoanForBook = (bookId: string) => loans.find(l => l.bookId === bookId && (l.status === "active" || l.status === "overdue"));

  const reservationsByBook: Record<string, Reservation[]> = {};
  activeReservations.forEach(r => {
    if (!reservationsByBook[r.bookId]) reservationsByBook[r.bookId] = [];
    reservationsByBook[r.bookId].push(r);
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      {acceptTarget && <AcceptRequestModal request={acceptTarget} onClose={() => setAcceptTarget(null)} onAccept={onAcceptRequest} />}
      {rejectTarget && (
        <RejectRequestModal
          type="request"
          onClose={() => setRejectTarget(null)}
          onConfirm={(reason) => {
            onRejectRequest(rejectTarget.id, reason);
            setRejectTarget(null);
          }}
        />
      )}
      {rejectReservationTarget && (
        <RejectRequestModal
          type="reservation"
          onClose={() => setRejectReservationTarget(null)}
          onConfirm={(reason) => {
            onRejectReservation(rejectReservationTarget.id, reason);
            setRejectReservationTarget(null);
          }}
        />
      )}
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Requests & Reservations</h2>
          <button 
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-3 py-2 rounded bg-secondary text-secondary-foreground text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
            title="Refresh requests"
          >
            <RotateCcw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-2 flex-wrap">
            {([
              { id: "requests" as const, label: "Borrow Requests" },
              { id: "reservations" as const, label: "Reservations Queue" },
            ]).map(t => (
              <button key={t.id} onClick={() => setReqTab(t.id)} className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${reqTab === t.id ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select 
              className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value as typeof sortOrder)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
            {reqTab === "requests" && (
              <select 
                className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
                style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
                value={requestStatusFilter}
                onChange={e => setRequestStatusFilter(e.target.value as typeof requestStatusFilter)}
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="rejected">Rejected</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="cancelled">Cancelled</option>
              </select>
            )}
            {reqTab === "reservations" && (
              <select 
                className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
                style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
                value={reservationStatusFilter}
                onChange={e => setReservationStatusFilter(e.target.value as typeof reservationStatusFilter)}
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="waiting">Waiting</option>
                <option value="ready">Ready</option>
                <option value="rejected">Rejected</option>
                <option value="claimed">Claimed</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </select>
            )}
          </div>
        </div>

        {reqTab === "requests" && (
          <div className="flex flex-col gap-4">
            {filteredRequests.length === 0 && <div className="py-16 text-center text-muted-foreground text-sm">No borrow requests matching filter.</div>}
            {filteredRequests.map(req => {
              const book = getBookById(req.bookId);
              return (
                <div key={req.id} className={`bg-card border rounded-xl p-5 ${req.status === "pending" ? "border-blue-200 bg-blue-50/30" : "border-border"}`}>
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-16 rounded-lg overflow-hidden bg-secondary shrink-0">
                      <img src={book?.cover || "/book-cover-placeholder.png"} alt={req.bookTitle} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{req.bookTitle}</p>
                          <p className="text-sm text-muted-foreground mt-0.5">{req.memberName} <span className="font-mono text-xs">({req.memberId})</span></p>
                          <p className="text-xs text-muted-foreground font-mono mt-1">Requested {formatDate(parseDate(req.requestedAt))}</p>
                          {req.pickupBy && <p className="text-xs text-emerald-700 font-mono mt-0.5">Pickup by {formatDate(parseDate(req.pickupBy))}</p>}
                        </div>
                        <StatusBadge status={req.status} />
                      </div>
                      {req.status === "rejected" && req.rejectionReason && (
                        <div className="mt-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                          <p className="text-xs text-destructive">
                            <span className="font-semibold">Rejection Reason:</span> {req.rejectionReason}
                          </p>
                        </div>
                      )}
                      {req.status === "pending" && (
                        <div className="flex gap-2 mt-4">
                          <button onClick={() => setAcceptTarget(req)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded bg-emerald-600 text-white text-xs font-medium hover:opacity-90 transition-opacity">
                            <Check size={12} /> Accept & Set Pickup Date
                          </button>
                          <button onClick={() => setRejectTarget(req)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 transition-colors">
                            <X size={12} /> Reject
                          </button>
                        </div>
                      )}
                      {req.status === "accepted" && (
                        <div className="flex gap-2 mt-4">
                          <button onClick={() => onConfirmBorrowed(req.id)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity">
                            <BookMarked size={12} /> Confirm Borrowed
                          </button>
                          <button onClick={() => setRejectTarget(req)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 transition-colors">
                            <X size={12} /> Cancel (No-Show)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {reqTab === "reservations" && (
          <div className="flex flex-col gap-4">
            {filteredReservations.length === 0 && <div className="py-16 text-center text-muted-foreground text-sm">No reservations matching filter.</div>}
            {filteredReservations.map(res => {
              const book = getBookById(res.bookId);
              const activeLoan = getActiveLoanForBook(res.bookId);
              return (
                <div key={res.id} className={`bg-card border rounded-xl p-5 ${res.status === "pending" ? "border-blue-200 bg-blue-50/30" : res.status === "ready" ? "border-emerald-200 bg-emerald-50/30" : "border-border"}`}>
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-16 rounded-lg overflow-hidden bg-secondary shrink-0">
                      <img src={book?.cover || "/book-cover-placeholder.png"} alt={res.bookTitle} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{res.bookTitle}</p>
                          <p className="text-sm text-muted-foreground mt-0.5">{res.memberName} <span className="font-mono text-xs">({res.memberId})</span></p>
                          <p className="text-xs text-muted-foreground font-mono mt-1">Reserved {formatDate(parseDate(res.reservedAt))}</p>
                          {res.status === "waiting" && (
                            <p className="text-xs text-amber-700 font-mono mt-0.5">Queue position: #{res.queuePosition}</p>
                          )}
                          {res.claimBy && <p className="text-xs text-emerald-700 font-mono mt-0.5">Claim by {formatDate(parseDate(res.claimBy))}</p>}
                          {activeLoan && (
                            <p className="text-xs text-muted-foreground mt-0.5">Currently borrowed by {activeLoan.member}</p>
                          )}
                        </div>
                        <StatusBadge status={res.status} />
                      </div>
                      {res.status === "rejected" && res.rejectionReason && (
                        <div className="mt-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                          <p className="text-xs text-destructive">
                            <span className="font-semibold">Rejection Reason:</span> {res.rejectionReason}
                          </p>
                        </div>
                      )}
                      {res.status === "pending" && (
                        <div className="flex gap-2 mt-4">
                          <button onClick={() => onApproveReservation(res.id)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded bg-emerald-600 text-white text-xs font-medium hover:opacity-90 transition-opacity">
                            <Check size={12} /> Approve
                          </button>
                          <button onClick={() => setRejectReservationTarget(res)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 transition-colors">
                            <X size={12} /> Reject
                          </button>
                        </div>
                      )}
                      {res.status === "ready" && (
                        <div className="flex gap-2 mt-4">
                          <button onClick={() => onMarkClaimed(res.id)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity">
                            <Package size={12} /> Mark as Claimed
                          </button>
                          <button onClick={() => onCancelReservation(res.id)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 transition-colors">
                            <X size={12} /> Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

function AdminReportsView({ loans, books, members, onCreateLibrarian }: { loans: Loan[]; books: Book[]; members: Member[]; onCreateLibrarian?: () => void }) {
  // Calculate real data from loans
  const calculateMonthlyStats = () => {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlyData: { [key: string]: { issued: number; returned: number } } = {};
    
    // Initialize current year months
    const currentYear = new Date().getFullYear();
    monthNames.forEach(month => {
      monthlyData[month] = { issued: 0, returned: 0 };
    });
    
    // Count loans by month
    loans.forEach(loan => {
      const issuedDate = parseDate(loan.issued);
      const month = monthNames[issuedDate.getMonth()];
      
      if (issuedDate.getFullYear() === currentYear) {
        monthlyData[month].issued++;
        
        if (loan.status === "returned") {
          monthlyData[month].returned++;
        }
      }
    });
    
    return monthNames.map(month => ({
      month,
      issued: monthlyData[month].issued,
      returned: monthlyData[month].returned,
    }));
  };
  
  const calculateGenreStats = () => {
    const genreCount: { [key: string]: number } = {};
    
    // Count books by genre (from actual books data)
    books.forEach(book => {
      genreCount[book.genre] = (genreCount[book.genre] || 0) + 1;
    });
    
    return Object.entries(genreCount)
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6); // Top 6 genres
  };
  
  const calculateTopBorrowers = () => {
    const borrowerCount: { [key: string]: { name: string; count: number } } = {};
    
    loans.forEach(loan => {
      if (!borrowerCount[loan.memberId]) {
        borrowerCount[loan.memberId] = { name: loan.member, count: 0 };
      }
      borrowerCount[loan.memberId].count++;
    });
    
    return Object.values(borrowerCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5); // Top 5 borrowers
  };
  
  const calculateTopBooks = () => {
    const bookCount: { [key: string]: { title: string; count: number } } = {};
    
    loans.forEach(loan => {
      if (!bookCount[loan.bookId]) {
        bookCount[loan.bookId] = { title: loan.book, count: 0 };
      }
      bookCount[loan.bookId].count++;
    });
    
    return Object.values(bookCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5); // Top 5 books
  };
  
  const loansByMonth = calculateMonthlyStats();
  const genreData = calculateGenreStats();
  const topBorrowers = calculateTopBorrowers();
  const topBooks = calculateTopBooks();
  
  const totalLoans = loans.length;
  const activeLoans = loans.filter(l => l.status === "active").length;
  const overdueLoans = loans.filter(l => l.status === "overdue").length;
  const returnedLoans = loans.filter(l => l.status === "returned").length;
  const overdueRate = totalLoans > 0 ? ((overdueLoans / totalLoans) * 100).toFixed(1) : "0.0";
  
  // Calculate average loan duration for returned books
  const calculateAvgDuration = () => {
    const returnedWithDates = loans.filter(l => l.status === "returned");
    if (returnedWithDates.length === 0) return 0;
    
    const totalDays = returnedWithDates.reduce((sum, loan) => {
      const issued = parseDate(loan.issued);
      const due = parseDate(loan.due);
      const days = Math.ceil((due.getTime() - issued.getTime()) / (1000 * 60 * 60 * 24));
      return sum + days;
    }, 0);
    
    return Math.round(totalDays / returnedWithDates.length);
  };
  
  const avgDuration = calculateAvgDuration();
  
  const exportCSV = () => {
    const timestamp = new Date().toISOString().split('T')[0];
    
    // Create detailed loan data with calculated fields
    const headers = [
      "Loan ID", 
      "Member Name", 
      "Member ID", 
      "Book Title", 
      "Book ID",
      "Issued Date", 
      "Due Date", 
      "Status",
      "Days Since Issued",
      "Days Until Due"
    ];
    
    const rows = loans.map(l => {
      const issued = parseDate(l.issued);
      const due = parseDate(l.due);
      const today = new Date();
      
      // Calculate days since issued
      const daysSinceIssued = Math.ceil((today.getTime() - issued.getTime()) / (1000 * 60 * 60 * 24));
      
      // Calculate days until due (negative if overdue)
      const daysUntilDue = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      
      return [
        l.id,
        l.member,
        l.memberId,
        l.book,
        l.bookId,
        l.issued,
        l.due,
        l.status,
        l.status === "returned" ? "Completed" : daysSinceIssued,
        l.status === "returned" ? "Completed" : daysUntilDue,
      ];
    });
    
    // Add summary section at the top
    const summarySection = [
      ["Library Loan Report"],
      ["Generated:", new Date().toLocaleString()],
      ["Report Period:", new Date().getFullYear()],
      [""],
      ["SUMMARY STATISTICS"],
      ["Total Loans:", totalLoans],
      ["Active Loans:", activeLoans],
      ["Overdue Loans:", overdueLoans],
      ["Returned Loans:", returnedLoans],
      ["Overdue Rate:", `${overdueRate}%`],
      ["Average Loan Duration:", `${avgDuration} days`],
      ["Total Books in Collection:", books.length],
      ["Total Members:", members.length],
      [""],
      ["TOP BORROWERS"],
      ...topBorrowers.map((b, i) => [`#${i + 1}`, b.name, `${b.count} loans`]),
      [""],
      ["MOST BORROWED BOOKS"],
      ...topBooks.map((b, i) => [`#${i + 1}`, b.title, `${b.count} times`]),
      [""],
      ["BOOKS BY GENRE"],
      ...genreData.map(g => [g.genre, `${g.count} books`]),
      [""],
      ["DETAILED LOAN DATA"],
    ];
    
    // Combine summary and loan data
    const csv = [...summarySection, headers, ...rows]
      .map(r => r.map(c => `"${c}"`).join(","))
      .join("\n");
    
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `library_report_${timestamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Reports</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Library Statistics - {new Date().getFullYear()}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onCreateLibrarian} className="flex items-center gap-2 px-3 py-2 rounded bg-primary text-primary-foreground text-sm hover:opacity-90 transition-colors">
            <Plus size={14} /> Create New Librarian
          </button>
          <button onClick={exportCSV} className="flex items-center gap-2 px-3 py-2 rounded border border-border bg-card text-sm hover:bg-secondary transition-colors">
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>
      
      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Books Borrowed" value={totalLoans} icon={BookMarked} />
        <StatCard label="Active" value={activeLoans} icon={Clock} accent />
        <StatCard label="Overdue" value={overdueLoans} sub={`${overdueRate}% rate`} icon={AlertCircle} />
        <StatCard label="Avg Duration" value={`${avgDuration}d`} sub="per loan" icon={RotateCcw} />
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-1">Borrows by Month</p>
          <p className="text-xs text-muted-foreground mb-5">Issued vs. returned ({new Date().getFullYear()})</p>
          {totalLoans === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-sm text-muted-foreground">
              No borrow data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={loansByMonth} barGap={4}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "#FDFAF5", border: "1px solid rgba(30,20,10,0.12)", borderRadius: 6, fontFamily: "DM Mono", fontSize: 12 }} cursor={{ fill: "rgba(30,64,53,0.05)" }} />
                <Bar key="bar-issued" dataKey="issued" fill="#1E4035" radius={[3, 3, 0, 0]} name="Issued" />
                <Bar key="bar-returned" dataKey="returned" fill="#5A8A72" radius={[3, 3, 0, 0]} name="Returned" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-1">Books by Genre</p>
          <p className="text-xs text-muted-foreground mb-5">Collection distribution</p>
          {books.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-sm text-muted-foreground">
              No books in collection
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {genreData.map(d => {
                const maxCount = genreData[0]?.count || 1;
                const pct = (d.count / maxCount) * 100;
                return (
                  <div key={d.genre} className="flex items-center gap-3">
                    <span className="text-xs font-mono text-muted-foreground w-24 shrink-0">{d.genre}</span>
                    <div className="flex-1 bg-secondary rounded-full h-2">
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-mono text-foreground w-8 text-right">{d.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-1">Top Borrowers</p>
          <p className="text-xs text-muted-foreground mb-5">Most active members</p>
          {topBorrowers.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-sm text-muted-foreground">
              No borrower data
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {topBorrowers.map((borrower, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">#{i + 1}</span>
                  <span className="text-xs text-foreground flex-1 truncate">{borrower.name}</span>
                  <span className="text-xs font-mono font-medium text-primary">{borrower.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-1">Most Borrowed Books</p>
          <p className="text-xs text-muted-foreground mb-5">Popular titles</p>
          {topBooks.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-sm text-muted-foreground">
              No book data
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {topBooks.map((book, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">#{i + 1}</span>
                  <span className="text-xs text-foreground flex-1 truncate">{book.title}</span>
                  <span className="text-xs font-mono font-medium text-primary">{book.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="bg-card border border-border rounded-lg p-5 lg:col-span-2">
          <p className="text-sm font-medium mb-1">Library Trend</p>
          <p className="text-xs text-muted-foreground mb-5">Issued borrows per month ({new Date().getFullYear()})</p>
          {totalLoans === 0 ? (
            <div className="h-[160px] flex items-center justify-center text-sm text-muted-foreground">
              No borrow data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={loansByMonth}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "#FDFAF5", border: "1px solid rgba(30,20,10,0.12)", borderRadius: 6, fontFamily: "DM Mono", fontSize: 12 }} />
                <Line key="line-issued" type="monotone" dataKey="issued" stroke="#B5621E" strokeWidth={2} dot={{ fill: "#B5621E", r: 3 }} name="Issued" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

const adminNavItems = [
  { id: "catalog" as View, icon: BookOpen, label: "Catalog" },
  { id: "loans" as View, icon: BookMarked, label: "Borrowed Books" },
  { id: "members" as View, icon: Users, label: "Members" },
  { id: "requests" as View, icon: Send, label: "Requests" },
  { id: "reports" as View, icon: BarChart2, label: "Reports" },
];

function AdminDashboard({ currentUser, onLogout, books, loans, members, borrowRequests, reservations, notifications, setBooks, setLoans, setMembers, setBorrowRequests, setReservations, setNotifications, onMarkOverdue, darkMode, setDarkMode, adminName, setAdminName, handleRefresh }: {
  currentUser: User;
  onLogout: () => void;
  books: Book[]; loans: Loan[]; members: Member[];
  borrowRequests: BorrowRequest[]; reservations: Reservation[]; notifications: AppNotification[];
  setBooks: React.Dispatch<React.SetStateAction<Book[]>>;
  setLoans: React.Dispatch<React.SetStateAction<Loan[]>>;
  setMembers: React.Dispatch<React.SetStateAction<Member[]>>;
  setBorrowRequests: React.Dispatch<React.SetStateAction<BorrowRequest[]>>;
  setReservations: React.Dispatch<React.SetStateAction<Reservation[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  onMarkOverdue: (loanId: string) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  adminName: string;
  setAdminName: (v: string) => void;
  handleRefresh: () => Promise<void>;
}) {
  const [view, setView] = useState<View>("catalog");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"addBook" | "issueLoan" | "logout" | "settings" | "createLibrarian" | null>(null);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [viewingBook, setViewingBook] = useState<Book | null>(null);
  const [deletingBook, setDeletingBook] = useState<Book | null>(null);
  const closeModal = () => setModal(null);
  const [seenRequestCount, setSeenRequestCount] = useState(0);

  const handleAddBook = async (b: Book): Promise<boolean> => {
    try {
      await addBookToFirebase(
        {
          title: b.title,
          author: b.author,
          genre: b.genre,
          year: b.year,
          copies: b.copies,
          available: b.available,
          dewey: b.dewey,
          cover: b.cover,
          synopsis: b.synopsis,
          addedBy: currentUser.uid,
        } as any,
        currentUser.uid,
        currentUser.displayName
      );
      const booksData = await getAllBooks();
      setBooks(booksData.map(firebaseBookToUI));
      return true;
    } catch (error: any) {
      console.error("Failed to add book:", error);
      throw new Error(error.message || "Failed to add book");
    }
  };

  const handleAddMember = async (m: Member): Promise<boolean> => {
    try {
      await addMemberToFirebase(
        {
          name: m.name,
          email: m.email,
          role: "student",
        },
        currentUser.uid,
        currentUser.displayName
      );
      const membersData = await getAllMembers();
      setMembers(membersData.map(firebaseMemberToUI));
      return true;
    } catch (error: any) {
      console.error("❌ Failed to add member:", error);
      throw new Error(error.message || "Failed to add member");
    }
  };

  const handleIssueLoan = async (l: Loan): Promise<boolean> => {
    try {
      await issueLoanToFirebase(
        l.memberId,
        l.member,
        l.bookId,
        l.book,
        currentUser.uid,
        currentUser.displayName
      );
      const [loansData, booksData] = await Promise.all([getAllLoans(), getAllBooks()]);
      setLoans(loansData.map(firebaseLoanToUI));
      setBooks(booksData.map(firebaseBookToUI));
      return true;
    } catch (error: any) {
      console.error("❌ Failed to issue loan:", error);
      throw new Error(error.message || "Failed to issue loan");
    }
  };

  const handleReturn = async (id: string) => {
    const loan = loans.find(l => l.id === id);
    if (!loan) return;

    try {
      await returnLoanInFirebase(id, currentUser.uid, currentUser.displayName);

      const returnDate = todayStr();
      const dueDate = loan.due;
      setLoans(prev => prev.map(l => l.id === id ? { ...l, status: "returned", returnRequested: false } : l));
      setBooks(prev => prev.map(b => b.id === loan.bookId ? { ...b, available: b.available + 1 } : b));

      const waitingForBook = reservations.filter(r => r.bookId === loan.bookId && r.status === "waiting").sort((a, b) => a.queuePosition - b.queuePosition);
      if (waitingForBook.length === 0) {
        return;
      }

      const first = waitingForBook[0];
      const claimEnd = addDays(returnDate > dueDate ? returnDate : dueDate, 2);

      // Persist the queue-head's reservation flipping to "ready"
      await updateReservationStatus(first.id, "ready");

      setReservations(prev => prev.map(r => {
        if (r.id === first.id) return { ...r, status: "ready" as ReservationStatus, claimBy: claimEnd, notifiedAt: returnDate };
        if (r.bookId === loan.bookId && r.status === "waiting" && r.id !== first.id) return { ...r, queuePosition: r.queuePosition - 1 };
        return r;
      }));

      const earlyMsg = returnDate < dueDate ? " The book was returned early — you have extra time to collect." : "";
      setNotifications(prev => [...prev, {
        id: nid(), to: first.memberId, type: "book_available",
        message: `"${loan.book}" is now available for you to collect. Please pick it up by ${claimEnd}.${earlyMsg}`,
        createdAt: returnDate, read: false, relatedBookId: loan.bookId, relatedReservationId: first.id,
      }]);

      if (waitingForBook.length > 1) {
        waitingForBook.slice(1).forEach(r => {
          setNotifications(prev => [...prev, {
            id: nid(), to: r.memberId, type: "queue_update",
            message: `Your queue position for "${loan.book}" has moved up to #${r.queuePosition - 1}.`,
            createdAt: returnDate, read: false, relatedBookId: loan.bookId, relatedReservationId: r.id,
          }]);
        });
      }

    } catch (error: any) {
      console.error("❌ Failed to return loan:", error);
      alert(error.message || "Failed to return loan");
    }
  };

  const handleAcceptRequest = async (id: string, pickupBy: string): Promise<boolean> => {
    const req = borrowRequests.find(r => r.id === id);
    if (!req) throw new Error("Request not found.");

    try {
      await updateBorrowRequestStatus(id, "accepted", pickupBy);
      setBorrowRequests(prev => prev.map(r => r.id === id ? { ...r, status: "accepted", pickupBy } : r));

      // Save notification to Firebase
      const message = `Your request to borrow "${req.bookTitle}" has been approved! Please collect it by ${formatDate(parseDate(pickupBy))}.`;
      const notification = await createNotification(
        req.memberId,
        "request_accepted",
        message,
        { bookId: req.bookId, requestId: id }
      );

      // Update local state
      setNotifications(prev => {
        const updated = prev.map(n => n.to === "librarian" && n.relatedRequestId === id ? { ...n, read: true } : n);
        return [...updated, firebaseNotificationToUI(notification)];
      });
      return true;
    } catch (error: any) {
      console.error("❌ Failed to accept request:", error);
      throw new Error(error.message || "Failed to accept request");
    }
  };

  const handleRejectRequest = async (id: string, rejectionReason?: string) => {
    const req = borrowRequests.find(r => r.id === id);
    if (!req) return;

    try {
      await updateBorrowRequestStatus(id, "rejected", undefined, rejectionReason);
      setBorrowRequests(prev => prev.map(r => r.id === id ? { ...r, status: "rejected", rejectionReason } : r));

      const message = rejectionReason 
        ? `Your request to borrow "${req.bookTitle}" was rejected. Reason: ${rejectionReason}`
        : `Your request to borrow "${req.bookTitle}" was not approved at this time. Please visit the library or contact us for more information.`;

      // Save notification to Firebase
      const notification = await createNotification(
        req.memberId,
        "request_rejected",
        message,
        { bookId: req.bookId, requestId: id }
      );
      
      // Update local state
      setNotifications(prev => {
        const updated = [...prev, firebaseNotificationToUI(notification)];
        return updated;
      });
    } catch (error: any) {
      console.error("❌ Failed to reject request:", error);
      console.error("Error details:", error.code, error.message);
      alert(error.message || "Failed to reject request");
    }
  };

  const handleConfirmBorrowed = async (id: string) => {
    const req = borrowRequests.find(r => r.id === id);
    if (!req) return;

    try {
      await updateBorrowRequestStatus(id, "fulfilled");
      setBorrowRequests(prev => prev.map(r => r.id === id ? { ...r, status: "fulfilled" } : r));

      await issueLoanToFirebase(
        req.memberId,
        req.memberName,
        req.bookId,
        req.bookTitle,
        currentUser.uid,
        currentUser.displayName
      );

      const loansData = await getAllLoans();
      setLoans(loansData.map(firebaseLoanToUI));
      setBooks(prev => prev.map(b => b.id === req.bookId ? { ...b, available: Math.max(0, b.available - 1) } : b));

      setNotifications(prev => [...prev, {
        id: nid(), to: req.memberId, type: "loan_confirmed",
        message: `Your loan for "${req.bookTitle}" has been confirmed. Please return it by ${addDays(todayStr(), 14)}.`,
        createdAt: todayStr(), read: false, relatedBookId: req.bookId, relatedRequestId: id,
      }]);

    } catch (error: any) {
      console.error("❌ Failed to confirm loan:", error);
      alert(error.message || "Failed to confirm loan");
    }
  };

  const handleMarkClaimed = async (id: string) => {
    const res = reservations.find(r => r.id === id);
    if (!res) return;
    try {
      await updateReservationStatus(id, "claimed");
      await issueLoanToFirebase(
        res.memberId,
        res.memberName,
        res.bookId,
        res.bookTitle,
        currentUser.uid,
        currentUser.displayName
      );
      const [reservationsData, loansData, booksData] = await Promise.all([
        getAllReservations(), getAllLoans(), getAllBooks(),
      ]);
      setReservations(reservationsData.map(firebaseReservationToUI));
      setLoans(loansData.map(firebaseLoanToUI));
      setBooks(booksData.map(firebaseBookToUI));
    } catch (error: any) {
      console.error("❌ Failed to mark reservation claimed:", error);
      alert(error.message || "Failed to mark reservation claimed");
    }
  };

  const handleCancelReservation = async (id: string) => {
    try {
      await updateReservationStatus(id, "cancelled");
      const reservationsData = await getAllReservations();
      setReservations(reservationsData.map(firebaseReservationToUI));
    } catch (error: any) {
      console.error("❌ Failed to cancel reservation:", error);
      alert(error.message || "Failed to cancel reservation");
    }
  };

  const handleApproveReservation = async (id: string) => {
    const res = reservations.find(r => r.id === id);
    if (!res) return;
    
    try {
      await approveReservation(id, res.bookId);
      
      const reservationsData = await getAllReservations();
      setReservations(reservationsData.map(firebaseReservationToUI));
      
      // Save notification to Firebase
      const message = `Your reservation for "${res.bookTitle}" has been approved! You are now in the waiting queue.`;
      const notification = await createNotification(
        res.memberId,
        "reservation_approved",
        message,
        { bookId: res.bookId, reservationId: id }
      );
      
      // Update local state
      setNotifications(prev => [...prev, firebaseNotificationToUI(notification)]);
      
    } catch (error: any) {
      console.error("❌ Failed to approve reservation:", error);
      alert(error.message || "Failed to approve reservation");
    }
  };

  const handleRejectReservation = async (id: string, rejectionReason?: string) => {
    const res = reservations.find(r => r.id === id);
    if (!res) return;

    try {
      await updateReservationStatus(id, "rejected", rejectionReason);
      setReservations(prev => prev.map(r => r.id === id ? { ...r, status: "rejected", rejectionReason } : r));

      const message = rejectionReason 
        ? `Your reservation for "${res.bookTitle}" was rejected. Reason: ${rejectionReason}`
        : `Your reservation for "${res.bookTitle}" was not approved at this time.`;

      // Save notification to Firebase
      const notification = await createNotification(
        res.memberId,
        "request_rejected",
        message,
        { bookId: res.bookId, reservationId: id }
      );
      
      // Update local state
      setNotifications(prev => [...prev, firebaseNotificationToUI(notification)]);

    } catch (error: any) {
      console.error("❌ Failed to reject reservation:", error);
      alert(error.message || "Failed to reject reservation");
    }
  };

  const handleSuspend = async (id: string) => {
    const member = members.find(m => m.id === id);
    if (!member) return;
    try {
      if (member.status === "suspended") {
        await reinstateMemberInFirebase(id, currentUser.uid, currentUser.displayName);
      } else {
        await suspendMemberInFirebase(id, currentUser.uid, currentUser.displayName);
      }
      setMembers(prev => prev.map(m => m.id === id ? { ...m, status: m.status === "suspended" ? "active" : "suspended" } : m));
    } catch (error: any) {
      console.error("❌ Failed to update member status:", error);
      alert(error.message || "Failed to update member status");
    }
  };

  const handleDeleteMember = async (member: Member): Promise<boolean> => {
    try {
      await deleteMemberFromFirebase(member.id, currentUser.uid, currentUser.displayName);
      setMembers(prev => prev.filter(m => m.id !== member.id));
      return true;
    } catch (error: any) {
      console.error("❌ Failed to delete member:", error);
      throw new Error(error.message || "Failed to delete member");
    }
  };

  const handleCreateLibrarian = async (email: string, name: string, password: string) => {
    try {
      // Use the new createLibrarianAccountByAdmin function
      await createLibrarianAccountByAdmin(email, password, name);
      
      // Store ONLY the success message without password (security)
      sessionStorage.setItem('librarianCreated', JSON.stringify({
        email,
        name,
        timestamp: Date.now()
      }));
      
      // Force a page reload to go back to login screen
      window.location.reload();
    } catch (error: any) {
      console.error("Failed to create librarian:", error);
      
      // Check if it's an email exists error - if so, DON'T log out the admin
      if (error.message?.startsWith("EMAIL_EXISTS:")) {
        const cleanMessage = error.message.replace("EMAIL_EXISTS:", "");
        throw new Error(cleanMessage);
      }
      
      throw new Error(error.message || "Failed to create librarian account");
    }
  };

  const handleDeleteBook = async () => {
    if (!deletingBook) return;
    try {
      await deleteBookFromFirebase(deletingBook.id, currentUser.uid, currentUser.displayName);
      setBooks(prev => prev.filter(b => b.id !== deletingBook.id));
      setDeletingBook(null);
      setViewingBook(null);
    } catch (error: any) {
      console.error("❌ Failed to delete book:", error);
      alert(error.message || "Failed to delete book");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsAsRead("librarian");
      setNotifications(prev => prev.map(n => n.to === "librarian" ? { ...n, read: true } : n));
    } catch (error) {
      console.error("Failed to mark notifications as read:", error);
    }
  };

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await markNotificationAsRead(notificationId);
      setNotifications(prev => prev.map(n => n.id === notificationId ? { ...n, read: true } : n));
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
    }
  };

  const totalBooks = books.reduce((a, b) => a + b.copies, 0);
  const available = books.reduce((a, b) => a + b.available, 0);
  const overdueCount = loans.filter(l => l.status === "overdue").length;
  const pendingRequests = borrowRequests.filter(r => r.status === "pending").length;

  // Show stat cards only on catalog
  const showStatCards = view === "catalog";

  return (
    <div className="flex h-screen overflow-hidden bg-background" style={{ fontFamily: "'Nunito', sans-serif" }}>
      {modal === "addBook" && <AddBookModal onClose={closeModal} onAdd={handleAddBook} bookCount={books.length} />}
      {editingBook && <EditBookModal book={editingBook} onClose={() => setEditingBook(null)} onSave={async () => { 
        const booksData = await getAllBooks();
        setBooks(booksData.map(firebaseBookToUI));
        setEditingBook(null); 
      }} currentUser={currentUser} />}
      {viewingBook && <AdminBookDetailModal book={viewingBook} onClose={() => setViewingBook(null)} onEdit={() => { setEditingBook(viewingBook); setViewingBook(null); }} onDelete={() => setDeletingBook(viewingBook)} />}
      {deletingBook && <DeleteBookModal book={deletingBook} onClose={() => setDeletingBook(null)} onConfirm={handleDeleteBook} />}
      {modal === "issueLoan" && <IssueLoanModal books={books} members={members} onClose={closeModal} onAdd={handleIssueLoan} />}
      {modal === "logout" && <LogoutModal onClose={closeModal} onConfirm={() => { onLogout(); closeModal(); }} />}
      {modal === "settings" && <SettingsModal onClose={closeModal} darkMode={darkMode} setDarkMode={setDarkMode} currentName={currentUser.displayName} onSaveName={setAdminName} currentEmail={currentUser.email} currentPhone={currentUser.phone} currentPhotoURL={(currentUser as any).photoURL} signInMethod={currentUser.signInMethod} />}
      {modal === "createLibrarian" && <CreateLibrarianAccountModal onClose={closeModal} onConfirm={handleCreateLibrarian} />}

      <aside className="w-60 shrink-0 flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <div className="px-6 py-6 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5 mb-0.5"><BookOpen size={20} className="text-sidebar-foreground/70" /><span className="font-semibold text-sidebar-foreground text-base">Athenaeum</span></div>
          <p className="text-xs text-sidebar-foreground/40 font-mono mt-1">Admin Console</p>
        </div>
        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          {adminNavItems.map(item => {
            const active = view === item.id;
            const showRequestsBadge = item.id === "requests" && pendingRequests > seenRequestCount;
            const showBadge = showRequestsBadge;
            return (
              <button key={item.id} onClick={() => {
                setView(item.id); setSearch("");
                if (item.id === "requests") setSeenRequestCount(pendingRequests);
              }} className={`flex items-center gap-3 px-3 py-2.5 rounded text-sm transition-colors w-full text-left ${active ? "bg-sidebar-accent text-sidebar-foreground font-medium" : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"}`}>
                <item.icon size={16} />{item.label}
                {showBadge && <span className="ml-auto bg-destructive text-destructive-foreground text-xs rounded-full w-4 h-4 flex items-center justify-center font-bold">!</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="relative z-10 flex items-center gap-4 px-6 py-3 border-b border-border bg-card/60 backdrop-blur shrink-0">
          <div className="flex-1 flex items-center gap-2 bg-secondary rounded px-3 py-2 max-w-md">
            <Search size={14} className="text-muted-foreground shrink-0" />
            <input type="text" placeholder={`Search ${view}…`} value={search} onChange={e => setSearch(e.target.value)} className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none w-full" />
          </div>
          <div className="ml-auto">
            <UserMenu 
              currentUser={currentUser} 
              onLogout={() => setModal("logout")} 
              onOpenSettings={() => setModal("settings")} 
              notifications={notifications} 
              onMarkAllRead={handleMarkAllRead}
              onMarkAsRead={handleMarkAsRead}
              adminName={adminName}
              onNavigate={setView}
            />
          </div>
        </header>

        {showStatCards && (
          <div className="px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0 border-b border-border bg-background">
            <StatCard label="Total Volumes" value={totalBooks} sub={`${books.length} unique titles`} icon={BookOpen} accent />
            <StatCard label="Available Now" value={available} sub={`${Math.round((available / totalBooks) * 100)}% in stock`} icon={CheckCircle2} />
            <StatCard label="Active Loans" value={loans.filter(l => l.status === "active").length} sub="this month" icon={ClipboardList} />
            <StatCard label="Overdue" value={overdueCount} sub="items past due date" icon={AlertCircle} />
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-6 py-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {view === "catalog" && <AdminCatalogView search={search} books={books} onAddBook={() => setModal("addBook")} onEditBook={(book) => setEditingBook(book)} onViewBook={(book) => setViewingBook(book)} onDeleteBook={(book) => setDeletingBook(book)} />}
          {view === "loans" && <AdminLoansView search={search} loans={loans} books={books} reservations={reservations} onIssueLoan={() => setModal("issueLoan")} onReturn={handleReturn} onMarkOverdue={onMarkOverdue} onRefresh={handleRefresh} />}
          {view === "members" && <AdminMembersView search={search} members={members} loans={loans} onSuspend={handleSuspend} onDelete={handleDeleteMember} />}
          {view === "requests" && <AdminRequestsView borrowRequests={borrowRequests} reservations={reservations} loans={loans} books={books} onAcceptRequest={handleAcceptRequest} onRejectRequest={handleRejectRequest} onMarkClaimed={handleMarkClaimed} onCancelReservation={handleCancelReservation} onConfirmBorrowed={handleConfirmBorrowed} onApproveReservation={handleApproveReservation} onRejectReservation={handleRejectReservation} onRefresh={handleRefresh} />}
          {view === "reports" && <AdminReportsView loans={loans} books={books} members={members} onCreateLibrarian={() => setModal("createLibrarian")} />}
        </main>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// MEMBER DASHBOARD
// ══════════════════════════════════════════════════════════════

function MemberNotifBell({ notifications, memberId, onMarkAllRead, onNavigate }: {
  notifications: AppNotification[]; 
  memberId: string; 
  onMarkAllRead?: () => void;
  onNavigate?: (view: MemberView) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const myNotifs = notifications.filter(n => n.to === memberId);
  const unread = myNotifs.filter(n => !n.read).length;

  const handleOpen = () => {
    setOpen(v => !v);
    if (!open && unread > 0 && onMarkAllRead) {
      onMarkAllRead();
    }
  };

  const handleNotificationClick = (notification: AppNotification) => {
    setOpen(false);
    // Navigate based on notification type
    if (onNavigate) {
      if (notification.type === "request_rejected" || 
          notification.type === "request_accepted" ||
          notification.type === "reservation_approved" ||
          notification.type === "book_available" ||
          notification.type === "queue_update" ||
          notification.type === "loan_confirmed") {
        onNavigate("mybooks");
      }
    }
  };


  return (
    <div className="relative" ref={ref}>
      <button onClick={handleOpen} className="relative p-2 rounded hover:bg-secondary transition-colors">
        <Bell size={16} className="text-muted-foreground" />
        {unread > 0 && <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-destructive-foreground text-xs rounded-full flex items-center justify-center font-bold">!</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-sm font-medium text-foreground">Notifications</p>
          </div>
          <div className="max-h-72 overflow-y-auto [&::-webkit-scrollbar]:hidden">
            {myNotifs.length === 0
              ? <p className="text-sm text-muted-foreground px-4 py-6 text-center">No notifications.</p>
              : myNotifs.slice().reverse().map(n => (
                <div 
                  key={n.id} 
                  onClick={() => handleNotificationClick(n)}
                  className={`px-4 py-3 border-b border-border last:border-0 cursor-pointer hover:bg-secondary/50 transition-colors ${!n.read ? "bg-primary/5" : ""}`}
                >
                  <p className="text-xs text-foreground leading-relaxed">{n.message}</p>
                  <p className="text-xs text-muted-foreground font-mono mt-1">{n.createdAt}</p>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MemberUserMenu({ member, currentUser, onLogout, onOpenSettings, notifications, onMarkAllRead, onNavigate }: {
  member: Member; 
  currentUser: User;
  onLogout: () => void; 
  onOpenSettings: () => void;
  notifications: AppNotification[]; 
  onMarkAllRead: () => void;
  onNavigate: (view: MemberView) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const nameInitials = initials(member.name).toUpperCase();
  
  // Get avatar from currentUser (photoURL stored in Firestore)
  const avatarUrl = (currentUser as any).photoURL || "/avatar-placeholder.jpg";

  return (
    <div className="flex items-center gap-2">
      <MemberNotifBell 
        notifications={notifications} 
        memberId={member.id} 
        onMarkAllRead={onMarkAllRead}
        onNavigate={onNavigate}
      />
      <div className="w-px h-6 bg-border" />
      <div className="relative" ref={ref}>
        <button onClick={() => setOpen(v => !v)} className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-secondary transition-colors">
          <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center text-xs font-semibold text-primary-foreground overflow-hidden">
            <img src={avatarUrl} alt={member.name} className="w-full h-full object-cover" />
          </div>
          <div className="text-left hidden sm:block">
            <p className="text-xs font-medium text-foreground leading-none">{member.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{member.email}</p>
          </div>
          <ChevronDown size={13} className={`text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="absolute right-0 top-full mt-2 w-56 bg-card border border-border rounded-xl shadow-xl py-1.5 z-50">
            <div className="px-4 py-3 border-b border-border mb-1">
              <p className="text-sm font-medium text-foreground">{member.name}</p>
              <p className="text-xs text-muted-foreground mt-1">{member.email}</p>
              {member.phone && <p className="text-xs text-muted-foreground mt-0.5">{member.phone}</p>}
              <p className="text-xs text-primary mt-1.5">Member</p>
            </div>
            <button onClick={() => { setOpen(false); onOpenSettings(); }} className="w-full flex items-center gap-3 px-4 py-2 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
              <Settings size={14} />
              <span className="text-sm">Settings</span>
            </button>
            <div className="border-t border-border mt-1 pt-1">
              <button onClick={() => { setOpen(false); onLogout(); }} className="w-full flex items-center gap-3 px-4 py-2 text-destructive hover:bg-destructive/10 transition-colors">
                <LogOut size={14} />
                <span className="text-sm">Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MemberDashboard({ currentUser, member, loans, books, borrowRequests, reservations, notifications, onLogout, onRequestBorrow, onReserve, onCancelRequest, onCancelReservation, onReturn, darkMode, setDarkMode, onUpdateName, onMarkNotifRead, handleRefresh }: {
  currentUser: User;
  member: Member; loans: Loan[]; books: Book[];
  borrowRequests: BorrowRequest[]; reservations: Reservation[]; notifications: AppNotification[];
  onLogout: () => void;
  onRequestBorrow: (memberId: string, memberName: string, bookId: string) => void;
  onReserve: (memberId: string, memberName: string, bookId: string) => void;
  onCancelRequest: (reqId: string) => void;
  onCancelReservation: (resId: string) => void;
  onReturn: (loanId: string) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  onUpdateName: (name: string) => void;
  onMarkNotifRead: () => void;
  handleRefresh: () => Promise<void>;
}) {
  const [view, setMemberView] = useState<MemberView>("home");
  const [search, setSearch] = useState("");
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  // Load seen count from localStorage, key includes member ID to track per-user
  const [seenMyBooksCount, setSeenMyBooksCount] = useState(() => {
    const saved = localStorage.getItem(`seenMyBooksCount_${member.id}`);
    return saved ? parseInt(saved, 10) : 0;
  });

  const myLoans = loans.filter(l => l.memberId === member.id);
  const myActive = myLoans.filter(l => l.status === "active");
  const myOverdue = myLoans.filter(l => l.status === "overdue");
  const myHistory = myLoans.filter(l => l.status === "returned");
  const myRequests = borrowRequests.filter(r => r.memberId === member.id);
  const myReservations = reservations.filter(r => r.memberId === member.id);
  const myNotifications = notifications.filter(n => n.to === member.id);
  const pendingUpdates = myRequests.filter(r => r.status === "accepted" || r.status === "rejected").length + myReservations.filter(r => r.status === "ready").length;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleRequestBorrow = (bookId: string) => {
    onRequestBorrow(member.id, member.name, bookId);
    const book = books.find(b => b.id === bookId);
    showToast(`Borrow request sent for "${book?.title}". Awaiting librarian approval.`);
  };

  const handleReserve = (bookId: string) => {
    onReserve(member.id, member.name, bookId);
    const book = books.find(b => b.id === bookId);
    const queueLen = reservations.filter(r => r.bookId === bookId && (r.status === "waiting" || r.status === "ready")).length;
    showToast(`You are #${queueLen + 1} in queue for "${book?.title}". You'll be notified when it's available.`);
  };

  const memberNavItems = [
    { id: "home" as MemberView, icon: BookOpen, label: "Home" },
    { id: "mybooks" as MemberView, icon: BookMarked, label: "My Books" },
    { id: "history" as MemberView, icon: History, label: "History" },
    { id: "browse" as MemberView, icon: Search, label: "Browse" },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-background" style={{ fontFamily: "'Nunito', sans-serif" }}>
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-primary text-primary-foreground text-sm px-5 py-3 rounded-full shadow-lg font-medium max-w-sm text-center">
          {toast}
        </div>
      )}

      {selectedBook && (
        <BookDetailModal
          book={selectedBook}
          memberId={member.id}
          borrowRequests={myRequests}
          reservations={myReservations}
          loans={loans}
          onClose={() => setSelectedBook(null)}
          onRequestBorrow={handleRequestBorrow}
          onReserve={handleReserve}
          onCancelRequest={onCancelRequest}
          onCancelReservation={onCancelReservation}
        />
      )}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          currentName={member.name}
          onSaveName={onUpdateName}
          currentEmail={member.email}
          currentPhone={member.phone}
          currentPhotoURL={(currentUser as any).photoURL}
          signInMethod={currentUser.signInMethod}
        />
      )}

      {/* Sidebar */}
      <aside className="w-60 shrink-0 flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <div className="px-6 py-6 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5 mb-0.5">
            <BookOpen size={20} className="text-sidebar-foreground/70" />
            <span className="font-semibold text-sidebar-foreground text-base">Athenaeum</span>
          </div>
          <p className="text-xs text-sidebar-foreground/40 font-mono mt-1">Member Portal</p>
        </div>


        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          {memberNavItems.map(item => {
            const active = view === item.id;
            const totalMyBooks = myOverdue.length + pendingUpdates;
            const badge = item.id === "mybooks" && totalMyBooks > seenMyBooksCount;
            return (
              <button key={item.id} onClick={() => {
                setMemberView(item.id);
                setSearch("");
                if (item.id === "mybooks") {
                  setSeenMyBooksCount(totalMyBooks);
                  // Save to localStorage so it persists across refreshes
                  localStorage.setItem(`seenMyBooksCount_${member.id}`, totalMyBooks.toString());
                }
              }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded text-sm transition-colors w-full text-left ${active ? "bg-sidebar-accent text-sidebar-foreground font-medium" : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"}`}>
                <item.icon size={16} />{item.label}
                {badge && <span className="ml-auto bg-destructive text-destructive-foreground text-xs rounded-full w-4 h-4 flex items-center justify-center font-bold">!</span>}
              </button>
            );
          })}
        </nav>

      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="relative z-10 flex items-center gap-4 px-6 py-3 border-b border-border bg-card/60 backdrop-blur shrink-0">
          {view === "browse" ? (
            <div className="flex-1 flex items-center gap-2 bg-secondary rounded px-3 py-2 max-w-md">
              <Search size={14} className="text-muted-foreground shrink-0" />
              <input type="text" placeholder="Search books…" value={search} onChange={e => setSearch(e.target.value)} className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none w-full" />
              {search && <button onClick={() => setSearch("")}><X size={13} className="text-muted-foreground" /></button>}
            </div>
          ) : (
            <div className="flex-1" />
          )}
          <div className="ml-auto">
            <MemberUserMenu
              member={member}
              currentUser={currentUser}
              onLogout={onLogout}
              onOpenSettings={() => setShowSettings(true)}
              notifications={notifications}
              onMarkAllRead={onMarkNotifRead}
              onNavigate={setMemberView}
            />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-6 py-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {view === "home" && <MemberHome member={member} myActive={myActive} myOverdue={myOverdue} myHistory={myHistory} books={books} myNotifications={myNotifications} myReservations={myReservations} onNavigate={setMemberView} onSelectBook={setSelectedBook} />}
          {view === "mybooks" && <MemberMyBooks myActive={myActive} myOverdue={myOverdue} books={books} myRequests={myRequests} myReservations={myReservations} onSelectBook={setSelectedBook} onCancelRequest={onCancelRequest} onCancelReservation={onCancelReservation} onRequestReturn={onReturn} onRefresh={handleRefresh} />}
          {view === "history" && <MemberHistory myHistory={myHistory} books={books} />}
          {view === "browse" && <MemberBrowse books={books} search={search} setSearch={setSearch} onSelectBook={setSelectedBook} myRequests={myRequests} myReservations={myReservations} />}
        </main>
      </div>
    </div>
  );
}

function MemberHome({ member, myActive, myOverdue, myHistory, books, myNotifications, myReservations, onNavigate, onSelectBook }: {
  member: Member; myActive: Loan[]; myOverdue: Loan[]; myHistory: Loan[]; books: Book[];
  myNotifications: AppNotification[]; myReservations: Reservation[];
  onNavigate: (v: MemberView) => void; onSelectBook: (b: Book) => void;
}) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = member.name.split(" ")[0];
  const hasOverdue = myOverdue.length > 0;
  const readyReservations = myReservations.filter(r => r.status === "ready");
  const featuredBooks = books.filter(b => b.available > 0).slice(0, 4);
  const unreadNotifs = myNotifications.filter(n => !n.read);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-4xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>
            {greeting}, {firstName}.
          </h1>
          <p className="text-sm text-muted-foreground font-mono mt-1.5">
            {formatDate(new Date(), true)}
          </p>
        </div>
      </div>

      {hasOverdue && (
        <div className="flex items-start gap-4 p-4 bg-red-50 border border-red-200 rounded-xl">
          <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center shrink-0 mt-0.5">
            <AlertCircle size={18} className="text-red-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-red-800">Overdue {myOverdue.length > 1 ? "items" : "item"}</p>
            <p className="text-xs text-red-600 mt-0.5">
              {myOverdue.map(l => l.book).join(", ")} {myOverdue.length > 1 ? "are" : "is"} past due. Please return as soon as possible.
            </p>
          </div>
          <button onClick={() => onNavigate("mybooks")} className="shrink-0 text-xs font-medium text-red-700 hover:text-red-900 transition-colors flex items-center gap-1">
            View <ChevronRight size={12} />
          </button>
        </div>
      )}

      {readyReservations.map(res => (
        <div key={res.id} className="flex items-start gap-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
          <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 mt-0.5">
            <BellRing size={18} className="text-emerald-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-emerald-800">Book ready for collection!</p>
            <p className="text-xs text-emerald-700 mt-0.5">
              <span className="font-medium">"{res.bookTitle}"</span> is available. Please collect it by <span className="font-mono font-medium">{formatDate(parseDate(res.claimBy!))}</span>.
            </p>
          </div>
          <button onClick={() => onNavigate("mybooks")} className="shrink-0 text-xs font-medium text-emerald-700 hover:text-emerald-900 transition-colors flex items-center gap-1">
            Details <ChevronRight size={12} />
          </button>
        </div>
      ))}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div onClick={() => onNavigate("mybooks")} className="bg-primary text-primary-foreground rounded-xl p-5 cursor-pointer hover:opacity-90 transition-opacity">
          <p className="text-xs font-mono uppercase tracking-widest text-primary-foreground/60">Checked Out</p>
          <p className="text-4xl font-semibold mt-2" style={{ fontFamily: "'Crimson Pro', serif" }}>{myActive.length + myOverdue.length}</p>
          <p className="text-xs text-primary-foreground/60 mt-1">books held</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Overdue</p>
          <p className={`text-4xl font-semibold mt-2 ${myOverdue.length > 0 ? "text-destructive" : "text-foreground"}`} style={{ fontFamily: "'Crimson Pro', serif" }}>{myOverdue.length}</p>
          <p className="text-xs text-muted-foreground mt-1">past due</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Total Read</p>
          <p className="text-4xl font-semibold mt-2 text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{myHistory.length}</p>
          <p className="text-xs text-muted-foreground mt-1">lifetime</p>
        </div>
        <div onClick={() => onNavigate("mybooks")} className="bg-card border border-border rounded-xl p-5 cursor-pointer hover:bg-secondary/50 transition-colors">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Reservations</p>
          <p className="text-4xl font-semibold mt-2 text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{myReservations.filter(r => r.status === "waiting" || r.status === "ready").length}</p>
          <p className="text-xs text-muted-foreground mt-1">in queue</p>
        </div>
      </div>

      {(myActive.length + myOverdue.length) > 0 && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Currently Borrowed</h2>
            <button onClick={() => onNavigate("mybooks")} className="text-xs text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 font-medium">
              View all <ChevronRight size={12} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[...myOverdue, ...myActive].slice(0, 4).map(loan => {
              const book = books.find(b => b.id === loan.bookId);
              const days = daysUntil(loan.due);
              const isOverdue = loan.status === "overdue";
              return (
                <div key={loan.id} className={`flex gap-4 p-4 rounded-xl border transition-colors cursor-pointer hover:shadow-md ${isOverdue ? "border-red-200 bg-red-50/50" : "bg-card border-border"}`} onClick={() => book && onSelectBook(book)}>
                  <div className="w-14 h-20 rounded-lg overflow-hidden bg-secondary shrink-0">
                    <img src={book?.cover || "/book-cover-placeholder.png"} alt={loan.book} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <p className="font-medium text-foreground text-sm leading-snug line-clamp-2">{loan.book}</p>
                      <p className="text-xs text-muted-foreground mt-1">{book?.author}</p>
                    </div>
                    <div className={`text-xs font-mono font-medium mt-2 ${isOverdue ? "text-red-600" : days <= 3 ? "text-amber-600" : "text-muted-foreground"}`}>
                      {isOverdue ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `Due in ${days}d`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Available Now</h2>
          <button onClick={() => onNavigate("browse")} className="text-xs text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 font-medium">
            Browse all <ChevronRight size={12} />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {featuredBooks.map(book => (
            <div key={book.id} className="group flex flex-col gap-3 cursor-pointer" onClick={() => onSelectBook(book)}>
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-secondary">
                <img src={book.cover || "/book-cover-placeholder.png"} alt={book.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity text-white text-xs font-medium bg-black/50 px-3 py-1.5 rounded-full">View details</span>
                </div>
              </div>
              <div>
                <p className="text-sm font-medium text-foreground leading-snug line-clamp-2">{book.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{book.author}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MemberMyBooks({ myActive, myOverdue, books, myRequests, myReservations, onSelectBook, onCancelRequest, onCancelReservation, onRequestReturn, onRefresh }: {
  myActive: Loan[]; myOverdue: Loan[]; books: Book[];
  myRequests: BorrowRequest[]; myReservations: Reservation[];
  onSelectBook: (b: Book) => void;
  onCancelRequest: (id: string) => void;
  onCancelReservation: (id: string) => void;
  onRequestReturn?: (loanId: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"borrowed" | "requests" | "reservations">("borrowed");
  const [loanStatusFilter, setLoanStatusFilter] = useState<"all" | LoanStatus>("all");
  const [requestStatusFilter, setRequestStatusFilter] = useState<"all" | RequestStatus>("all");
  const [reservationStatusFilter, setReservationStatusFilter] = useState<"all" | ReservationStatus>("all");
  const [confirmReturn, setConfirmReturn] = useState<Loan | null>(null);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [refreshing, setRefreshing] = useState(false);
  
  // Apply sorting
  const allLoans = [...myOverdue, ...myActive];
  const sortedLoansBase = sortLoans(allLoans);
  const sortedRequestsBase = sortBorrowRequests(myRequests);
  const sortedReservationsBase = sortReservations(myReservations);
  
  const sortedLoans = sortOrder === "newest" ? sortedLoansBase : [...sortedLoansBase].reverse();
  const sortedRequests = sortOrder === "newest" ? sortedRequestsBase : [...sortedRequestsBase].reverse();
  const sortedReservations = sortOrder === "newest" ? sortedReservationsBase : [...sortedReservationsBase].reverse();
  
  // Apply filters
  const filteredLoans = loanStatusFilter === "all"
    ? sortedLoans
    : sortedLoans.filter(l => l.status === loanStatusFilter);
  
  const filteredRequests = requestStatusFilter === "all"
    ? sortedRequests
    : sortedRequests.filter(r => r.status === requestStatusFilter);
  
  const filteredReservations = reservationStatusFilter === "all"
    ? sortedReservations
    : sortedReservations.filter(r => r.status === reservationStatusFilter);
  
  const activeReqs = sortedRequests.filter(r => r.status !== "cancelled" && r.status !== "fulfilled" && r.status !== "rejected");
  const activeRes = sortedReservations.filter(r => r.status !== "cancelled" && r.status !== "expired" && r.status !== "claimed" && r.status !== "rejected");

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      {confirmReturn && (
        <ReturnLoanConfirmModal
          loan={confirmReturn}
          onClose={() => setConfirmReturn(null)}
          onConfirm={() => {
            if (onRequestReturn) onRequestReturn(confirmReturn.id);
          }}
        />
      )}
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>My Books</h1>
        <button 
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 px-3 py-2 rounded bg-secondary text-secondary-foreground text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
          title="Refresh my books"
        >
          <RotateCcw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {([
            { id: "borrowed", label: "Borrowed", count: allLoans.length },
            { id: "requests", label: "Requests", count: activeReqs.length },
            { id: "reservations", label: "Reservations", count: activeRes.length },
          ] as const).map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${tab === t.id ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}>
              {t.label} {t.count > 0 && `(${t.count})`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select 
            className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
            value={sortOrder}
            onChange={e => setSortOrder(e.target.value as typeof sortOrder)}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
          {tab === "borrowed" && (
            <select 
              className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
              value={loanStatusFilter}
              onChange={e => setLoanStatusFilter(e.target.value as typeof loanStatusFilter)}
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="overdue">Overdue</option>
              <option value="returned">Returned</option>
            </select>
          )}
          {tab === "requests" && (
            <select 
              className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
              value={requestStatusFilter}
              onChange={e => setRequestStatusFilter(e.target.value as typeof requestStatusFilter)}
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="fulfilled">Fulfilled</option>
              <option value="cancelled">Cancelled</option>
            </select>
          )}
          {tab === "reservations" && (
            <select 
              className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
              value={reservationStatusFilter}
              onChange={e => setReservationStatusFilter(e.target.value as typeof reservationStatusFilter)}
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="waiting">Waiting</option>
              <option value="ready">Ready</option>
              <option value="rejected">Rejected</option>
              <option value="claimed">Claimed</option>
              <option value="expired">Expired</option>
              <option value="cancelled">Cancelled</option>
            </select>
          )}
        </div>
      </div>

      {tab === "borrowed" && (
        <div className="flex flex-col gap-4">
          {filteredLoans.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center"><BookOpen size={28} className="text-muted-foreground" /></div>
              <div className="text-center"><p className="font-medium text-foreground">No books matching filter</p><p className="text-sm text-muted-foreground mt-1">Try changing the filter or visit Browse to explore the catalog.</p></div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredLoans.map(loan => {
                const book = books.find(b => b.id === loan.bookId);
                const days = daysUntil(loan.due);
                const isOverdue = loan.status === "overdue";
                const isUrgent = !isOverdue && days <= 3;
                const canReturn = loan.status === "active" || loan.status === "overdue";
                return (
                  <div key={loan.id} className={`flex gap-5 p-5 rounded-xl border ${isOverdue ? "border-red-200 bg-red-50/40" : "bg-card border-border"}`}>
                    <div className="w-16 h-24 rounded-lg overflow-hidden bg-secondary shrink-0">
                      <img src={book?.cover || "/book-cover-placeholder.png"} alt={loan.book} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-foreground">{loan.book}</p>
                            <p className="text-sm text-muted-foreground mt-0.5">{book?.author} · {book?.year}</p>
                          </div>
                          <StatusBadge status={loan.status} />
                        </div>
                        <div className="flex items-center gap-4 mt-3 text-xs font-mono text-muted-foreground">
                          <span>Issued {formatDateTime(loan.issued)}</span>
                          <span className="text-border">·</span>
                          <span className={isOverdue ? "text-red-600 font-medium" : isUrgent ? "text-amber-600 font-medium" : ""}>
                            {isOverdue ? `${Math.abs(days)}d overdue` : `Due ${formatDate(parseDate(loan.due))} (${days}d left)`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-3">
                        {isOverdue && <div className="inline-flex items-center gap-1.5 text-xs text-red-600 bg-red-100 px-3 py-1.5 rounded-full font-medium"><AlertCircle size={11} /> Return as soon as possible</div>}
                        {isUrgent && !isOverdue && <div className="inline-flex items-center gap-1.5 text-xs text-amber-700 bg-amber-100 px-3 py-1.5 rounded-full font-medium"><Clock size={11} /> Due soon</div>}
                        {loan.returnRequested ? (
                          <div className="inline-flex items-center gap-1.5 text-xs text-foreground bg-secondary px-3 py-1.5 rounded-full font-medium ml-auto">
                            <RotateCcw size={11} /> Return requested
                          </div>
                        ) : canReturn && onRequestReturn ? (
                          <button 
                            onClick={() => setConfirmReturn(loan)}
                            className="inline-flex items-center gap-1.5 text-xs text-primary bg-primary/10 hover:bg-primary/20 px-3 py-1.5 rounded-full font-medium transition-colors ml-auto">
                            <RotateCcw size={11} /> Request Return
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "requests" && (
        <div className="flex flex-col gap-4">
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center"><Send size={28} className="text-muted-foreground" /></div>
              <p className="text-muted-foreground text-sm">No requests matching filter. Browse books to request one.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredRequests.map(req => {
                const book = books.find(b => b.id === req.bookId);
                const isClickable = req.status === "pending";
                return (
                  <div key={req.id}
                    onClick={() => isClickable && book && onSelectBook(book)}
                    className={`flex gap-4 p-5 rounded-xl bg-card border border-border transition-all ${isClickable ? "cursor-pointer hover:shadow-md hover:border-primary/30" : ""}`}>
                    <div className="w-14 h-20 rounded-lg overflow-hidden bg-secondary shrink-0">
                      <img src={book?.cover || "/book-cover-placeholder.png"} alt={req.bookTitle} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-foreground">{req.bookTitle}</p>
                          <p className="text-xs font-mono text-muted-foreground mt-1">Requested {formatDate(parseDate(req.requestedAt))}</p>
                          {req.pickupBy && <p className="text-xs text-emerald-700 font-mono mt-0.5">Pick up by {formatDate(parseDate(req.pickupBy))}</p>}
                        </div>
                        <StatusBadge status={req.status} />
                      </div>
                      {req.status === "rejected" && req.rejectionReason && (
                        <div className="mt-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                          <p className="text-xs text-destructive">
                            <span className="font-semibold">Reason:</span> {req.rejectionReason}
                          </p>
                        </div>
                      )}
                      {req.status === "accepted" && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                          <CheckCircle2 size={13} /> Visit the library to collect your book before {formatDate(parseDate(req.pickupBy!))}.
                        </div>
                      )}
                      {req.status === "rejected" && !req.rejectionReason && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground bg-secondary px-3 py-2 rounded-lg">
                          <Info size={13} /> Request was not approved. Please visit the library for more info.
                        </div>
                      )}
                      {req.status === "pending" && (
                        <p className="mt-3 text-xs text-muted-foreground">Awaiting librarian review… Tap to cancel.</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "reservations" && (
        <div className="flex flex-col gap-4">
          {filteredReservations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center"><Bookmark size={28} className="text-muted-foreground" /></div>
              <p className="text-muted-foreground text-sm">No reservations matching filter.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredReservations.map(res => {
                const book = books.find(b => b.id === res.bookId);
                const isReady = res.status === "ready";
                const isClickable = res.status === "waiting";
                return (
                  <div key={res.id}
                    onClick={() => isClickable && book && onSelectBook(book)}
                    className={`flex gap-4 p-5 rounded-xl border transition-all ${isReady ? "border-emerald-200 bg-emerald-50/40" : "bg-card border-border"} ${isClickable ? "cursor-pointer hover:shadow-md hover:border-primary/30" : ""}`}>
                    <div className="w-14 h-20 rounded-lg overflow-hidden bg-secondary shrink-0">
                      <img src={book?.cover || "/book-cover-placeholder.png"} alt={res.bookTitle} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-foreground">{res.bookTitle}</p>
                          <p className="text-xs font-mono text-muted-foreground mt-1">Reserved {formatDate(parseDate(res.reservedAt))}</p>
                        </div>
                        <StatusBadge status={res.status} />
                      </div>
                      {res.status === "rejected" && res.rejectionReason && (
                        <div className="mt-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                          <p className="text-xs text-destructive">
                            <span className="font-semibold">Reason:</span> {res.rejectionReason}
                          </p>
                        </div>
                      )}
                      {res.status === "pending" && (
                        <p className="mt-2 text-xs text-blue-600 font-medium">Awaiting librarian approval...</p>
                      )}
                      {isReady ? (
                        <div className="mt-3">
                          <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-100 px-3 py-2 rounded-lg font-medium">
                            <BellRing size={13} /> Book is ready! Collect it by {formatDate(parseDate(res.claimBy!))}.
                          </div>
                        </div>
                      ) : res.status === "waiting" ? (
                        <p className="mt-2 text-xs text-muted-foreground">You are <span className="font-semibold text-foreground">#{res.queuePosition}</span> in queue. Tap to cancel.</p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
    </>
  );
}

function MemberHistory({ myHistory, books }: { myHistory: Loan[]; books: Book[] }) {
  // Apply sorting to history (returned loans should be oldest first at bottom, but here we want newest returns first)
  const sortedHistory = [...myHistory].sort((a, b) => {
    // For history, we want newest returns first
    const aDate = new Date(a.issued).getTime();
    const bDate = new Date(b.issued).getTime();
    return bDate - aDate; // Newest issued first (most recent borrows at top)
  });
  
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Reading History</h1>
        <p className="text-sm text-muted-foreground mt-1">{sortedHistory.length} books returned</p>
      </div>
      {sortedHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center"><History size={28} className="text-muted-foreground" /></div>
          <p className="text-muted-foreground text-sm">No borrowing history yet.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {sortedHistory.map((loan) => {
            const book = books.find(b => b.id === loan.bookId);
            return (
              <div key={loan.id} className="flex gap-5 p-5 rounded-xl bg-card border border-border">
                <div className="w-16 h-24 rounded-lg overflow-hidden bg-secondary shrink-0">
                  <img src={book?.cover || "/book-cover-placeholder.png"} alt={loan.book} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <h3 className="font-semibold text-foreground">{loan.book}</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">{book?.author}</p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Calendar size={12} />
                      <span>Issued: {formatDateTime(loan.issued)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <RotateCcw size={12} />
                      <span>Returned: {formatDate(parseDate(loan.due))}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MemberBrowse({ books, search, setSearch, onSelectBook, myRequests, myReservations }: {
  books: Book[]; search: string; setSearch: (s: string) => void;
  onSelectBook: (b: Book) => void;
  myRequests: BorrowRequest[]; myReservations: Reservation[];
}) {
  const [genre, setGenre] = useState("All");
  const [availability, setAvailability] = useState<"all" | "available">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  
  // Extract all unique genres from books (split multi-genre books)
  const allGenres = Array.from(
    new Set(
      books.flatMap(b => 
        b.genre.split(',').map(g => g.trim())
      )
    )
  ).sort();
  
  // Move "Other" to the end if it exists
  const otherIndex = allGenres.indexOf("Other");
  if (otherIndex > -1) {
    allGenres.splice(otherIndex, 1);
    allGenres.push("Other");
  }
  
  const genres = ["All", ...allGenres];
  
  const filtered = books.filter(b => {
    const matchSearch = b.title.toLowerCase().includes(search.toLowerCase()) || b.author.toLowerCase().includes(search.toLowerCase());
    
    // Check if the selected genre is in the book's genre list
    const bookGenres = b.genre.split(',').map(g => g.trim());
    const matchGenre = genre === "All" || bookGenres.includes(genre);
    
    const matchAvail = availability === "all" || b.available > 0;
    return matchSearch && matchGenre && matchAvail;
  });
  
  // Sort books
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "newest") {
      const aNum = parseInt(a.id.replace(/\D/g, '')) || 0;
      const bNum = parseInt(b.id.replace(/\D/g, '')) || 0;
      return bNum - aNum; // Descending (newest first)
    } else if (sortBy === "oldest") {
      const aNum = parseInt(a.id.replace(/\D/g, '')) || 0;
      const bNum = parseInt(b.id.replace(/\D/g, '')) || 0;
      return aNum - bNum; // Ascending (oldest first)
    } else {
      return a.title.localeCompare(b.title); // A-Z
    }
  });

  const getBookState = (bookId: string) => {
    const req = myRequests.find(r => r.bookId === bookId && (r.status === "pending" || r.status === "accepted"));
    const res = myReservations.find(r => r.bookId === bookId && (r.status === "waiting" || r.status === "ready"));
    if (req) return { label: req.status === "accepted" ? "Approved" : "Requested", color: "text-blue-700 bg-blue-100" };
    if (res) return { label: res.status === "ready" ? "Ready!" : `#${res.queuePosition}`, color: res.status === "ready" ? "text-emerald-700 bg-emerald-100" : "text-amber-700 bg-amber-100" };
    return null;
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Browse Catalog</h1>
        <p className="text-sm text-muted-foreground mt-1">{books.length} titles in the collection</p>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          <select 
            value={sortBy} 
            onChange={e => setSortBy(e.target.value as "newest" | "oldest" | "title")} 
            className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="title">Title A-Z</option>
          </select>
          <select 
            value={genre} 
            onChange={e => setGenre(e.target.value)} 
            className="px-3 py-1.5 pr-8 rounded border border-border bg-card text-xs font-mono text-foreground appearance-none bg-[length:12px_12px] bg-[position:calc(100%-8px)_center] bg-no-repeat"
            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")" }}
          >
            {genres.map(g => <option key={g}>{g}</option>)}
          </select>
          <button onClick={() => setAvailability(v => v === "all" ? "available" : "all")}
            className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${availability === "available" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}>
            {availability === "available" ? "Available" : "All Books"}
          </button>
        </div>
      </div>

      <p className="text-xs font-mono text-muted-foreground">{sorted.length} result{sorted.length !== 1 ? "s" : ""}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
        {sorted.map(book => {
          const state = getBookState(book.id);
          return (
            <div key={book.id} className="group flex flex-col gap-3 cursor-pointer" onClick={() => onSelectBook(book)}>
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-secondary">
                <img src={book.cover || "/book-cover-placeholder.png"} alt={book.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                {book.available === 0 && !state && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                    <span className="text-white text-xs font-mono font-medium tracking-wide">Unavailable</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-end justify-center pb-3">
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity text-white text-xs font-medium bg-black/60 px-3 py-1 rounded-full">View details</span>
                </div>
                {state && (
                  <span className={`absolute top-2 left-2 text-xs font-mono font-medium px-2 py-0.5 rounded ${state.color}`}>{state.label}</span>
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-foreground leading-snug line-clamp-2">{book.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{book.author} · {book.year}</p>
                {book.synopsis && (
                  <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{book.synopsis}</p>
                )}
                <div className="flex items-center justify-between mt-2 gap-2">
                  <div className="flex flex-wrap gap-1">
                    {book.genre.split(',').slice(0, 2).map((g, i) => (
                      <span key={i} className="text-xs px-2 py-0.5 rounded bg-secondary text-muted-foreground">{g.trim()}</span>
                    ))}
                  </div>
                  <span className={`text-xs font-mono font-medium ${book.available === 0 ? "text-destructive" : "text-emerald-700"}`}>
                    {book.available > 0 ? `${book.available} avail.` : "Out"}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center"><Search size={22} className="text-muted-foreground" /></div>
          <p className="text-sm text-muted-foreground">No books match your filters.</p>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// LOGIN SCREEN — with MFA step
// ══════════════════════════════════════════════════════════════

function LoginScreen({ onLogin, members }: { onLogin: (role: Role, memberId?: string) => void; members: Member[] }) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [pendingAuth, setPendingAuth] = useState<{ role: Role; memberId?: string } | null>(null);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [googleLoading, setGoogleLoading] = useState(false);

  const reset = () => {
    setEmail("");
    setPass("");
    setError("");
    setStep("credentials");
    setOtpCode("");
    setOtpError("");
    setLoading(false);
    setOtpLoading(false);
    setPendingAuth(null);
    setResendCountdown(0);
    setGoogleLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setGoogleLoading(true);

    try {
      const result = await signInWithGoogle();

      if (!result.success) {
        setError(result.message || "Google sign-in failed");
        setGoogleLoading(false);
        return;
      }

      const userProfile = result.user;

      // Check if account is suspended
      if (userProfile.status === "suspended") {
        setError("Your account has been suspended. Contact the library.");
        await auth.signOut();
        setGoogleLoading(false);
        return;
      }

      // Set email for OTP
      setEmail(userProfile.email);

      // Determine role
      const role: Role = userProfile.role === "admin" || userProfile.role === "librarian" ? "admin" : "member";
      const memberId = role === "member" ? userProfile.uid : undefined;
      setPendingAuth({ role, memberId });

      // Send OTP
      const otpResult = await sendOTPToEmail(userProfile.email);
      if (otpResult.success) {
        setStep("otp");
        setResendCountdown(30);
      } else {
        setError(otpResult.message);
      }
      setGoogleLoading(false);
    } catch (err: any) {
      setError("Google sign-in failed. Please try again.");
      setGoogleLoading(false);
    }
  };

  // Countdown timer for resend button
  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  const submitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signIn(email, pass, () => {
        alert("Your session has expired. Please log in again.");
        auth.signOut();
      });

      const userProfile = result.user;
      
      // Check if user's account is suspended  
      if ((userProfile.role === "student" || userProfile.role === "librarian") && members.length > 0) {
        const memberData = members.find(m => m.email.toLowerCase() === email.toLowerCase());
        if (memberData && memberData.status === "suspended") {
          setError("Your account has been suspended. Contact the library.");
          setLoading(false);
          return;
        }
      }

      // Determine role and save for after OTP verification
      const role: Role = userProfile.role === "admin" || userProfile.role === "librarian" ? "admin" : "member";
      const memberId = role === "member" ? userProfile.uid : undefined;
      setPendingAuth({ role, memberId });

      // Send OTP to email
      const otpResult = await sendOTPToEmail(email);
      if (otpResult.success) {
        setStep("otp");
        setResendCountdown(30); // 30 second cooldown for resend
      } else {
        setError(otpResult.message);
      }
      setLoading(false);
    } catch (err: any) {
      setError(err.message || "Invalid email or password. Please try again.");
      setLoading(false);
    }
  };

  const submitOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError("");
    setOtpLoading(true);

    try {
      const result = await verifyOTP(email, otpCode);
      
      if (result.valid && pendingAuth) {
        // OTP verified, complete login
        onLogin(pendingAuth.role, pendingAuth.memberId);
      } else {
        setOtpError(result.message);
        setOtpLoading(false);
      }
    } catch (err: any) {
      setOtpError("Failed to verify code. Please try again.");
      setOtpLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (resendCountdown > 0) return;
    
    setOtpError("");
    setOtpLoading(true);
    
    try {
      const result = await resendOTP(email);
      if (result.success) {
        setOtpError(""); // Clear any previous errors
        setOtpCode(""); // Clear the input
        setResendCountdown(30);
        // Show success message briefly
        setOtpError("New code sent to your email.");
        setTimeout(() => setOtpError(""), 3000);
      } else {
        setOtpError(result.message);
      }
    } catch (err: any) {
      setOtpError("Failed to resend code. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  // OTP Verification Step
  if (step === "otp") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
              <Mail size={26} className="text-primary-foreground" />
            </div>
            <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Check your email</h1>
            <p className="text-sm text-muted-foreground mt-2 text-center">
              We've sent a 6-digit verification code to<br />
              <span className="font-semibold text-foreground">{email}</span>
            </p>
          </div>
          <form onSubmit={submitOTP} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
            <Field label="Verification Code">
              <input
                className={`${inputCls} text-center text-xl tracking-[0.5em] font-mono`}
                placeholder="000000"
                value={otpCode}
                onChange={e => { 
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6)); 
                  setOtpError(""); 
                }}
                maxLength={6}
                autoFocus
                disabled={otpLoading}
              />
            </Field>
            {otpError && (
              <p className={`text-xs font-mono leading-relaxed ${otpError.startsWith('✓') ? 'text-green-600' : 'text-destructive'}`}>
                {otpError}
              </p>
            )}
            <button 
              type="submit" 
              disabled={otpCode.length !== 6 || otpLoading}
              className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
              {otpLoading ? "Verifying..." : "Verify & Sign In"}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button 
                type="button" 
                onClick={reset} 
                className="text-muted-foreground hover:text-foreground transition-colors">
                ← Back to sign in
              </button>
              <button 
                type="button" 
                onClick={handleResendOTP}
                disabled={resendCountdown > 0 || otpLoading}
                className="text-primary hover:opacity-80 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed">
                {resendCountdown > 0 ? `Resend (${resendCountdown}s)` : "Resend code"}
              </button>
            </div>
          </form>
          <div className="mt-4 p-3 bg-card/60 border border-border rounded-lg text-xs text-muted-foreground space-y-2">
            <p className="flex items-center gap-2">
              <Info size={14} className="text-primary" />
              <span>Check your email inbox and spam folder</span>
            </p>
            <p className="flex items-center gap-2">
              <Clock size={14} className="text-primary" />
              <span>Code expires in 10 minutes</span>
            </p>
            
          </div>
        </div>
      </div>
    );
  }

  // Credentials Step

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-4xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Athenaeum</h1>
          <p className="text-sm text-muted-foreground mt-1">Library Management System</p>
        </div>
        <form onSubmit={submitCredentials} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
          <Field label="Email Address">
            <input 
              className={inputCls} 
              type="email"
              placeholder="your@email.com" 
              value={email} 
              onChange={e => { setEmail(e.target.value); setError(""); }} 
              autoComplete="email"
              disabled={loading}
            />
          </Field>
          <Field label="Password">
            <input 
              className={inputCls} 
              type="password" 
              placeholder="••••••••" 
              value={pass} 
              onChange={e => { setPass(e.target.value); setError(""); }} 
              autoComplete="current-password"
              disabled={loading}
            />
          </Field>
          
          {/* Forgot password link */}
          <div className="flex justify-end -mt-2">
            <button 
              type="button"
              onClick={() => alert("Password reset feature coming soon! Contact library admin.")}
              className="text-xs text-primary hover:underline">
              Forgot password?
            </button>
          </div>
          
          {error && <p className="text-xs text-destructive font-mono leading-relaxed">{error}</p>}
          <button 
            type="submit" 
            disabled={loading || !email || !pass}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-40 disabled:cursor-not-allowed">
            {loading ? "Signing in..." : "Continue →"}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 border-t border-border"></div>
          <span className="text-xs text-muted-foreground">OR</span>
          <div className="flex-1 border-t border-border"></div>
        </div>

        {/* Google Sign-In Button */}
        <button
          onClick={handleGoogleSignIn}
          disabled={googleLoading || loading}
          className="w-full py-2.5 px-4 rounded bg-card border-2 border-border hover:bg-secondary transition-colors flex items-center justify-center gap-3 text-sm font-medium text-foreground disabled:opacity-40 disabled:cursor-not-allowed shadow-sm">
          {googleLoading ? (
            <>
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        {/* Sign up link - Clean style */}
        <p className="text-center text-sm text-muted-foreground mt-6">
          Don't have an account? <button onClick={() => window.location.href = '/signup'} className="text-foreground font-semibold hover:text-primary transition-colors">Sign up</button>
        </p>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// ROOT
// ══════════════════════════════════════════════════════════════

interface AppProps {
  currentUser: User;
}

export default function App({ currentUser }: AppProps) {
  // Map Firebase UserRole to App's Role type
  // "student" and "librarian" in Firebase map to "member" and "admin" respectively in the App
  const appRole: Role = currentUser.role === 'student' ? 'member' : 
                        currentUser.role === 'librarian' ? 'admin' : 
                        'admin'; // 'admin' stays as 'admin'
  
  const [session, setSession] = useState<{ role: Role; memberId?: string }>({ 
    role: appRole, 
    memberId: currentUser.role === 'student' ? currentUser.uid : undefined 
  });
  const [loading, setLoading] = useState(true);
  
  const [books, setBooks] = useState<Book[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [borrowRequests, setBorrowRequests] = useState<BorrowRequest[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>(initialNotifications);
  const [darkMode, setDarkMode] = useState(() => {
    // Load dark mode preference from localStorage
    const saved = localStorage.getItem('darkMode');
    return saved ? JSON.parse(saved) : false;
  });
  const [adminName, setAdminName] = useState(currentUser.displayName);

  // Load data from Firebase on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        // Loading data for current user
        const isAdminOrLibrarian = currentUser.role === 'admin' || currentUser.role === 'librarian';
        
        // Always load books (everyone can see books)
        const booksData = await getAllBooks();
        setBooks(booksData.map(firebaseBookToUI));
        
        // Only load all loans, members, requests, and reservations for admins/librarians
        if (isAdminOrLibrarian) {
          const [loansData, membersData, requestsData, reservationsData, notificationsData] = await Promise.all([
            getAllLoans(),
            getAllMembers(),
            getAllBorrowRequests(),
            getAllReservations(),
            getLibrarianNotifications(),
          ]);
          setLoans(loansData.map(firebaseLoanToUI));
          setMembers(membersData.map(firebaseMemberToUI));
          setBorrowRequests(requestsData.map(firebaseBorrowRequestToUI));
          setReservations(reservationsData.map(firebaseReservationToUI));
          setNotifications(notificationsData.map(firebaseNotificationToUI));
        } else {
          const [loansData, requestsData, reservationsData, notificationsData] = await Promise.all([
            getMemberLoans(currentUser.uid),
            getMemberBorrowRequests(currentUser.uid),
            getMemberReservations(currentUser.uid),
            getUserNotifications(currentUser.uid),
          ]);
          // For regular members, load their loans but not all members list
          setLoans(loansData.map(firebaseLoanToUI));
          setMembers([]);
          setBorrowRequests(requestsData.map(firebaseBorrowRequestToUI));
          setReservations(reservationsData.map(firebaseReservationToUI));
          setNotifications(notificationsData.map(firebaseNotificationToUI));
        }
      } catch (error) {
        // Silent error - production mode
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [currentUser]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    // Save dark mode preference to localStorage
    localStorage.setItem('darkMode', JSON.stringify(darkMode));
  }, [darkMode]);

  const handleLogin = (role: Role, memberId?: string) => setSession({ role, memberId });
  const handleLogout = () => {
    auth.signOut(); // This will trigger SecureApp to show login screen
  };

  const handleRefresh = async () => {
    try {
      const isAdminOrLibrarian = currentUser.role === 'admin' || currentUser.role === 'librarian';
      
      if (isAdminOrLibrarian) {
        const [loansData, requestsData, reservationsData] = await Promise.all([
          getAllLoans(),
          getAllBorrowRequests(),
          getAllReservations(),
        ]);
        setLoans(loansData.map(firebaseLoanToUI));
        setBorrowRequests(requestsData.map(firebaseBorrowRequestToUI));
        setReservations(reservationsData.map(firebaseReservationToUI));
      } else {
        const [loansData, requestsData, reservationsData] = await Promise.all([
          getMemberLoans(currentUser.uid),
          getMemberBorrowRequests(currentUser.uid),
          getMemberReservations(currentUser.uid),
        ]);
        setLoans(loansData.map(firebaseLoanToUI));
        setBorrowRequests(requestsData.map(firebaseBorrowRequestToUI));
        setReservations(reservationsData.map(firebaseReservationToUI));
      }
    } catch (error) {
      // Silent error - production mode
    }
  };

  const handleRequestBorrow = async (memberId: string, memberName: string, bookId: string) => {
    const book = books.find(b => b.id === bookId);
    if (!book) return;
    
    try {
      const request = await createBorrowRequest(memberId, memberName, bookId, book.title);
      const uiRequest = firebaseBorrowRequestToUI(request);
      setBorrowRequests(prev => [...prev, uiRequest]);
      
      // Create notification for librarian in Firebase
      const notification = await createNotification(
        "librarian",
        "new_request",
        `${memberName} has requested to borrow "${book.title}".`,
        { bookId: bookId, requestId: request.id }
      );
      setNotifications(prev => [...prev, firebaseNotificationToUI(notification)]);
      
    } catch (error) {
      console.error("❌ Failed to create borrow request:", error);
    }
  };

  const handleReserve = async (memberId: string, memberName: string, bookId: string) => {
    const book = books.find(b => b.id === bookId);
    if (!book) return;
    
    try {
      const reservation = await createReservation(memberId, memberName, bookId, book.title);
      const uiReservation = firebaseReservationToUI(reservation);
      setReservations(prev => [...prev, uiReservation]);
      
      // Create notification for librarian in Firebase
      const notification = await createNotification(
        "librarian",
        "new_request",
        `${memberName} has reserved "${book.title}".`,
        { bookId: bookId, reservationId: reservation.id }
      );
      setNotifications(prev => [...prev, firebaseNotificationToUI(notification)]);
      
    } catch (error) {
      console.error("❌ Failed to create reservation:", error);
    }
  };

  const handleRequestReturn = async (loanId: string) => {
    const loan = loans.find(l => l.id === loanId);
    if (!loan) return;

    try {
      await requestLoanReturn(loanId, currentUser.uid, currentUser.displayName);
      setLoans(prev => prev.map(l => l.id === loanId ? { ...l, returnRequested: true } : l));

      const notification = await createNotification(
        "librarian",
        "return_requested",
        `${loan.member} has requested to return "${loan.book}".`,
        { loanId: loanId, bookId: loan.bookId }
      );
      setNotifications(prev => [...prev, firebaseNotificationToUI(notification)]);
    } catch (error: any) {
      console.error("❌ Failed to request loan return:", error);
      alert(error.message || "Failed to request return");
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    try {
      await updateBorrowRequestStatus(reqId, "cancelled");
      setBorrowRequests(prev => prev.map(r => r.id === reqId ? { ...r, status: "cancelled" } : r));
    } catch (error) {
      console.error("❌ Failed to cancel request:", error);
    }
  };

  const handleCancelReservation = async (resId: string) => {
    try {
      await updateReservationStatus(resId, "cancelled");
      setReservations(prev => prev.map(r => r.id === resId ? { ...r, status: "cancelled" } : r));
    } catch (error) {
      console.error("❌ Failed to cancel reservation:", error);
    }
  };

  const handleReturn = async (id: string) => {
    const loan = loans.find(l => l.id === id);
    if (!loan) return;

    try {
      await returnLoanInFirebase(id, currentUser.uid, currentUser.displayName);

      const returnDate = todayStr();
      const dueDate = loan.due;
      setLoans(prev => prev.map(l => l.id === id ? { ...l, status: "returned", returnRequested: false } : l));
      setBooks(prev => prev.map(b => b.id === loan.bookId ? { ...b, available: b.available + 1 } : b));

      const waitingForBook = reservations
        .filter(r => r.bookId === loan.bookId && r.status === "waiting")
        .sort((a, b) => a.queuePosition - b.queuePosition);

      if (waitingForBook.length === 0) {
        return;
      }

      const first = waitingForBook[0];
      const claimEnd = addDays(returnDate > dueDate ? returnDate : dueDate, 2);

      await updateReservationStatus(first.id, "ready");

      setReservations(prev => prev.map(r => {
        if (r.id === first.id) return { ...r, status: "ready" as ReservationStatus, claimBy: claimEnd, notifiedAt: returnDate };
        if (r.bookId === loan.bookId && r.status === "waiting" && r.id !== first.id) return { ...r, queuePosition: r.queuePosition - 1 };
        return r;
      }));

      setNotifications(prev => {
        const notificationsToAdd = [
          {
            id: nid(),
            to: first.memberId,
            type: "book_available",
            message: `"${loan.book}" is now available for you to collect. Please pick it up by ${claimEnd}.${returnDate < dueDate ? " The book was returned early — you have extra time to collect." : ""}`,
            createdAt: returnDate,
            read: false,
            relatedBookId: loan.bookId,
            relatedReservationId: first.id,
          },
        ];

        if (waitingForBook.length > 1) {
          const queueUpdates = waitingForBook.slice(1).map(r => ({
            id: nid(),
            to: r.memberId,
            type: "queue_update",
            message: `Your queue position for "${loan.book}" has moved up to #${r.queuePosition - 1}.`,
            createdAt: returnDate,
            read: false,
            relatedBookId: loan.bookId,
            relatedReservationId: r.id,
          }));
          return [...prev, ...notificationsToAdd, ...queueUpdates];
        }

        return [...prev, ...notificationsToAdd];
      });
    } catch (error: any) {
      console.error("❌ Failed to return loan:", error);
      alert(error.message || "Failed to return loan");
    }
  };

  const handleMarkLoanOverdue = async (loanId: string) => {
    const loan = loans.find(l => l.id === loanId);
    if (!loan) return;

    try {
      await updateLoanStatus(loanId, "overdue");
      setLoans(prev => prev.map(l => l.id === loanId ? { ...l, status: "overdue" } : l));

      const notification = await createNotification(
        loan.memberId,
        "loan_overdue",
        `Your loan for "${loan.book}" has been marked overdue by a librarian.`,
        { loanId, bookId: loan.bookId }
      );
      setNotifications(prev => [...prev, firebaseNotificationToUI(notification)]);
    } catch (error: any) {
      console.error("❌ Failed to mark loan overdue:", error);
      alert(error.message || "Failed to mark loan overdue");
    }
  };

  const handleUpdateMemberName = (memberId: string, name: string) => {
    setMembers(prev => prev.map(m => m.id === memberId ? { ...m, name } : m));
  };

  const handleMarkMemberNotifRead = async (memberId: string) => {
    try {
      await markAllNotificationsAsRead(memberId);
      setNotifications(prev => prev.map(n => n.to === memberId ? { ...n, read: true } : n));
    } catch (error) {
      console.error("❌ Failed to mark member notifications as read:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  // Session is always set from currentUser prop passed by SecureApp
  // No need to check for !session since SecureApp handles authentication

  if (session.role === "member") {
    // For student members, create a member object from currentUser
    // since we don't load all members for students (only admins/librarians see all members)
    let member: Member | undefined;
    
    if (currentUser.role === 'student') {
      member = {
        id: currentUser.uid,
        name: currentUser.displayName,
        email: currentUser.email,
        phone: undefined, // TODO: Load from Firestore users collection if needed
        joined: toDateString(new Date()),
        loans: 0, // Will be calculated from actual loan data
        active: 0, // Will be calculated from actual loan data
        status: 'active' as MemberStatus,
      };
    } else {
      member = members.find(m => m.id === session.memberId);
    }
    
    if (!member) {
      return (
        <div className="flex h-screen items-center justify-center bg-background">
          <div className="text-center">
            <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground text-sm">Loading member data...</p>
          </div>
        </div>
      );
    }
    const myRequests = borrowRequests.filter(r => r.memberId === member.id);
    const myReservations = reservations.filter(r => r.memberId === member.id);
    const myNotifications = notifications.filter(n => n.to === member.id);
    return (
      <MemberDashboard
        currentUser={currentUser}
        member={member} loans={loans} books={books}
        borrowRequests={myRequests} reservations={myReservations} notifications={myNotifications}
        onLogout={handleLogout}
        onRequestBorrow={handleRequestBorrow}
        onReserve={handleReserve}
        onCancelRequest={handleCancelRequest}
        onCancelReservation={handleCancelReservation}
        onReturn={handleRequestReturn}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onUpdateName={(name) => handleUpdateMemberName(member.id, name)}
        onMarkNotifRead={() => handleMarkMemberNotifRead(member.id)}
        handleRefresh={handleRefresh}
      />
    );
  }

  return (
    <AdminDashboard
      currentUser={currentUser}
      onLogout={handleLogout}
      books={books} loans={loans} members={members}
      borrowRequests={borrowRequests} reservations={reservations} notifications={notifications}
      setBooks={setBooks} setLoans={setLoans} setMembers={setMembers}
      setBorrowRequests={setBorrowRequests} setReservations={setReservations} setNotifications={setNotifications}
      onMarkOverdue={handleMarkLoanOverdue}
      darkMode={darkMode} setDarkMode={setDarkMode}
      adminName={adminName} setAdminName={setAdminName}
      handleRefresh={handleRefresh}
    />
  );
}
