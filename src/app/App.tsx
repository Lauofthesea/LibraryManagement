import React, { useState, useRef, useEffect } from "react";
import {
  BookOpen,
  Users,
  ClipboardList,
  BarChart2,
  Search,
  BookMarked,
  AlertCircle,
  CheckCircle2,
  Clock,
  RotateCcw,
  Plus,
  Filter,
  Download,
  LogOut,
  X,
  Trash2,
  Ban,
  Mail,
  Calendar,
  BookCopy,
  ShieldOff,
  ShieldCheck,
  Edit,
  Shield,
  Lock,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";

import { User, Book, Loan, Member } from "../types";
import { getAllBooks, addBook, updateBook, deleteBook } from "../services/bookService";
import { getAllLoans, issueLoan, returnLoan, getMemberLoans } from "../services/loanService";
import { getAllMembers, addMember, suspendMember, reinstateMember, deleteMember } from "../services/memberService";
import { signOutUser } from "../services/mockAuthService";
import { Toaster, toast } from "sonner";
import "../utils/debugUtils"; // Load debug utilities
import { SecurityDashboard } from "../components/security/SecurityDashboard";
import { PasswordChangeModal } from "../components/security/PasswordChangeModal";
import {
  logAuditEvent,
  logSecurityEvent,
  checkRateLimit,
  getSecuritySummary,
} from "../services/securityService";
import { checkPasswordExpiry } from "../services/mockAuthService";

type View = "catalog" | "loans" | "members" | "reports" | "security";

interface AppProps {
  currentUser: User;
  onLogout?: () => void;
}

// Navigation items - filtered by role in the component
const librarianNavItems = [
  { id: "catalog" as View, icon: BookOpen, label: "Catalog" },
  { id: "loans" as View, icon: BookMarked, label: "Loans" },
  { id: "members" as View, icon: Users, label: "Members" },
  { id: "reports" as View, icon: BarChart2, label: "Reports" },
  { id: "security" as View, icon: Shield, label: "Security" },
];

const studentNavItems = [
  { id: "catalog" as View, icon: BookOpen, label: "Catalog" },
  { id: "loans" as View, icon: BookMarked, label: "My Loans" },
];

const GENRES = ["Fiction", "Science", "Philosophy", "History", "Art", "Memoir", "Psychology", "Biography", "Technology", "Other"];

function useClickOutside(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) cb(); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, cb]);
}

// ── Modal ─────────────────────────────────────────────────────
function Modal({ title, onClose, children, size = "md" }: {
  title: string; onClose: () => void; children: React.ReactNode; size?: "md" | "lg";
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative bg-card border border-border rounded-xl shadow-2xl w-full z-10 ${size === "lg" ? "max-w-2xl" : "max-w-md"}`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h3 className="font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif", fontSize: "1.2rem" }}>{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground">
            <X size={16} />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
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
  const styles: Record<string, { cls: string; icon: React.ReactNode }> = {
    active: { cls: "bg-emerald-100 text-emerald-800", icon: <Clock size={11} /> },
    overdue: { cls: "bg-red-100 text-red-700", icon: <AlertCircle size={11} /> },
    returned: { cls: "bg-stone-200 text-stone-600", icon: <CheckCircle2 size={11} /> },
    suspended: { cls: "bg-amber-100 text-amber-700", icon: <Ban size={11} /> },
  };
  const s = styles[status] ?? styles.active;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-medium ${s.cls}`}>
      {s.icon}{status}
    </span>
  );
}

// ── Add Book modal ────────────────────────────────────────────
function AddBookModal({ onClose, onAdd, currentUser }: { onClose: () => void; onAdd: () => void; currentUser: User }) {
  const [form, setForm] = useState({ title: "", author: "", genre: "Fiction", year: "", copies: "" });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.author || !form.copies) return;
    
    try {
      const bookData: Omit<Book, "id" | "addedAt" | "updatedAt"> = {
        title: form.title,
        author: form.author,
        genre: form.genre,
        year: parseInt(form.year) || new Date().getFullYear(),
        copies: parseInt(form.copies) || 1,
        available: parseInt(form.copies) || 1,
        dewey: "—",
        addedBy: currentUser.uid,
      };
      console.log("Adding book with data:", bookData);
      await addBook(bookData, currentUser.uid, currentUser.displayName);
      toast.success("Book added successfully!");
      onClose();
      onAdd();
    } catch (error: any) {
      console.error("Failed to add book:", error);
      toast.error(error.message || "Failed to add book");
    }
  };

  return (
    <Modal title="Add New Book" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Title"><input className={inputCls} placeholder="Book title" value={form.title} onChange={set("title")} required /></Field>
        <Field label="Author"><input className={inputCls} placeholder="Author name" value={form.author} onChange={set("author")} required /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Genre">
            <select className={inputCls} value={form.genre} onChange={set("genre")}>
              {GENRES.map(g => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Year"><input className={inputCls} placeholder="e.g. 1984" value={form.year} onChange={set("year")} type="number" /></Field>
        </div>
        <Field label="Copies"><input className={inputCls} placeholder="1" value={form.copies} onChange={set("copies")} type="number" min="1" required /></Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
          <button type="submit" className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium">Add Book</button>
        </div>
      </form>
    </Modal>
  );
}

// ── Add Member modal ──────────────────────────────────────────
function AddMemberModal({ onClose, onAdd, currentUser }: { onClose: () => void; onAdd: () => void; currentUser: User }) {
  const [form, setForm] = useState({ name: "", email: "" });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email) return;
    
    try {
      await addMember(
        {
          name: form.name,
          email: form.email,
          role: "student",
        },
        currentUser.uid,
        currentUser.displayName
      );
      toast.success("Member registered successfully!");
      onClose();
      onAdd();
    } catch (error: any) {
      toast.error(error.message || "Failed to add member");
    }
  };

  return (
    <Modal title="Register New Member" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Full Name"><input className={inputCls} placeholder="Member full name" value={form.name} onChange={set("name")} required /></Field>
        <Field label="Email Address"><input className={inputCls} placeholder="email@example.com" type="email" value={form.email} onChange={set("email")} required /></Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
          <button type="submit" className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium">Register Member</button>
        </div>
      </form>
    </Modal>
  );
}

// ── Issue Loan modal ──────────────────────────────────────────
function IssueLoanModal({ books, members, onClose, onAdd, currentUser }: {
  books: Book[]; members: Member[]; onClose: () => void; onAdd: () => void; currentUser: User;
}) {
  const [memberId, setMemberId] = useState("");
  const [bookId, setBookId] = useState("");
  const [due, setDue] = useState("");
  const availableBooks = books.filter(b => b.available > 0);
  const activeMembers = members.filter(m => m.status !== "suspended");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = members.find(m => m.id === memberId);
    const book = books.find(b => b.id === bookId);
    if (!member || !book || !due) return;
    
    try {
      await issueLoan(
        memberId,
        member.name,
        bookId,
        book.title,
        currentUser.uid,
        currentUser.displayName
      );
      toast.success("Loan issued successfully!");
      onClose();
      onAdd();
    } catch (error: any) {
      toast.error(error.message || "Failed to issue loan");
    }
  };

  return (
    <Modal title="Issue Loan" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Member">
          <select className={inputCls} value={memberId} onChange={e => setMemberId(e.target.value)} required>
            <option value="">Select member…</option>
            {activeMembers.map(m => <option key={m.id} value={m.id}>{m.name} ({m.id})</option>)}
          </select>
        </Field>
        <Field label="Book">
          <select className={inputCls} value={bookId} onChange={e => setBookId(e.target.value)} required>
            <option value="">Select book…</option>
            {availableBooks.map(b => <option key={b.id} value={b.id}>{b.title} ({b.available} avail.)</option>)}
          </select>
        </Field>
        <Field label="Due Date">
          <input className={inputCls} type="date" value={due} onChange={e => setDue(e.target.value)} required min={new Date().toISOString().split("T")[0]} />
        </Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
          <button type="submit" className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium">Issue Loan</button>
        </div>
      </form>
    </Modal>
  );
}

// ── Delete confirm modal ──────────────────────────────────────
function DeleteMemberModal({ member, onClose, onConfirm }: { member: Member; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal title="Delete Member" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-4 p-4 bg-destructive/8 border border-destructive/20 rounded-lg">
          <div className="w-9 h-9 rounded-full bg-destructive/15 flex items-center justify-center shrink-0 mt-0.5">
            <Trash2 size={16} className="text-destructive" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">{member.name}</p>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">{member.id} · {member.email}</p>
            <p className="text-xs text-muted-foreground mt-2">This will permanently remove the member and all associated records. This action cannot be undone.</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
          <button onClick={onConfirm} className="flex-1 px-4 py-2 rounded bg-destructive text-destructive-foreground text-sm hover:opacity-90 transition-opacity font-medium">Delete Member</button>
        </div>
      </div>
    </Modal>
  );
}

// ── Logout confirm ────────────────────────────────────────────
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

// ── Book detail panel ─────────────────────────────────────────
function BookPanel({ book, loans, onClose, onEdit, onDelete }: {
  book: Book; loans: Loan[]; onClose: () => void;
  onEdit: () => void; onDelete: () => void;
}) {
  const bookLoans = loans.filter(l => l.bookTitle === book.title);
  const activeLoans = bookLoans.filter(l => l.status === "active" || l.status === "overdue");

  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-end">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-card border-l border-border flex flex-col shadow-2xl overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Book Details</p>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground"><X size={16} /></button>
        </div>

        {/* Book Info */}
        <div className="px-6 py-6 border-b border-border">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-lg bg-primary/10 flex items-center justify-center text-lg font-semibold text-primary shrink-0">
              <BookOpen size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{book.title}</h2>
              <p className="text-sm text-muted-foreground mt-1">{book.author}</p>
              <p className="text-xs font-mono text-muted-foreground mt-0.5">{book.id}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-5">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Genre</span>
              <span className="text-sm text-foreground">{book.genre}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Year</span>
              <span className="text-sm text-foreground">{book.year}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Total Copies</span>
              <span className="text-sm text-foreground">{book.copies}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Available</span>
              <span className={`text-sm font-medium ${book.available === 0 ? "text-destructive" : "text-emerald-700"}`}>{book.available}</span>
            </div>
          </div>
        </div>

        {/* Active Loans */}
        <div className="px-6 py-5 flex-1">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Active Loans ({activeLoans.length})</p>
          {activeLoans.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active loans for this book.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {activeLoans.map(loan => (
                <div key={loan.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-secondary/50 border border-border">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{loan.memberName}</p>
                    <p className="text-xs font-mono text-muted-foreground mt-0.5">Due {new Date(loan.dueDate).toLocaleDateString()}</p>
                    <p className="text-xs font-mono text-muted-foreground">{loan.memberId}</p>
                  </div>
                  <StatusBadge status={loan.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-border flex gap-3 shrink-0">
          <button
            onClick={onEdit}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-border bg-card text-foreground text-sm font-medium hover:bg-secondary transition-colors"
          >
            <Edit size={14} /> Edit
          </button>
          <button
            onClick={onDelete}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-destructive/30 bg-destructive/8 text-destructive text-sm font-medium hover:bg-destructive/15 transition-colors"
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Edit Book modal ───────────────────────────────────────────
function EditBookModal({ book, onClose, onSave, currentUser }: { book: Book; onClose: () => void; onSave: () => void; currentUser: User }) {
  const [form, setForm] = useState({ 
    title: book.title, 
    author: book.author, 
    genre: book.genre, 
    year: book.year.toString(), 
    copies: book.copies.toString(), 
    available: book.available.toString()
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.author || !form.copies) return;
    
    try {
      const bookData = {
        title: form.title,
        author: form.author,
        genre: form.genre,
        year: parseInt(form.year) || new Date().getFullYear(),
        copies: parseInt(form.copies) || 1,
        available: parseInt(form.available) || 0,
        dewey: book.dewey,
      };
      await updateBook(book.id, bookData, currentUser.uid, currentUser.displayName);
      toast.success("Book updated successfully!");
      onClose();
      onSave();
    } catch (error: any) {
      toast.error(error.message || "Failed to update book");
    }
  };

  return (
    <Modal title="Edit Book" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Title"><input className={inputCls} placeholder="Book title" value={form.title} onChange={set("title")} required /></Field>
        <Field label="Author"><input className={inputCls} placeholder="Author name" value={form.author} onChange={set("author")} required /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Genre">
            <select className={inputCls} value={form.genre} onChange={set("genre")}>
              {GENRES.map(g => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Year"><input className={inputCls} placeholder="e.g. 1984" value={form.year} onChange={set("year")} type="number" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Copies"><input className={inputCls} placeholder="1" value={form.copies} onChange={set("copies")} type="number" min="1" required /></Field>
          <Field label="Available"><input className={inputCls} placeholder="0" value={form.available} onChange={set("available")} type="number" min="0" /></Field>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors">Cancel</button>
          <button type="submit" className="flex-1 px-4 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity font-medium">Update Book</button>
        </div>
      </form>
    </Modal>
  );
}

function CatalogView({ search, books: booksData, loans: loansData, currentUser, onRefresh }: { 
  search: string; 
  books: Book[]; 
  loans: Loan[];
  currentUser: User; 
  onRefresh: () => void 
}) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [filterGenre, setFilterGenre] = useState<string>("All");
  const filterRef = useRef<HTMLDivElement>(null);
  useClickOutside(filterRef, () => setShowFilter(false));

  const isLibrarian = currentUser.role === "librarian" || currentUser.role === "admin";

  // Get unique genres for filter
  const genres = ["All", ...Array.from(new Set(booksData.map(b => b.genre))).sort()];

  const filtered = booksData.filter(b => {
    const matchSearch = (b.title?.toLowerCase() || '').includes(search.toLowerCase()) ||
      (b.author?.toLowerCase() || '').includes(search.toLowerCase()) ||
      (b.genre?.toLowerCase() || '').includes(search.toLowerCase());
    const matchGenre = filterGenre === "All" || b.genre === filterGenre;
    return matchSearch && matchGenre;
  });

  const handleDelete = async (bookId: string, bookTitle: string) => {
    if (!confirm(`Are you sure you want to delete "${bookTitle}"?`)) return;
    
    try {
      await deleteBook(bookId, currentUser.uid, currentUser.displayName);
      toast.success("Book deleted successfully!");
      setSelectedBook(null);
      onRefresh();
    } catch (error: any) {
      toast.error(error.message || "Failed to delete book");
    }
  };

  return (
    <>
      {showAddModal && <AddBookModal onClose={() => setShowAddModal(false)} onAdd={onRefresh} currentUser={currentUser} />}
      {editingBook && <EditBookModal book={editingBook} onClose={() => setEditingBook(null)} onSave={onRefresh} currentUser={currentUser} />}
      {selectedBook && (
        <BookPanel 
          book={selectedBook} 
          loans={loansData}
          onClose={() => setSelectedBook(null)} 
          onEdit={() => { setEditingBook(selectedBook); setSelectedBook(null); }}
          onDelete={() => handleDelete(selectedBook.id, selectedBook.title)}
        />
      )}
      
      <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Book Catalog</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{booksData.length} titles · {booksData.reduce((a, b) => a + b.copies, 0)} total copies</p>
        </div>
        <div className="flex gap-2">
          <div className="relative" ref={filterRef}>
            <button
              onClick={() => setShowFilter(!showFilter)}
              className={`flex items-center gap-2 px-3 py-2 rounded border border-border text-sm transition-colors ${showFilter || filterGenre !== "All" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary"}`}
            >
              <Filter size={14} /> {filterGenre === "All" ? "Filter" : filterGenre}
            </button>
            {showFilter && (
              <div className="absolute top-full right-0 mt-1 bg-card border border-border rounded-lg shadow-lg py-1 z-20 min-w-36">
                {genres.map(g => (
                  <button
                    key={g}
                    onClick={() => { setFilterGenre(g); setShowFilter(false); }}
                    className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterGenre === g ? "text-primary font-medium" : "text-foreground hover:bg-secondary"}`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>
          {isLibrarian && (
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-3 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity"
            >
              <Plus size={14} /> Add Book
            </button>
          )}
        </div>
      </div>

      {/* Filter Panel */}
      {false && showFilter && (
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium">Genre:</span>
            <div className="flex flex-wrap gap-2">
              {genres.map(genre => (
                <button
                  key={genre}
                  onClick={() => setFilterGenre(genre)}
                  className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${
                    filterGenre === genre
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>
            {filterGenre !== "all" && (
              <button
                onClick={() => setFilterGenre("all")}
                className="text-xs text-muted-foreground hover:text-foreground underline ml-auto"
              >
                Clear filter
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-secondary/50">
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">ID</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Title</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden md:table-cell">Author</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Genre</th>
              <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Avail.</th>
              <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Copies</th>
            </tr>
          </thead>
            <tbody>
            {filtered.map((book) => (
              <tr
                key={book.id}
                onClick={() => setSelectedBook(book)}
                className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors cursor-pointer group relative"
              >
                <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">{book.id}</td>
                <td className="px-4 py-3.5 font-medium text-foreground group-hover:text-primary transition-colors">{book.title}</td>
                <td className="px-4 py-3.5 text-muted-foreground hidden md:table-cell">{book.author}</td>
                <td className="px-4 py-3.5 hidden lg:table-cell">
                  <span className="px-2 py-0.5 rounded bg-secondary text-secondary-foreground text-xs">{book.genre}</span>
                </td>
                <td className="px-4 py-3.5 text-center">
                  <span className={`font-mono text-sm font-medium ${book.available === 0 ? "text-destructive" : "text-emerald-700"}`}>
                    {book.available}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-center font-mono text-sm text-muted-foreground">{book.copies}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="px-4 py-12 text-center text-muted-foreground text-sm">No books match your search.</div>
        )}
      </div>
    </div>
    </>
  );
}

function LoansView({ search, loans: loansData, books, members, currentUser, onRefresh }: { 
  search: string; 
  loans: Loan[]; 
  books: Book[];
  members: Member[];
  currentUser: User; 
  onRefresh: () => void 
}) {
  const [filter, setFilter] = useState<"all" | "active" | "overdue" | "returned">("all");
  const [showIssueLoanModal, setShowIssueLoanModal] = useState(false);
  const isLibrarian = currentUser.role === "librarian" || currentUser.role === "admin";

  const filtered = loansData.filter(l => {
    const matchSearch = (l.memberName?.toLowerCase() || '').includes(search.toLowerCase()) || 
                        (l.bookTitle?.toLowerCase() || '').includes(search.toLowerCase());
    const matchFilter = filter === "all" || l.status === filter;
    return matchSearch && matchFilter;
  });

  const overdue = loansData.filter(l => l.status === "overdue").length;

  const handleReturn = async (loanId: string) => {
    if (!confirm("Mark this loan as returned?")) return;
    
    try {
      await returnLoan(loanId, currentUser.uid, currentUser.displayName);
      toast.success("Book returned successfully!");
      onRefresh();
    } catch (error: any) {
      toast.error(error.message || "Failed to return book");
    }
  };

  return (
    <>
      {showIssueLoanModal && (
        <IssueLoanModal 
          books={books} 
          members={members} 
          onClose={() => setShowIssueLoanModal(false)} 
          onAdd={onRefresh} 
          currentUser={currentUser} 
        />
      )}
      
      <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>{isLibrarian ? "Loans" : "My Loans"}</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{loansData.filter(l => l.status === "active").length} active · <span className="text-destructive font-medium">{overdue} overdue</span></p>
        </div>
        {isLibrarian && (
          <button
            onClick={() => setShowIssueLoanModal(true)}
            className="flex items-center gap-2 px-3 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity"
          >
            <Plus size={14} /> Issue Loan
          </button>
        )}
      </div>

      <div className="flex gap-2 flex-wrap">
        {(["all", "active", "overdue", "returned"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${filter === f ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-secondary"}`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-secondary/50">
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Loan ID</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Member</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden md:table-cell">Book</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Issued</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Due Date</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(loan => (
              <tr key={loan.id} className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors">
                <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">{loan.id}</td>
                <td className="px-4 py-3.5">
                  <div className="font-medium text-foreground">{loan.memberName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{loan.memberId}</div>
                </td>
                <td className="px-4 py-3.5 text-muted-foreground hidden md:table-cell">{loan.bookTitle}</td>
                <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground hidden lg:table-cell">{loan.issuedAt.toLocaleDateString()}</td>
                <td className="px-4 py-3.5 font-mono text-xs text-foreground">{loan.dueDate.toLocaleDateString()}</td>
                <td className="px-4 py-3.5"><StatusBadge status={loan.status} /></td>
                <td className="px-4 py-3.5">
                  {loan.status !== "returned" && isLibrarian && (
                    <button
                      onClick={() => handleReturn(loan.id)}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <RotateCcw size={12} /> Return
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="px-4 py-12 text-center text-muted-foreground text-sm">No loans found.</div>
        )}
      </div>
    </div>
    </>
  );
}

function MembersView({ search, members: membersData, currentUser, onRefresh }: { 
  search: string; 
  members: Member[];
  currentUser: User;
  onRefresh: () => void;
}) {
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [memberLoans, setMemberLoans] = useState<Loan[]>([]);
  const isLibrarian = currentUser.role === "librarian" || currentUser.role === "admin";

  const filtered = membersData.filter(m =>
    (m.name?.toLowerCase() || '').includes(search.toLowerCase()) ||
    (m.email?.toLowerCase() || '').includes(search.toLowerCase())
  );

  // Load member loans when a member is selected
  useEffect(() => {
    if (selectedMember) {
      loadMemberLoans(selectedMember.id);
    }
  }, [selectedMember]);

  const loadMemberLoans = async (memberId: string) => {
    try {
      const loans = await getMemberLoans(memberId);
      setMemberLoans(loans);
    } catch (error) {
      console.error("Failed to load member loans:", error);
      setMemberLoans([]);
    }
  };

  const handleSuspend = async (memberId: string) => {
    try {
      const member = membersData.find(m => m.id === memberId);
      if (!member) return;
      
      if (member.status === "suspended") {
        await reinstateMember(memberId, currentUser.uid, currentUser.displayName);
        toast.success("Member reinstated successfully");
      } else {
        await suspendMember(memberId, currentUser.uid, currentUser.displayName);
        toast.success("Member suspended successfully");
      }
      
      setSelectedMember(null);
      onRefresh();
    } catch (error: any) {
      toast.error(error.message || "Failed to update member status");
    }
  };

  const handleDelete = async () => {
    if (!memberToDelete) return;
    
    try {
      await deleteMember(memberToDelete.id, currentUser.uid, currentUser.displayName);
      toast.success("Member deleted");
      setMemberToDelete(null);
      setSelectedMember(null);
      onRefresh();
    } catch (error: any) {
      toast.error(error.message || "Failed to delete member");
    }
  };

  return (
    <>
      {showAddMemberModal && (
        <AddMemberModal 
          onClose={() => setShowAddMemberModal(false)} 
          onAdd={onRefresh} 
          currentUser={currentUser} 
        />
      )}
      {memberToDelete && (
        <DeleteMemberModal 
          member={memberToDelete} 
          onClose={() => setMemberToDelete(null)} 
          onConfirm={handleDelete} 
        />
      )}
      
      <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Members</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{membersData.length} registered members</p>
        </div>
        {isLibrarian && (
          <button
            onClick={() => setShowAddMemberModal(true)}
            className="flex items-center gap-2 px-3 py-2 rounded bg-accent text-accent-foreground text-sm hover:opacity-90 transition-opacity"
          >
            <Plus size={14} /> Add Member
          </button>
        )}
      </div>

      {/* Table View */}
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-secondary/50">
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Member</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden md:table-cell">Email</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground hidden lg:table-cell">Joined</th>
              <th className="text-center px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Loans</th>
              <th className="text-left px-4 py-3 text-xs font-mono uppercase tracking-wider text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((member) => (
              <tr
                key={member.id}
                onClick={() => setSelectedMember(member)}
                className="border-b border-border last:border-0 hover:bg-secondary/30 transition-colors cursor-pointer group"
              >
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                      member.status === "suspended" ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"
                    }`}>
                      {(member.name || '??').split(" ").map(n => n[0]).join("").slice(0, 2)}
                    </div>
                    <div>
                      <p className="font-medium text-foreground group-hover:text-primary transition-colors">{member.name || 'Unknown'}</p>
                      <p className="text-xs font-mono text-muted-foreground">{member.id}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-muted-foreground text-sm hidden md:table-cell">{member.email}</td>
                <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground hidden lg:table-cell">{member.joined.toLocaleDateString()}</td>
                <td className="px-4 py-3.5 text-center font-mono text-sm text-foreground">{member.totalLoans}</td>
                <td className="px-4 py-3.5"><StatusBadge status={member.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="px-4 py-12 text-center text-muted-foreground text-sm">No members found.</div>
        )}
      </div>

      {/* Member Profile Side Panel */}
      {selectedMember && (
        <>
          {/* Overlay */}
          <div 
            className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40"
            onClick={() => setSelectedMember(null)}
          />
          
          {/* Side Panel */}
          <div className="fixed right-0 top-0 h-full w-full max-w-md bg-card border-l border-border shadow-2xl z-50 overflow-y-auto flex flex-col [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Member Profile</p>
              <button
                onClick={() => setSelectedMember(null)}
                className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground"
              >
                <X size={16} />
              </button>
            </div>

            {/* Identity */}
            <div className="px-6 py-6 border-b border-border">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center text-lg font-semibold text-primary shrink-0">
                  {(selectedMember.name || '??').split(" ").map(n => n[0]).join("").slice(0, 2)}
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-xl font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>{selectedMember.name}</h2>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">{selectedMember.id}</p>
                  <div className="mt-2"><StatusBadge status={selectedMember.status} /></div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 mt-5">
                <div className="flex items-center gap-3 text-sm">
                  <Mail size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-foreground">{selectedMember.email}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Calendar size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-foreground">Member since <span className="font-mono">{selectedMember.joined.toLocaleDateString()}</span></span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <BookCopy size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-foreground">{selectedMember.totalLoans} total loans · {selectedMember.activeLoans} currently active</span>
                </div>
              </div>
            </div>

            {/* Loan history */}
            <div className="px-6 py-5 flex-1">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Loan History</p>
              {memberLoans.length === 0 ? (
                <p className="text-sm text-muted-foreground">No loan records found.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {memberLoans.map(loan => (
                    <div key={loan.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-secondary/50 border border-border">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{loan.bookTitle}</p>
                        <p className="text-xs font-mono text-muted-foreground mt-0.5">Due {loan.dueDate.toLocaleDateString()}</p>
                      </div>
                      <StatusBadge status={loan.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            {isLibrarian && (
              <div className="px-6 py-4 border-t border-border flex gap-3 shrink-0">
                <button
                  onClick={() => handleSuspend(selectedMember.id)}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border text-sm font-medium transition-colors ${
                    selectedMember.status === "suspended"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                  }`}
                >
                  {selectedMember.status === "suspended" ? <><ShieldCheck size={14} /> Reinstate</> : <><ShieldOff size={14} /> Suspend</>}
                </button>
                <button
                  onClick={() => setMemberToDelete(selectedMember)}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-destructive/30 bg-destructive/8 text-destructive text-sm font-medium hover:bg-destructive/15 transition-colors"
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
    </>
  );
}

function ReportsView({ loans, books }: { loans: Loan[]; books: Book[] }) {
  // Calculate loans by month from actual data
  const loansByMonth = React.useMemo(() => {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const currentYear = new Date().getFullYear();
    const monthData: { month: string; issued: number; returned: number }[] = [];
    
    for (let i = 0; i < 6; i++) {
      const month = new Date().getMonth() - (5 - i);
      const monthName = monthNames[(month + 12) % 12];
      const issued = loans.filter(l => {
        const loanMonth = new Date(l.issuedAt).getMonth();
        const loanYear = new Date(l.issuedAt).getFullYear();
        return loanMonth === (month + 12) % 12 && loanYear === currentYear;
      }).length;
      
      const returned = loans.filter(l => {
        if (l.status !== "returned" || !l.returnedAt) return false;
        const returnMonth = new Date(l.returnedAt).getMonth();
        const returnYear = new Date(l.returnedAt).getFullYear();
        return returnMonth === (month + 12) % 12 && returnYear === currentYear;
      }).length;
      
      monthData.push({ month: monthName, issued, returned });
    }
    return monthData;
  }, [loans]);

  // Calculate genre data from actual books
  const genreData = React.useMemo(() => {
    const genreCounts: { [key: string]: number } = {};
    books.forEach(book => {
      genreCounts[book.genre] = (genreCounts[book.genre] || 0) + (book.copies - book.available);
    });
    
    return Object.entries(genreCounts)
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [books]);

  const handleExportCSV = () => {
    // Create CSV content from actual loans
    const csvContent = [
      ["Loan ID", "Member", "Book", "Issued", "Due", "Status"],
      ...loans.map(l => [
        l.id,
        l.memberName,
        l.bookTitle,
        new Date(l.issuedAt).toLocaleDateString(),
        new Date(l.dueDate).toLocaleDateString(),
        l.status
      ])
    ].map(row => row.join(",")).join("\n");

    // Create blob and download
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `library-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success("Report exported successfully!");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl" style={{ fontFamily: "'Crimson Pro', serif" }}>Reports</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Last 6 months</p>
        </div>
        <button
          onClick={handleExportCSV}
          className="flex items-center gap-2 px-3 py-2 rounded border border-border bg-card text-sm hover:bg-secondary transition-colors"
        >
          <Download size={14} /> Export CSV
        </button>
      </div>

      {loans.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-12 text-center">
          <p className="text-muted-foreground">No loan data available yet. Start by adding books and issuing loans.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-5">
            <p className="text-sm font-medium mb-1">Loans by Month</p>
            <p className="text-xs text-muted-foreground mb-5">Issued vs. returned</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={loansByMonth} barGap={4}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "#FDFAF5", border: "1px solid rgba(30,20,10,0.12)", borderRadius: 6, fontFamily: "DM Mono", fontSize: 12 }}
                  cursor={{ fill: "rgba(30,64,53,0.05)" }}
                />
                <Bar dataKey="issued" fill="#1E4035" radius={[3, 3, 0, 0]} name="Issued" />
                <Bar dataKey="returned" fill="#5A8A72" radius={[3, 3, 0, 0]} name="Returned" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-card border border-border rounded-lg p-5">
            <p className="text-sm font-medium mb-1">Loans by Genre</p>
            <p className="text-xs text-muted-foreground mb-5">Books currently on loan</p>
            {genreData.length > 0 ? (
              <div className="flex flex-col gap-3">
                {genreData.map(d => {
                  const max = genreData[0].count;
                  const pct = max > 0 ? (d.count / max) * 100 : 0;
                  return (
                    <div key={d.genre} className="flex items-center gap-3">
                      <span className="text-xs font-mono text-muted-foreground w-20 shrink-0">{d.genre}</span>
                      <div className="flex-1 bg-secondary rounded-full h-2">
                        <div
                          className="h-2 rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-mono text-foreground w-8 text-right">{d.count}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">No genre data available</p>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg p-5 lg:col-span-2">
            <p className="text-sm font-medium mb-1">Loan Trend</p>
            <p className="text-xs text-muted-foreground mb-5">Issued loans per month</p>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={loansByMonth}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fontFamily: "DM Mono", fill: "#6B5F52" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "#FDFAF5", border: "1px solid rgba(30,20,10,0.12)", borderRadius: 6, fontFamily: "DM Mono", fontSize: 12 }}
                  cursor={{ stroke: "rgba(30,64,53,0.2)" }}
                />
                <Line type="monotone" dataKey="issued" stroke="#B5621E" strokeWidth={2} dot={{ fill: "#B5621E", r: 3 }} name="Issued" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App({ currentUser, onLogout }: AppProps) {
  const [view, setView] = useState<View>("catalog");
  const [search, setSearch] = useState("");
  const [booksData, setBooksData] = useState<Book[]>([]);
  const [loansData, setLoansData] = useState<Loan[]>([]);
  const [membersData, setMembersData] = useState<Member[]>([]);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [securitySummary, setSecuritySummary] = useState(getSecuritySummary());

  // ISO 27001 A.9.4.3 — Check password expiry on mount
  useEffect(() => {
    if (checkPasswordExpiry(currentUser)) {
      setShowPasswordModal(true);
    }
    // Log app access
    logAuditEvent({
      userId: currentUser.uid,
      userName: currentUser.displayName,
      action: "app_accessed",
      resourceType: "system",
      details: { role: currentUser.role },
      severity: "info",
      outcome: "success",
    });
  }, []);

  // Refresh security summary periodically
  useEffect(() => {
    const interval = setInterval(() => setSecuritySummary(getSecuritySummary()), 15000);
    return () => clearInterval(interval);
  }, []);

  // Load data from Firebase on mount
  useEffect(() => {
    loadBooks();
    loadLoans();
    loadMembers();
  }, []);

  const loadBooks = async () => {
    try {
      // ISO 27001 A.9.1 — Rate limit data reads
      if (!checkRateLimit("data_read", currentUser.uid)) {
        toast.error("Too many requests. Please slow down.");
        return;
      }
      const data = await getAllBooks();
      if (data.length > 0) {
        setBooksData(data);
      }
    } catch (error) {
      console.error("Error loading books:", error);
    }
  };

  const loadLoans = async () => {
    try {
      if (!checkRateLimit("data_read", currentUser.uid)) return;
      const data = await getAllLoans();
      if (data.length > 0) {
        setLoansData(data);
      }
    } catch (error) {
      console.error("Error loading loans:", error);
    }
  };

  const loadMembers = async () => {
    try {
      if (!checkRateLimit("data_read", currentUser.uid)) return;
      const data = await getAllMembers();
      if (data.length > 0) {
        setMembersData(data);
      }
    } catch (error) {
      console.error("Error loading members:", error);
    }
  };

  const totalBooks = booksData.reduce((a, b) => a + b.copies, 0);
  const available = booksData.reduce((a, b) => a + b.available, 0);
  const overdueCount = loansData.filter(l => l.status === "overdue").length;
  
  // Get navigation items based on user role
  const isLibrarian = currentUser.role === "librarian" || currentUser.role === "admin";
  const navItems = isLibrarian ? librarianNavItems : studentNavItems;
  
  // Filter loans based on role - students only see their own loans
  const filteredLoansData = isLibrarian 
    ? loansData 
    : loansData.filter(loan => loan.memberId === currentUser.uid);

  const handleLogout = async () => {
    try {
      // ISO 27001 A.12.4 — audit the logout
      logAuditEvent({
        userId: currentUser.uid,
        userName: currentUser.displayName,
        action: "logout",
        resourceType: "auth",
        details: { initiatedBy: "user" },
        severity: "info",
        outcome: "success",
      });
      await signOutUser();
      toast.success("Logged out successfully");
      setShowLogoutModal(false);
      onLogout?.();
    } catch (error) {
      toast.error("Failed to logout");
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <Toaster position="top-right" richColors />

      {/* ISO 27001 A.9.4.3 — Forced password change on expiry */}
      {showPasswordModal && (
        <PasswordChangeModal
          user={currentUser}
          forced={checkPasswordExpiry(currentUser) || !!currentUser.mustChangePassword}
          onClose={() => setShowPasswordModal(false)}
          onSuccess={() => {
            setShowPasswordModal(false);
            toast.success("Password changed successfully");
          }}
        />
      )}

      {showLogoutModal && (
        <LogoutModal 
          onClose={() => setShowLogoutModal(false)} 
          onConfirm={handleLogout} 
        />
      )}
      {/* Sidebar */}
      <aside className="w-60 shrink-0 flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <div className="px-6 py-6 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5 mb-0.5">
            <BookOpen size={20} className="text-sidebar-foreground/70" />
            <span className="font-semibold text-sidebar-foreground text-base">Athenaeum</span>
          </div>
          <p className="text-xs text-sidebar-foreground/40 font-mono mt-1">Library Management</p>
        </div>

        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          {navItems.map(item => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setView(item.id); setSearch(""); }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded text-sm transition-colors w-full text-left ${
                  active
                    ? "bg-sidebar-accent text-sidebar-foreground font-medium"
                    : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
                }`}
              >
                <item.icon size={16} />
                {item.label}
                {item.id === "loans" && overdueCount > 0 && (
                  <span className="ml-auto bg-destructive text-destructive-foreground text-xs rounded-full px-1.5 py-0.5 font-mono">
                    {overdueCount}
                  </span>
                )}
                {item.id === "security" && securitySummary.openIncidents > 0 && (
                  <span className="ml-auto bg-amber-500 text-white text-xs rounded-full px-1.5 py-0.5 font-mono">
                    {securitySummary.openIncidents}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 flex flex-col gap-2">
          {/* ISO 27001 A.9.4.3 — Password change shortcut */}
          <button
            onClick={() => setShowPasswordModal(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded border border-sidebar-border text-xs text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors"
          >
            <Lock size={13} />
            Change Password
          </button>
          <button
            onClick={() => setShowLogoutModal(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded border border-sidebar-border text-sm text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="flex items-center gap-4 px-6 py-4 border-b border-border bg-card/60 backdrop-blur shrink-0">
          {/* User Info - Left Side */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-xs font-semibold text-primary-foreground">
              {(currentUser.displayName || '??').split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">{currentUser.displayName}</p>
              <p className="text-xs text-muted-foreground font-mono capitalize">{currentUser.role}</p>
            </div>
          </div>

          {/* Search Bar - Right Side */}
          <div className="ml-auto flex items-center gap-2 bg-secondary rounded px-3 py-2 max-w-md w-full">
            <Search size={14} className="text-muted-foreground shrink-0" />
            <input
              type="text"
              placeholder={`Search ${view}…`}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none w-full"
            />
          </div>
        </header>

        {/* Stats row */}
        <div className="px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0 border-b border-border bg-background">
          <StatCard label="Total Volumes" value={totalBooks} sub={`${booksData.length} unique titles`} icon={BookOpen} accent />
          <StatCard label="Available Now" value={available} sub={`${totalBooks > 0 ? Math.round((available / totalBooks) * 100) : 0}% in stock`} icon={CheckCircle2} />
          <StatCard 
            label={isLibrarian ? "Active Loans" : "My Active Loans"} 
            value={filteredLoansData.filter(l => l.status === "active").length} 
            sub={isLibrarian ? "system-wide" : "currently borrowed"} 
            icon={ClipboardList} 
          />
          <StatCard 
            label={isLibrarian ? "Overdue" : "My Overdue"} 
            value={filteredLoansData.filter(l => l.status === "overdue").length} 
            sub={isLibrarian ? "items past due" : "need to return"} 
            icon={AlertCircle} 
          />
        </div>

        {/* Content */}
        <main className="flex-1 overflow-y-auto px-6 py-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {view === "catalog" && <CatalogView search={search} books={booksData} loans={loansData} currentUser={currentUser} onRefresh={loadBooks} />}
          {view === "loans" && <LoansView search={search} loans={filteredLoansData} books={booksData} members={membersData} currentUser={currentUser} onRefresh={() => { loadLoans(); loadBooks(); }} />}
          {view === "members" && isLibrarian && <MembersView search={search} members={membersData} currentUser={currentUser} onRefresh={loadMembers} />}
          {view === "reports" && isLibrarian && <ReportsView loans={loansData} books={booksData} />}
          {/* ISO 27001 — Security & Compliance Dashboard */}
          {view === "security" && isLibrarian && <SecurityDashboard currentUser={currentUser} />}
        </main>
      </div>
    </div>
  );
}
