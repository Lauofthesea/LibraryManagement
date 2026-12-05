// One-time initialization script for counter system
// Run this ONCE after deploying Firestore rules

import { initializeCounters } from '../services/counterService';

/**
 * Initialize all counter documents in Firestore
 * Run this function once from the browser console after deploying rules:
 * 
 * 1. Open browser console (F12)
 * 2. Import and run this function:
 *    import('./utils/initializeCounters').then(m => m.runInitialization())
 * 
 * Or add a temporary button in your app:
 * <button onClick={runInitialization}>Initialize Counters</button>
 */
export async function runInitialization() {
  console.log("🚀 Starting counter initialization...");
  console.log("⚠️  This should only be run ONCE");
  console.log("");
  
  try {
    await initializeCounters();
    
    console.log("");
    console.log("═══════════════════════════════════════");
    console.log("✅ COUNTER INITIALIZATION COMPLETE");
    console.log("═══════════════════════════════════════");
    console.log("The following counters are now ready:");
    console.log("  • Books (BK-000001, BK-000002, ...)");
    console.log("  • Members (MB-000001, MB-000002, ...)");
    console.log("  • Loans (LN-000001, LN-000002, ...)");
    console.log("  • Requests (RQ-000001, RQ-000002, ...)");
    console.log("  • Reservations (RS-000001, RS-000002, ...)");
    console.log("═══════════════════════════════════════");
    console.log("");
    console.log("✨ You can now create entities with sequential IDs!");
    console.log("🎯 Try creating a book to see ID: BK-000001");
    console.log("");
    
    return { success: true, message: "Initialization complete" };
  } catch (error: any) {
    console.error("❌ Initialization failed:", error);
    console.error("");
    console.error("Common causes:");
    console.error("  1. Firestore rules not deployed yet");
    console.error("  2. Not authenticated");
    console.error("  3. Network connection issues");
    console.error("");
    console.error("Solution: Deploy Firestore rules first, then try again");
    
    return { success: false, message: error.message };
  }
}

// Uncomment this line to run automatically on import
// runInitialization();
