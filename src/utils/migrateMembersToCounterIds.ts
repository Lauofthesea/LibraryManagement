/**
 * Migration Script: Convert Old Member IDs to Counter-Based IDs
 * 
 * This script migrates existing members from Firebase UID document IDs to counter-based MB-###### IDs.
 * 
 * WHAT IT DOES:
 * 1. Finds all users with role="student" who have Firebase UID as document ID
 * 2. Creates new documents with MB-###### IDs
 * 3. Adds firebaseUid field pointing to their Firebase Auth UID
 * 4. Updates all related records (loans, requests, reservations, notifications)
 * 5. Deletes old user documents
 * 
 * SAFETY:
 * - Only migrates students (NOT admins/librarians)
 * - Skips users already in MB-###### format
 * - Runs in a transaction for data consistency
 * - Provides detailed logging
 * 
 * HOW TO USE:
 * 1. Import this function in your admin dashboard
 * 2. Add a "Migrate Members" button
 * 3. Click the button to run migration
 * 4. Check console logs for progress
 */

import { 
  collection, 
  getDocs, 
  doc, 
  getDoc,
  setDoc, 
  deleteDoc,
  query, 
  where,
  writeBatch,
  serverTimestamp 
} from "firebase/firestore";
import { db } from "../firebase/config";
import { getNextId } from "../services/counterService";

interface MigrationResult {
  success: boolean;
  migratedCount: number;
  skippedCount: number;
  errors: string[];
  details: {
    oldId: string;
    newId: string;
    email: string;
  }[];
}

/**
 * Check if a user ID is already in counter-based format (MB-######)
 */
function isCounterBasedId(userId: string): boolean {
  return /^MB-\d{6}$/.test(userId);
}

/**
 * Check if a user ID looks like a Firebase UID (long alphanumeric string)
 */
function isFirebaseUid(userId: string): boolean {
  return userId.length > 20 && !userId.includes('-');
}

/**
 * Migrate a single member from Firebase UID to counter-based ID
 */
async function migrateSingleMember(
  oldUserId: string, 
  userData: any
): Promise<{ success: boolean; newId?: string; error?: string }> {
  try {
    console.log(`🔄 Migrating member: ${userData.email} (${oldUserId})`);

    // Generate new counter-based ID
    const newMemberId = await getNextId("members");
    console.log(`  ✅ Generated new ID: ${newMemberId}`);

    // Create batch for atomic operations
    const batch = writeBatch(db);

    // 1. Create new user document with counter-based ID
    const newUserRef = doc(db, "users", newMemberId);
    batch.set(newUserRef, {
      ...userData,
      firebaseUid: oldUserId, // Store Firebase UID for auth lookup
      migratedAt: serverTimestamp(),
      migratedFrom: oldUserId,
    });

    // 2. Update all loans where memberId = oldUserId
    const loansQuery = query(collection(db, "loans"), where("memberId", "==", oldUserId));
    const loansSnapshot = await getDocs(loansQuery);
    loansSnapshot.forEach((loanDoc) => {
      batch.update(doc(db, "loans", loanDoc.id), {
        memberId: newMemberId,
        migratedAt: serverTimestamp(),
      });
    });
    console.log(`  📚 Updated ${loansSnapshot.size} loans`);

    // 3. Update all borrow requests where memberId = oldUserId
    const requestsQuery = query(collection(db, "borrowRequests"), where("memberId", "==", oldUserId));
    const requestsSnapshot = await getDocs(requestsQuery);
    requestsSnapshot.forEach((requestDoc) => {
      batch.update(doc(db, "borrowRequests", requestDoc.id), {
        memberId: newMemberId,
        migratedAt: serverTimestamp(),
      });
    });
    console.log(`  📝 Updated ${requestsSnapshot.size} borrow requests`);

    // 4. Update all reservations where memberId = oldUserId
    const reservationsQuery = query(collection(db, "reservations"), where("memberId", "==", oldUserId));
    const reservationsSnapshot = await getDocs(reservationsQuery);
    reservationsSnapshot.forEach((reservationDoc) => {
      batch.update(doc(db, "reservations", reservationDoc.id), {
        memberId: newMemberId,
        migratedAt: serverTimestamp(),
      });
    });
    console.log(`  🎫 Updated ${reservationsSnapshot.size} reservations`);

    // 5. Update all notifications where to = oldUserId
    const notificationsQuery = query(collection(db, "notifications"), where("to", "==", oldUserId));
    const notificationsSnapshot = await getDocs(notificationsQuery);
    notificationsSnapshot.forEach((notificationDoc) => {
      batch.update(doc(db, "notifications", notificationDoc.id), {
        to: newMemberId,
        migratedAt: serverTimestamp(),
      });
    });
    console.log(`  🔔 Updated ${notificationsSnapshot.size} notifications`);

    // 6. Update audit logs where userId = oldUserId
    const auditLogsQuery = query(collection(db, "auditLogs"), where("userId", "==", oldUserId));
    const auditLogsSnapshot = await getDocs(auditLogsQuery);
    auditLogsSnapshot.forEach((auditDoc) => {
      batch.update(doc(db, "auditLogs", auditDoc.id), {
        userId: newMemberId,
        migratedAt: serverTimestamp(),
      });
    });
    console.log(`  📋 Updated ${auditLogsSnapshot.size} audit logs`);

    // 7. Delete old user document
    const oldUserRef = doc(db, "users", oldUserId);
    batch.delete(oldUserRef);

    // Commit all changes atomically
    await batch.commit();

    console.log(`  ✅ Migration complete: ${oldUserId} → ${newMemberId}`);

    return {
      success: true,
      newId: newMemberId,
    };
  } catch (error: any) {
    console.error(`  ❌ Migration failed for ${oldUserId}:`, error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Main migration function - migrates all old members to counter-based IDs
 */
export async function migrateMembersToCounterIds(): Promise<MigrationResult> {
  const result: MigrationResult = {
    success: true,
    migratedCount: 0,
    skippedCount: 0,
    errors: [],
    details: [],
  };

  try {
    console.log("🚀 Starting member migration to counter-based IDs...");

    // Get all users
    const usersSnapshot = await getDocs(collection(db, "users"));
    console.log(`📊 Total users found: ${usersSnapshot.size}`);

    const usersToMigrate: { id: string; data: any }[] = [];

    // Filter users that need migration
    usersSnapshot.forEach((userDoc) => {
      const userId = userDoc.id;
      const userData = userDoc.data();

      // Skip if already in counter-based format
      if (isCounterBasedId(userId)) {
        console.log(`⏭️  Skipping ${userData.email} - already in MB-###### format`);
        result.skippedCount++;
        return;
      }

      // Skip if not a student (admins/librarians keep Firebase UID)
      if (userData.role !== "student") {
        console.log(`⏭️  Skipping ${userData.email} - role is ${userData.role} (not student)`);
        result.skippedCount++;
        return;
      }

      // Skip if not a Firebase UID format
      if (!isFirebaseUid(userId)) {
        console.log(`⏭️  Skipping ${userData.email} - ID format unrecognized: ${userId}`);
        result.skippedCount++;
        return;
      }

      // This user needs migration
      usersToMigrate.push({ id: userId, data: userData });
    });

    console.log(`📋 Users to migrate: ${usersToMigrate.length}`);
    console.log(`⏭️  Users skipped: ${result.skippedCount}`);

    // Migrate each user
    for (const user of usersToMigrate) {
      const migrationResult = await migrateSingleMember(user.id, user.data);

      if (migrationResult.success) {
        result.migratedCount++;
        result.details.push({
          oldId: user.id,
          newId: migrationResult.newId!,
          email: user.data.email,
        });
      } else {
        result.errors.push(`${user.data.email}: ${migrationResult.error}`);
      }

      // Add delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.log("✅ Migration complete!");
    console.log(`   Migrated: ${result.migratedCount}`);
    console.log(`   Skipped: ${result.skippedCount}`);
    console.log(`   Errors: ${result.errors.length}`);

    if (result.errors.length > 0) {
      result.success = false;
      console.error("❌ Some migrations failed:", result.errors);
    }

    return result;
  } catch (error: any) {
    console.error("❌ Migration failed:", error);
    result.success = false;
    result.errors.push(`Fatal error: ${error.message}`);
    return result;
  }
}

/**
 * Preview what would be migrated without actually migrating
 */
export async function previewMigration(): Promise<{
  toMigrate: { id: string; email: string; displayName: string }[];
  toSkip: { id: string; email: string; reason: string }[];
}> {
  const toMigrate: { id: string; email: string; displayName: string }[] = [];
  const toSkip: { id: string; email: string; reason: string }[] = [];

  const usersSnapshot = await getDocs(collection(db, "users"));

  usersSnapshot.forEach((userDoc) => {
    const userId = userDoc.id;
    const userData = userDoc.data();

    if (isCounterBasedId(userId)) {
      toSkip.push({
        id: userId,
        email: userData.email,
        reason: "Already in MB-###### format",
      });
    } else if (userData.role !== "student") {
      toSkip.push({
        id: userId,
        email: userData.email,
        reason: `Role is ${userData.role} (not student)`,
      });
    } else if (!isFirebaseUid(userId)) {
      toSkip.push({
        id: userId,
        email: userData.email,
        reason: "ID format unrecognized",
      });
    } else {
      toMigrate.push({
        id: userId,
        email: userData.email,
        displayName: userData.displayName,
      });
    }
  });

  return { toMigrate, toSkip };
}
