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
} from "firebase/firestore";
import { db } from "../firebase/config";
import { BorrowRequest, Reservation } from "../types";
import { logAuditEvent } from "./auditService";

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
    const requestData = {
      memberId,
      memberName,
      bookId,
      bookTitle,
      requestedAt: serverTimestamp(),
      status: "pending",
    };

    const docRef = await addDoc(collection(db, "borrowRequests"), requestData);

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
      id: docRef.id,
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
  userId: string,
  userName: string,
  pickupBy?: string
): Promise<void> {
  try {
    const updateData: any = {
      status,
      updatedAt: serverTimestamp(),
    };
    
    // Include pickupBy if provided (when accepting a request)
    if (pickupBy) {
      updateData.pickupBy = pickupBy;
    }
    
    await updateDoc(doc(db, "borrowRequests", requestId), updateData);

    await logAuditEvent({
      userId,
      userName,
      action: "update_borrow_request",
      resourceType: "book",
      resourceId: requestId,
      details: { status, pickupBy },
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
    // Get current queue position for this book
    const q = query(
      collection(db, "reservations"),
      where("bookId", "==", bookId),
      where("status", "in", ["waiting", "ready"])
    );
    const querySnapshot = await getDocs(q);
    const queuePosition = querySnapshot.size + 1;

    const reservationData = {
      memberId,
      memberName,
      bookId,
      bookTitle,
      reservedAt: serverTimestamp(),
      status: "waiting",
      queuePosition,
    };

    const docRef = await addDoc(collection(db, "reservations"), reservationData);

    await logAuditEvent({
      userId: memberId,
      userName: memberName,
      action: "create_reservation",
      resourceType: "book",
      resourceId: bookId,
      details: { bookTitle, queuePosition },
    });

    return {
      id: docRef.id,
      ...reservationData,
      reservedAt: new Date(),
      status: "waiting" as const,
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
  userId: string,
  userName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, "reservations", reservationId), {
      status,
      updatedAt: serverTimestamp(),
    });

    await logAuditEvent({
      userId,
      userName,
      action: "update_reservation",
      resourceType: "book",
      resourceId: reservationId,
      details: { status },
    });
  } catch (error) {
    console.error("Failed to update reservation:", error);
    throw new Error("Failed to update reservation");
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
