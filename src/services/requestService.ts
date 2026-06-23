// Service for managing borrow requests and reservations
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
  setDoc,
} from "firebase/firestore";
import { db, auth } from "../firebase/config";
import { BorrowRequest, Reservation } from "../types";
import { logAuditEvent } from "./auditService";
import { getNextId } from "./counterService";

/**
 * Get all borrow requests
 */
export async function getAllBorrowRequests(): Promise<BorrowRequest[]> {
  try {
    const querySnapshot = await getDocs(collection(db, "borrowRequests"));
    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        memberId: data.memberId,
        memberName: data.memberName,
        bookId: data.bookId,
        bookTitle: data.bookTitle,
        requestedAt: (data.requestedAt as Timestamp).toDate(),
        status: data.status,
        pickupBy: data.pickupBy,
        rejectionReason: data.rejectionReason,
      };
    });
  } catch (error) {
    console.error("Failed to get borrow requests:", error);
    return [];
  }
}

/**
 * Get borrow requests for a specific member
 */
export async function getMemberBorrowRequests(memberId: string): Promise<BorrowRequest[]> {
  try {
    const q = query(
      collection(db, "borrowRequests"),
      where("memberId", "==", memberId),
      orderBy("requestedAt", "desc")
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        memberId: data.memberId,
        memberName: data.memberName,
        bookId: data.bookId,
        bookTitle: data.bookTitle,
        requestedAt: (data.requestedAt as Timestamp).toDate(),
        status: data.status,
        pickupBy: data.pickupBy,
        rejectionReason: data.rejectionReason,
      };
    });
  } catch (error) {
    console.error("Failed to get member borrow requests:", error);
    return [];
  }
}

/**
 * Create a new borrow request
 */
export async function createBorrowRequest(
  memberId: string,
  memberName: string,
  bookId: string,
  bookTitle: string
): Promise<BorrowRequest> {
  try {
    // Generate new request ID
    const requestId = await getNextId("requests");
    
    const requestData = {
      memberId,
      memberName,
      bookId,
      bookTitle,
      requestedAt: serverTimestamp(),
      status: "pending",
    };

    // Use setDoc with generated ID
    await setDoc(doc(db, "borrowRequests", requestId), requestData);

    // Log audit event
    await logAuditEvent({
      userId: memberId,
      userName: memberName,
      action: "create_borrow_request",
      resourceType: "book",
      resourceId: bookId,
      details: { bookTitle },
    });

    return {
      id: requestId,
      ...requestData,
      requestedAt: new Date(),
    };
  } catch (error) {
    console.error("Failed to create borrow request:", error);
    throw new Error("Failed to create borrow request");
  }
}

/**
 * Update borrow request status
 */
export async function updateBorrowRequestStatus(
  requestId: string,
  status: BorrowRequest["status"],
  pickupBy?: string,
  rejectionReason?: string
): Promise<void> {
  try {
    const updateData: any = {
      status,
      updatedAt: serverTimestamp(),
    };

    if (pickupBy) {
      updateData.pickupBy = pickupBy;
    }

    if (rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    await updateDoc(doc(db, "borrowRequests", requestId), updateData);

    // Prepare audit details without undefined values
    const auditDetails: Record<string, any> = { status };
    if (rejectionReason) {
      auditDetails.rejectionReason = rejectionReason;
    }

    await logAuditEvent({
      userId: auth.currentUser?.uid || "system",
      userName: auth.currentUser?.displayName || "System",
      action: "update_borrow_request",
      resourceType: "book",
      resourceId: requestId,
      details: auditDetails,
    });
  } catch (error) {
    console.error("Failed to update borrow request:", error);
    throw new Error("Failed to update borrow request");
  }
}

/**
 * Delete borrow request
 */
export async function deleteBorrowRequest(requestId: string, userId: string, userName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "borrowRequests", requestId));

    await logAuditEvent({
      userId,
      userName,
      action: "delete_borrow_request",
      resourceType: "book",
      resourceId: requestId,
      details: {},
    });
  } catch (error) {
    console.error("Failed to delete borrow request:", error);
    throw new Error("Failed to delete borrow request");
  }
}

/**
 * Get all reservations
 */
export async function getAllReservations(): Promise<Reservation[]> {
  try {
    const querySnapshot = await getDocs(collection(db, "reservations"));
    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        memberId: data.memberId,
        memberName: data.memberName,
        bookId: data.bookId,
        bookTitle: data.bookTitle,
        reservedAt: (data.reservedAt as Timestamp).toDate(),
        status: data.status,
        queuePosition: data.queuePosition,
        claimBy: data.claimBy ? (data.claimBy as Timestamp).toDate() : undefined,
        notifiedAt: data.notifiedAt ? (data.notifiedAt as Timestamp).toDate() : undefined,
        rejectionReason: data.rejectionReason,
      };
    });
  } catch (error) {
    console.error("Failed to get reservations:", error);
    return [];
  }
}

/**
 * Get reservations for a specific member
 */
export async function getMemberReservations(memberId: string): Promise<Reservation[]> {
  try {
    const q = query(
      collection(db, "reservations"),
      where("memberId", "==", memberId),
      orderBy("reservedAt", "desc")
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        memberId: data.memberId,
        memberName: data.memberName,
        bookId: data.bookId,
        bookTitle: data.bookTitle,
        reservedAt: (data.reservedAt as Timestamp).toDate(),
        status: data.status,
        queuePosition: data.queuePosition,
        claimBy: data.claimBy ? (data.claimBy as Timestamp).toDate() : undefined,
        notifiedAt: data.notifiedAt ? (data.notifiedAt as Timestamp).toDate() : undefined,
        rejectionReason: data.rejectionReason,
      };
    });
  } catch (error) {
    console.error("Failed to get member reservations:", error);
    return [];
  }
}

/**
 * Create a new reservation
 */
export async function createReservation(
  memberId: string,
  memberName: string,
  bookId: string,
  bookTitle: string
): Promise<Reservation> {
  try {
    // Generate new reservation ID
    const reservationId = await getNextId("reservations");
    
    const reservationData = {
      memberId,
      memberName,
      bookId,
      bookTitle,
      reservedAt: serverTimestamp(),
      status: "pending",  // Changed from "waiting" - needs admin approval
      queuePosition: 0,   // Will be set when approved
    };

    // Use setDoc with generated ID
    await setDoc(doc(db, "reservations", reservationId), reservationData);

    await logAuditEvent({
      userId: memberId,
      userName: memberName,
      action: "create_reservation",
      resourceType: "book",
      resourceId: bookId,
      details: { bookTitle },
    });

    return {
      id: reservationId,
      ...reservationData,
      reservedAt: new Date(),
      status: "pending" as const,
    };
  } catch (error) {
    console.error("Failed to create reservation:", error);
    throw new Error("Failed to create reservation");
  }
}

/**
 * Update reservation status
 */
export async function updateReservationStatus(
  reservationId: string,
  status: Reservation["status"],
  rejectionReason?: string
): Promise<void> {
  try {
    const updateData: any = {
      status,
      updatedAt: serverTimestamp(),
    };

    if (rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    await updateDoc(doc(db, "reservations", reservationId), updateData);

    // Prepare audit details without undefined values
    const auditDetails: Record<string, any> = { status };
    if (rejectionReason) {
      auditDetails.rejectionReason = rejectionReason;
    }

    await logAuditEvent({
      userId: auth.currentUser?.uid || "system",
      userName: auth.currentUser?.displayName || "System",
      action: "update_reservation",
      resourceType: "book",
      resourceId: reservationId,
      details: auditDetails,
    });
  } catch (error) {
    console.error("Failed to update reservation:", error);
    throw new Error("Failed to update reservation");
  }
}

/**
 * Approve a reservation (admin function)
 */
export async function approveReservation(
  reservationId: string,
  bookId: string
): Promise<void> {
  try {
    // Get current queue position for this book
    const q = query(
      collection(db, "reservations"),
      where("bookId", "==", bookId),
      where("status", "in", ["waiting", "ready"])
    );
    const querySnapshot = await getDocs(q);
    const queuePosition = querySnapshot.size + 1;

    await updateDoc(doc(db, "reservations", reservationId), {
      status: "waiting",
      queuePosition,
      updatedAt: serverTimestamp(),
    });

    await logAuditEvent({
      userId: auth.currentUser?.uid || "system",
      userName: auth.currentUser?.displayName || "System",
      action: "approve_reservation",
      resourceType: "book",
      resourceId: reservationId,
      details: { queuePosition },
    });
  } catch (error) {
    console.error("Failed to approve reservation:", error);
    throw new Error("Failed to approve reservation");
  }
}

/**
 * Delete reservation
 */
export async function deleteReservation(reservationId: string, userId: string, userName: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "reservations", reservationId));

    await logAuditEvent({
      userId,
      userName,
      action: "delete_reservation",
      resourceType: "book",
      resourceId: reservationId,
      details: {},
    });
  } catch (error) {
    console.error("Failed to delete reservation:", error);
    throw new Error("Failed to delete reservation");
  }
}
