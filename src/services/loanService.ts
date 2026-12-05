// Loan management service
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  increment,
  setDoc,
  deleteField,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { Loan } from "../types";
import { logAuditEvent } from "./auditService";
import { getNextId } from "./counterService";

const LOAN_DURATION_DAYS = 14; // 2 weeks

/**
 * Issue a new loan
 */
export async function issueLoan(
  memberId: string,
  memberName: string,
  bookId: string,
  bookTitle: string,
  issuedBy: string,
  issuedByName: string
): Promise<string> {
  try {
    // Check if book is available
    const bookRef = doc(db, "books", bookId);
    const bookSnap = await getDoc(bookRef);

    if (!bookSnap.exists()) {
      throw new Error("Book not found");
    }

    const bookData = bookSnap.data();

    if (bookData.available <= 0) {
      throw new Error("Book is not available for loan");
    }

    // Check if member has too many active loans (max 5)
    const activeLoanQuery = query(
      collection(db, "loans"),
      where("memberId", "==", memberId),
      where("status", "in", ["active", "overdue"])
    );
    const activeLoansSnap = await getDocs(activeLoanQuery);

    if (activeLoansSnap.size >= 5) {
      throw new Error("Member has reached maximum active loans (5)");
    }

    // Check if member has overdue loans
    const overdueLoans = activeLoansSnap.docs.filter(doc => {
      const loan = doc.data();
      return loan.dueDate.toDate() < new Date();
    });

    if (overdueLoans.length > 0) {
      throw new Error("Member has overdue loans. Cannot issue new loan.");
    }

    // Generate new loan ID
    const loanId = await getNextId("loans");
    
    // Create loan
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + LOAN_DURATION_DAYS);

    const loanData = {
      memberId,
      memberName,
      bookId,
      bookTitle,
      issuedAt: serverTimestamp(),
      dueDate: dueDate,
      status: "active",
      issuedBy,
    };

    // Use setDoc with generated ID
    const loanRef = doc(db, "loans", loanId);
    await setDoc(loanRef, loanData);

    // Update book availability
    await updateDoc(bookRef, {
      available: increment(-1),
    });

    // Update member stats
    const memberRef = doc(db, "users", memberId);
    await updateDoc(memberRef, {
      activeLoans: increment(1),
      totalLoans: increment(1),
    });

    // Log audit event
    await logAuditEvent({
      userId: issuedBy,
      userName: issuedByName,
      action: "loan_issued",
      resourceType: "loan",
      resourceId: loanId,
      details: {
        memberId,
        memberName,
        bookId,
        bookTitle,
        dueDate: dueDate.toISOString(),
      },
    });

    return loanRef.id;
  } catch (error: any) {
    throw new Error(error.message || "Failed to issue loan");
  }
}

/**
 * Request a loan return from a member
 */
export async function requestLoanReturn(
  loanId: string,
  requestedBy: string,
  requestedByName: string
): Promise<void> {
  try {
    const loanRef = doc(db, "loans", loanId);
    const loanSnap = await getDoc(loanRef);

    if (!loanSnap.exists()) {
      throw new Error("Loan not found");
    }

    const loanData = loanSnap.data();

    if (loanData.status === "returned") {
      throw new Error("Loan already returned");
    }

    if (loanData.returnRequested) {
      return;
    }

    await updateDoc(loanRef, {
      returnRequested: true,
      returnRequestedAt: serverTimestamp(),
    });

    await logAuditEvent({
      userId: requestedBy,
      userName: requestedByName,
      action: "return_requested",
      resourceType: "loan",
      resourceId: loanId,
      details: {
        memberId: loanData.memberId,
        memberName: loanData.memberName,
        bookId: loanData.bookId,
        bookTitle: loanData.bookTitle,
      },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to request loan return");
  }
}

/**
 * Update loan status
 */
export async function updateLoanStatus(
  loanId: string,
  status: Loan["status"]
): Promise<void> {
  try {
    const loanRef = doc(db, "loans", loanId);
    const loanSnap = await getDoc(loanRef);

    if (!loanSnap.exists()) {
      throw new Error("Loan not found");
    }

    await updateDoc(loanRef, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to update loan status");
  }
}

/**
 * Return a loan
 */
export async function returnLoan(
  loanId: string,
  returnedBy: string,
  returnedByName: string
): Promise<void> {
  try {
    const loanRef = doc(db, "loans", loanId);
    const loanSnap = await getDoc(loanRef);

    if (!loanSnap.exists()) {
      throw new Error("Loan not found");
    }

    const loanData = loanSnap.data();

    if (loanData.status === "returned") {
      throw new Error("Loan already returned");
    }

    // Update loan status
    await updateDoc(loanRef, {
      status: "returned",
      returnedAt: serverTimestamp(),
      returnedBy,
      returnRequested: false,
      returnRequestedAt: deleteField(),
    });

    // Update book availability
    const bookRef = doc(db, "books", loanData.bookId);
    await updateDoc(bookRef, {
      available: increment(1),
    });

    // Update member stats
    const memberRef = doc(db, "users", loanData.memberId);
    await updateDoc(memberRef, {
      activeLoans: increment(-1),
    });

    // Log audit event
    await logAuditEvent({
      userId: returnedBy,
      userName: returnedByName,
      action: "loan_returned",
      resourceType: "loan",
      resourceId: loanId,
      details: {
        memberId: loanData.memberId,
        memberName: loanData.memberName,
        bookId: loanData.bookId,
        bookTitle: loanData.bookTitle,
        wasOverdue: loanData.dueDate.toDate() < new Date(),
      },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to return loan");
  }
}

/**
 * Get all loans
 */
export async function getAllLoans(): Promise<Loan[]> {
  try {
    const snapshot = await getDocs(collection(db, "loans"));
    
    return snapshot.docs.map(doc => {
      const data = doc.data();
      
      // Check if loan is overdue
      const dueDate = data.dueDate.toDate();
      const isOverdue = dueDate < new Date() && data.status === "active";
      
      return {
        id: doc.id,
        ...data,
        issuedAt: data.issuedAt?.toDate() || new Date(),
        dueDate: dueDate,
        returnedAt: data.returnedAt?.toDate(),
        returnRequested: data.returnRequested || false,
        returnRequestedAt: data.returnRequestedAt?.toDate(),
        status: isOverdue ? "overdue" : data.status,
      } as Loan;
    });
  } catch (error) {
    console.error("Failed to get loans:", error);
    return [];
  }
}

/**
 * Get loans for a specific member
 */
export async function getMemberLoans(memberId: string): Promise<Loan[]> {
  try {
    const q = query(collection(db, "loans"), where("memberId", "==", memberId));
    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => {
      const data = doc.data();
      
      // Check if loan is overdue
      const dueDate = data.dueDate.toDate();
      const isOverdue = dueDate < new Date() && data.status === "active";
      
      return {
        id: doc.id,
        ...data,
        issuedAt: data.issuedAt?.toDate() || new Date(),
        dueDate: dueDate,
        returnedAt: data.returnedAt?.toDate(),
        status: isOverdue ? "overdue" : data.status,
      } as Loan;
    });
  } catch (error) {
    console.error("Failed to get member loans:", error);
    return [];
  }
}

/**
 * Get active loans for a book
 */
export async function getBookLoans(bookId: string): Promise<Loan[]> {
  try {
    const q = query(
      collection(db, "loans"),
      where("bookId", "==", bookId),
      where("status", "in", ["active", "overdue"])
    );
    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => {
      const data = doc.data();
      
      // Check if loan is overdue
      const dueDate = data.dueDate.toDate();
      const isOverdue = dueDate < new Date() && data.status === "active";
      
      return {
        id: doc.id,
        ...data,
        issuedAt: data.issuedAt?.toDate() || new Date(),
        dueDate: dueDate,
        returnedAt: data.returnedAt?.toDate(),
        status: isOverdue ? "overdue" : data.status,
      } as Loan;
    });
  } catch (error) {
    console.error("Failed to get book loans:", error);
    return [];
  }
}

/**
 * Check and update overdue loans
 */
export async function updateOverdueLoans(): Promise<void> {
  try {
    const activeQuery = query(collection(db, "loans"), where("status", "==", "active"));
    const snapshot = await getDocs(activeQuery);
    const now = new Date();

    const updates = snapshot.docs
      .filter(doc => doc.data().dueDate.toDate() < now)
      .map(doc =>
        updateDoc(doc.ref, {
          status: "overdue",
        })
      );

    await Promise.all(updates);
  } catch (error) {
    console.error("Failed to update overdue loans:", error);
  }
}
