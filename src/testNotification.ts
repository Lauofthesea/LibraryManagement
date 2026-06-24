// TEST FILE - Run this to test notification creation
// Open browser console and paste this to test:

/*
import { createNotification } from './services/notificationService';

// Test creating a notification
async function testNotification() {
  try {
    console.log("🧪 Testing notification creation...");
    
    const notification = await createNotification(
      "YOUR_USER_ID_HERE", // Replace with your actual user ID
      "request_rejected",
      "Test notification message - if you see this, notifications work!",
      { bookId: "test-book-id", requestId: "test-request-id" }
    );
    
    console.log("✅ Test notification created successfully:", notification);
    console.log("Go to Firebase Console → Firestore → notifications to see it");
    
  } catch (error) {
    console.error("❌ Test failed:", error);
  }
}

testNotification();
*/

// Quick Firebase Console check:
// 1. Go to Firebase Console
// 2. Firestore Database → Data
// 3. Look for 'notifications' collection
// 4. If it doesn't exist, notifications haven't been created yet
// 5. If it exists but empty, check the rules are deployed
