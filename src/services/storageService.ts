// Image storage service using Base64 encoding in Firestore
// This approach works with Firebase Spark (free) plan without needing Storage upgrade

const MAX_IMAGE_SIZE_KB = 500; // Max ~500KB to stay well under Firestore's 1MB limit

/**
 * Convert image file to Base64 data URL
 * @param file - The image file to convert
 * @returns Promise resolving to Base64 data URL
 */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    // Check file size (500KB max)
    if (file.size > MAX_IMAGE_SIZE_KB * 1024) {
      reject(new Error(`Image too large. Please use an image smaller than ${MAX_IMAGE_SIZE_KB}KB`));
      return;
    }

    const reader = new FileReader();
    
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result);
    };
    
    reader.onerror = () => {
      reject(new Error("Failed to read image file"));
    };
    
    reader.readAsDataURL(file);
  });
}

/**
 * Upload a book cover image (converts to Base64)
 * @param file - The image file to upload
 * @param bookId - The book ID (unused but kept for API compatibility)
 * @returns The Base64 data URL string
 */
export async function uploadBookCover(file: File, bookId: string): Promise<string> {
  try {
    console.log(`📤 Processing book cover (${(file.size / 1024).toFixed(1)}KB)...`);
    const base64Url = await fileToBase64(file);
    console.log("✅ Book cover processed successfully (Base64)");
    return base64Url;
  } catch (error: any) {
    console.error("❌ Failed to process book cover:", error);
    throw new Error(error.message || "Failed to process book cover");
  }
}

/**
 * Upload a user avatar image (converts to Base64)
 * @param file - The image file to upload
 * @param userId - The user ID (unused but kept for API compatibility)
 * @returns The Base64 data URL string
 */
export async function uploadAvatar(file: File, userId: string): Promise<string> {
  try {
    console.log(`📤 Processing avatar (${(file.size / 1024).toFixed(1)}KB)...`);
    const base64Url = await fileToBase64(file);
    console.log("✅ Avatar processed successfully (Base64)");
    return base64Url;
  } catch (error: any) {
    console.error("❌ Failed to process avatar:", error);
    throw new Error(error.message || "Failed to process avatar");
  }
}

/**
 * Delete an image (no-op for Base64, kept for API compatibility)
 * @param url - The image URL (Base64 data URL or external URL)
 */
export async function deleteImage(url: string): Promise<void> {
  // No-op: Base64 images are stored in Firestore documents
  // They're automatically deleted when the document field is updated
  console.log("ℹ️ Image will be removed from Firestore document");
}
