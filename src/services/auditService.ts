// Audit logging service
import { collection, addDoc, query, where, orderBy, limit, getDocs, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase/config";
import { AuditLog } from "../types";

/**
 * Log an audit event
 */
export async function logAuditEvent(event: Omit<AuditLog, "id" | "timestamp">): Promise<void> {
  try {
    await addDoc(collection(db, "auditLogs"), {
      ...event,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.error("Failed to log audit event:", error);
    // Don't throw - audit logging should not break the application
  }
}

/**
 * Get audit logs for a user
 */
export async function getUserAuditLogs(userId: string, limitCount: number = 50): Promise<AuditLog[]> {
  try {
    const q = query(
      collection(db, "auditLogs"),
      where("userId", "==", userId),
      orderBy("timestamp", "desc"),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      timestamp: doc.data().timestamp?.toDate() || new Date(),
    })) as AuditLog[];
  } catch (error) {
    console.error("Failed to get audit logs:", error);
    return [];
  }
}

/**
 * Get audit logs for a resource
 */
export async function getResourceAuditLogs(
  resourceType: string,
  resourceId: string,
  limitCount: number = 50
): Promise<AuditLog[]> {
  try {
    const q = query(
      collection(db, "auditLogs"),
      where("resourceType", "==", resourceType),
      where("resourceId", "==", resourceId),
      orderBy("timestamp", "desc"),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      timestamp: doc.data().timestamp?.toDate() || new Date(),
    })) as AuditLog[];
  } catch (error) {
    console.error("Failed to get resource audit logs:", error);
    return [];
  }
}

/**
 * Get recent audit logs (for admin dashboard)
 */
export async function getRecentAuditLogs(limitCount: number = 100): Promise<AuditLog[]> {
  try {
    const q = query(
      collection(db, "auditLogs"),
      orderBy("timestamp", "desc"),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      timestamp: doc.data().timestamp?.toDate() || new Date(),
    })) as AuditLog[];
  } catch (error) {
    console.error("Failed to get recent audit logs:", error);
    return [];
  }
}

/**
 * Get borrowing history (who borrowed what)
 */
export async function getBorrowingHistory(limitCount: number = 100): Promise<AuditLog[]> {
  try {
    const q = query(
      collection(db, "auditLogs"),
      where("action", "in", ["loan_issued", "loan_returned"]),
      orderBy("timestamp", "desc"),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      timestamp: doc.data().timestamp?.toDate() || new Date(),
    })) as AuditLog[];
  } catch (error) {
    console.error("Failed to get borrowing history:", error);
    return [];
  }
}
