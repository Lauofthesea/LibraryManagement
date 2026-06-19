// Debug utilities for troubleshooting Firebase issues
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db, auth } from "../firebase/config";

/**
 * Check current user's role in Firestore
 */
export async function checkCurrentUserRole() {
  const user = auth.currentUser;
  if (!user) {
    console.log("❌ No user logged in");
    return;
  }

  console.log("🔍 Checking user role...");
  console.log("Auth UID:", user.uid);
  console.log("Auth Email:", user.email);

  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists()) {
      const userData = userDoc.data();
      console.log("✅ User document found in Firestore:");
      console.log("  - Email:", userData.email);
      console.log("  - Display Name:", userData.displayName);
      console.log("  - Role:", userData.role);
      console.log("  - MFA Enabled:", userData.mfaEnabled);
      
      if (userData.role === "admin" || userData.role === "librarian") {
        console.log("✅ User has admin/librarian privileges");
      } else {
        console.log("⚠️  User does NOT have admin/librarian role");
        console.log("   Current role:", userData.role);
      }
    } else {
      console.log("❌ User document NOT found in Firestore");
      console.log("   UID:", user.uid);
    }
  } catch (error) {
    console.error("❌ Error checking user role:", error);
  }
}

/**
 * Fix a book's available count (set it equal to copies)
 */
export async function fixBookAvailableCount(bookId: string) {
  try {
    const bookRef = doc(db, "books", bookId);
    const bookSnap = await getDoc(bookRef);
    
    if (!bookSnap.exists()) {
      console.error("❌ Book not found:", bookId);
      return;
    }
    
    const bookData = bookSnap.data();
    console.log("📚 Current book data:");
    console.log("  - Title:", bookData.title);
    console.log("  - Copies:", bookData.copies);
    console.log("  - Available:", bookData.available);
    
    // Count active loans for this book
    const { collection: firestoreCollection, getDocs, query, where } = await import("firebase/firestore");
    const loansQuery = query(
      firestoreCollection(db, "loans"),
      where("bookId", "==", bookId),
      where("status", "in", ["active", "overdue"])
    );
    const loansSnap = await getDocs(loansQuery);
    const activeLoans = loansSnap.size;
    
    console.log("  - Active loans:", activeLoans);
    
    const correctAvailable = bookData.copies - activeLoans;
    console.log("  - Correct available should be:", correctAvailable);
    
    if (bookData.available !== correctAvailable) {
      console.log("⚠️  Mismatch detected! Fixing...");
      await updateDoc(bookRef, {
        available: correctAvailable,
      });
      console.log("✅ Fixed! Available count updated to:", correctAvailable);
    } else {
      console.log("✅ Available count is correct!");
    }
  } catch (error) {
    console.error("❌ Error fixing book available count:", error);
  }
}

/**
 * List all books with their available counts
 */
export async function listAllBooksAvailability() {
  try {
    const { collection: firestoreCollection, getDocs } = await import("firebase/firestore");
    const snapshot = await getDocs(firestoreCollection(db, "books"));
    
    console.log("📚 All books:");
    snapshot.docs.forEach(doc => {
      const data = doc.data();
      console.log(`  - ${data.title}: ${data.available}/${data.copies} available (ID: ${doc.id})`);
    });
  } catch (error) {
    console.error("❌ Error listing books:", error);
  }
}

// Make functions available in browser console
if (typeof window !== 'undefined') {
  (window as any).debugFirebase = {
    checkCurrentUserRole,
    fixBookAvailableCount,
    listAllBooksAvailability,
  };
  console.log("🔧 Debug utilities loaded! Use in console:");
  console.log("  - debugFirebase.checkCurrentUserRole()");
  console.log("  - debugFirebase.listAllBooksAvailability()");
  console.log("  - debugFirebase.fixBookAvailableCount('BOOK_ID')");
}
