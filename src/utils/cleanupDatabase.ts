// Database Cleanup Script
// Run this in browser console to delete OTP codes and borrow requests

import { collection, getDocs, deleteDoc, doc } from "firebase/firestore";
import { db } from "../firebase/config";

/**
 * Delete all documents in a collection
 */
async function deleteCollection(collectionName: string): Promise<number> {
  try {
    console.log(`🗑️ Deleting all documents from ${collectionName}...`);
    const querySnapshot = await getDocs(collection(db, collectionName));
    
    if (querySnapshot.empty) {
      console.log(`✅ ${collectionName} is already empty`);
      return 0;
    }

    let deletedCount = 0;
    for (const document of querySnapshot.docs) {
      await deleteDoc(doc(db, collectionName, document.id));
      deletedCount++;
      console.log(`  Deleted ${collectionName}/${document.id}`);
    }

    console.log(`✅ Deleted ${deletedCount} documents from ${collectionName}`);
    return deletedCount;
  } catch (error) {
    console.error(`❌ Error deleting ${collectionName}:`, error);
    throw error;
  }
}

/**
 * Main cleanup function
 */
export async function cleanupDatabase() {
  console.log("🧹 Starting database cleanup...");
  console.log("⚠️ This will delete:");
  console.log("  - All OTP codes (otpCodes collection)");
  console.log("  - All borrow requests (borrowRequests collection)");
  console.log("");

  try {
    // Delete OTP codes
    const otpCount = await deleteCollection("otpCodes");
    
    // Delete borrow requests
    const requestsCount = await deleteCollection("borrowRequests");
    
    console.log("");
    console.log("✅ Cleanup complete!");
    console.log(`  - Deleted ${otpCount} OTP codes`);
    console.log(`  - Deleted ${requestsCount} borrow requests`);
    
    return {
      success: true,
      otpCodesDeleted: otpCount,
      borrowRequestsDeleted: requestsCount,
    };
  } catch (error) {
    console.error("❌ Cleanup failed:", error);
    return {
      success: false,
      error,
    };
  }
}

// Export for use in console
(window as any).cleanupDatabase = cleanupDatabase;

console.log("📝 Cleanup script loaded!");
console.log("To run cleanup, type: cleanupDatabase()");
