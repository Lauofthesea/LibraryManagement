// Counter service for generating sequential IDs
import { doc, getDoc, setDoc, updateDoc, runTransaction } from "firebase/firestore";
import { db } from "../firebase/config";

/**
 * Counter types for different entities
 */
export type CounterType = "books" | "members" | "loans" | "requests" | "reservations";

/**
 * Get the next ID for a specific counter type
 * Uses Firebase transactions to ensure atomicity and uniqueness
 */
export async function getNextId(counterType: CounterType): Promise<string> {
  const counterRef = doc(db, "counters", counterType);
  
  try {
    const nextNumber = await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);
      
      let currentCount = 1;
      if (counterDoc.exists()) {
        currentCount = counterDoc.data().count + 1;
      }
      
      // Update or create the counter
      if (counterDoc.exists()) {
        transaction.update(counterRef, { count: currentCount });
      } else {
        transaction.set(counterRef, { count: currentCount });
      }
      
      return currentCount;
    });
    
    // Format the ID based on type
    return formatId(counterType, nextNumber);
  } catch (error) {
    console.error(`Failed to get next ID for ${counterType}:`, error);
    throw new Error(`Failed to generate ID for ${counterType}`);
  }
}

/**
 * Format the ID with proper prefix and padding
 */
function formatId(counterType: CounterType, number: number): string {
  const padded = number.toString().padStart(6, "0");
  
  const prefixes: Record<CounterType, string> = {
    books: "BK",
    members: "MB",
    loans: "LN",
    requests: "RQ",
    reservations: "RS",
  };
  
  return `${prefixes[counterType]}-${padded}`;
}

/**
 * Initialize counters (run once during setup)
 */
export async function initializeCounters(): Promise<void> {
  const counterTypes: CounterType[] = ["books", "members", "loans", "requests", "reservations"];
  
  for (const type of counterTypes) {
    const counterRef = doc(db, "counters", type);
    const counterDoc = await getDoc(counterRef);
    
    if (!counterDoc.exists()) {
      await setDoc(counterRef, { count: 0 });
      console.log(`✅ Initialized ${type} counter`);
    }
  }
}

/**
 * Reset a specific counter (use with caution!)
 */
export async function resetCounter(counterType: CounterType, startValue: number = 0): Promise<void> {
  const counterRef = doc(db, "counters", counterType);
  await setDoc(counterRef, { count: startValue });
  console.log(`✅ Reset ${counterType} counter to ${startValue}`);
}

/**
 * Get current counter value without incrementing
 */
export async function getCurrentCount(counterType: CounterType): Promise<number> {
  const counterRef = doc(db, "counters", counterType);
  const counterDoc = await getDoc(counterRef);
  
  if (counterDoc.exists()) {
    return counterDoc.data().count;
  }
  
  return 0;
}
