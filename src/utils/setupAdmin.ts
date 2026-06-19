// Temporary script to setup admin user
// Run this once to create/update your admin user document
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase/config";

export async function setupAdminUser() {
  const user = auth.currentUser;
  
  if (!user) {
    console.error("No user logged in");
    return;
  }

  try {
    await setDoc(doc(db, "users", user.uid), {
      email: user.email,
      displayName: user.displayName || "Admin User",
      role: "admin", // or "librarian"
      mfaEnabled: false,
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
    }, { merge: true }); // merge: true will not overwrite existing fields
    
    console.log("✅ Admin user document created/updated successfully!");
    console.log("User ID:", user.uid);
    console.log("Role: admin");
    alert("Admin user setup complete! Please refresh the page.");
  } catch (error) {
    console.error("Failed to setup admin user:", error);
    alert("Failed to setup admin user. Check console for details.");
  }
}

// Expose to window for easy access in console
if (typeof window !== 'undefined') {
  (window as any).setupAdminUser = setupAdminUser;
}
