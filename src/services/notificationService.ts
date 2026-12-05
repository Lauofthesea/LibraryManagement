// Service for managing notifications
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase/config";

export interface AppNotification {
  id: string;
  to: string; // memberId or "librarian"
  type: "request_accepted" | "request_rejected" | "reservation_ready" | "reservation_approved" | "queue_update" | "loan_overdue" | "reservation_expired" | "new_request" | "return_requested";
  message: string;
  createdAt: Date;
  read: boolean;
  relatedBookId?: string;
  relatedRequestId?: string;
  relatedReservationId?: string;
  relatedLoanId?: string;
}

/**
 * Get all notifications for a specific user
 */
export async function getUserNotifications(userId: string): Promise<AppNotification[]> {
  try {
    const q = query(
      collection(db, "notifications"),
      where("to", "==", userId),
      orderBy("createdAt", "desc")
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        to: data.to,
        type: data.type,
        message: data.message,
        createdAt: (data.createdAt as Timestamp).toDate(),
        read: data.read,
        relatedBookId: data.relatedBookId,
        relatedRequestId: data.relatedRequestId,
        relatedReservationId: data.relatedReservationId,
        relatedLoanId: data.relatedLoanId,
      };
    });
  } catch (error) {
    console.error("Failed to get user notifications:", error);
    return [];
  }
}

/**
 * Get all notifications for librarians/admins
 */
export async function getLibrarianNotifications(): Promise<AppNotification[]> {
  try {
    const q = query(
      collection(db, "notifications"),
      where("to", "==", "librarian"),
      orderBy("createdAt", "desc")
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        to: data.to,
        type: data.type,
        message: data.message,
        createdAt: (data.createdAt as Timestamp).toDate(),
        read: data.read,
        relatedBookId: data.relatedBookId,
        relatedRequestId: data.relatedRequestId,
        relatedReservationId: data.relatedReservationId,
        relatedLoanId: data.relatedLoanId,
      };
    });
  } catch (error) {
    console.error("Failed to get librarian notifications:", error);
    return [];
  }
}

/**
 * Create a new notification
 */
export async function createNotification(
  to: string,
  type: AppNotification["type"],
  message: string,
  relatedData?: {
    bookId?: string;
    requestId?: string;
    reservationId?: string;
    loanId?: string;
  }
): Promise<AppNotification> {
  try {
    const notificationData: any = {
      to,
      type,
      message,
      createdAt: serverTimestamp(),
      read: false,
    };

    // Only add optional fields if they have values (Firebase doesn't accept undefined)
    if (relatedData?.bookId) {
      notificationData.relatedBookId = relatedData.bookId;
    }
    if (relatedData?.requestId) {
      notificationData.relatedRequestId = relatedData.requestId;
    }
    if (relatedData?.reservationId) {
      notificationData.relatedReservationId = relatedData.reservationId;
    }
    if (relatedData?.loanId) {
      notificationData.relatedLoanId = relatedData.loanId;
    }

    const docRef = await addDoc(collection(db, "notifications"), notificationData);

    return {
      id: docRef.id,
      to,
      type,
      message,
      createdAt: new Date(),
      read: false,
      relatedBookId: relatedData?.bookId,
      relatedRequestId: relatedData?.requestId,
      relatedReservationId: relatedData?.reservationId,
      relatedLoanId: relatedData?.loanId,
    };
  } catch (error) {
    console.error("Failed to create notification:", error);
    throw new Error("Failed to create notification");
  }
}

/**
 * Mark a notification as read
 */
export async function markNotificationAsRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, "notifications", notificationId), {
      read: true,
    });
  } catch (error) {
    console.error("Failed to mark notification as read:", error);
    throw new Error("Failed to mark notification as read");
  }
}

/**
 * Mark all notifications for a user as read
 */
export async function markAllNotificationsAsRead(userId: string): Promise<void> {
  try {
    const q = query(
      collection(db, "notifications"),
      where("to", "==", userId),
      where("read", "==", false)
    );
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) return;

    const batch = writeBatch(db);
    querySnapshot.docs.forEach((doc) => {
      batch.update(doc.ref, { read: true });
    });
    await batch.commit();
  } catch (error) {
    console.error("Failed to mark all notifications as read:", error);
    throw new Error("Failed to mark all notifications as read");
  }
}
