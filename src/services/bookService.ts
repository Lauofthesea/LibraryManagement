// Book management service
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { Book } from "../types";
import { logAuditEvent } from "./auditService";
import {
  validateBookTitle,
  validateAuthorName,
  validateYear,
  validatePositiveInteger,
  sanitizeInput,
} from "../utils/validation";
import { getNextId } from "./counterService";

/**
 * Add a new book to the catalog
 */
export async function addBook(
  bookData: Omit<Book, "id" | "addedAt" | "updatedAt">,
  userId: string,
  userName: string
): Promise<string> {
  // Validate inputs
  const titleValidation = validateBookTitle(bookData.title);
  if (!titleValidation.valid) {
    throw new Error(titleValidation.message);
  }

  const authorValidation = validateAuthorName(bookData.author);
  if (!authorValidation.valid) {
    throw new Error(authorValidation.message);
  }

  const yearValidation = validateYear(bookData.year);
  if (!yearValidation.valid) {
    throw new Error(yearValidation.message);
  }

  const copiesValidation = validatePositiveInteger(bookData.copies);
  if (!copiesValidation.valid) {
    throw new Error(`Copies: ${copiesValidation.message}`);
  }

  const availableValidation = validatePositiveInteger(bookData.available);
  if (!availableValidation.valid) {
    throw new Error(`Available: ${availableValidation.message}`);
  }

  if (bookData.available > bookData.copies) {
    throw new Error("Available copies cannot exceed total copies");
  }

  try {
    // Generate new ID
    const bookId = await getNextId("books");
    
    // Sanitize inputs and prepare book data
    const sanitizedBook: any = {
      title: sanitizeInput(bookData.title.trim()),
      author: sanitizeInput(bookData.author.trim()),
      genre: sanitizeInput(bookData.genre.trim()),
      year: bookData.year,
      copies: bookData.copies,
      available: bookData.available,
      dewey: sanitizeInput(bookData.dewey.trim()),
      addedBy: userId,
      addedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    // Only add isbn if it exists
    if (bookData.isbn) {
      sanitizedBook.isbn = sanitizeInput(bookData.isbn.trim());
    }

    // Add cover URL if provided (supports both URLs and uploaded file paths)
    if ((bookData as any).cover) {
      const coverValue = (bookData as any).cover;
      // Check if it's a URL (starts with http:// or https://)
      if (typeof coverValue === 'string' && (coverValue.startsWith('http://') || coverValue.startsWith('https://'))) {
        // Direct URL - use as-is
        sanitizedBook.cover = coverValue;
      } else if (typeof coverValue === 'string' && coverValue.length > 0) {
        // Uploaded file path or relative path
        sanitizedBook.cover = coverValue;
      }
    }

    // Add synopsis if provided
    if ((bookData as any).synopsis) {
      sanitizedBook.synopsis = sanitizeInput((bookData as any).synopsis.trim());
    }

    // Use setDoc with generated ID instead of addDoc
    await setDoc(doc(db, "books", bookId), sanitizedBook);

    // Log audit event
    await logAuditEvent({
      userId,
      userName,
      action: "book_added",
      resourceType: "book",
      resourceId: bookId,
      details: { title: bookData.title, author: bookData.author },
    });

    return bookId;
  } catch (error: any) {
    throw new Error(error.message || "Failed to add book");
  }
}

/**
 * Update an existing book
 */
export async function updateBook(
  bookId: string,
  updates: Partial<Omit<Book, "id" | "addedBy" | "addedAt">>,
  userId: string,
  userName: string
): Promise<void> {
  // Validate inputs if they are being updated
  if (updates.title !== undefined) {
    const validation = validateBookTitle(updates.title);
    if (!validation.valid) {
      throw new Error(validation.message);
    }
  }

  if (updates.author !== undefined) {
    const validation = validateAuthorName(updates.author);
    if (!validation.valid) {
      throw new Error(validation.message);
    }
  }

  if (updates.year !== undefined) {
    const validation = validateYear(updates.year);
    if (!validation.valid) {
      throw new Error(validation.message);
    }
  }

  if (updates.copies !== undefined) {
    const validation = validatePositiveInteger(updates.copies);
    if (!validation.valid) {
      throw new Error(`Copies: ${validation.message}`);
    }
  }

  if (updates.available !== undefined) {
    const validation = validatePositiveInteger(updates.available);
    if (!validation.valid) {
      throw new Error(`Available: ${validation.message}`);
    }
  }

  try {
    const bookRef = doc(db, "books", bookId);
    const bookSnap = await getDoc(bookRef);

    if (!bookSnap.exists()) {
      throw new Error("Book not found");
    }

    const currentBook = bookSnap.data();

    // Check available vs copies constraint
    const newCopies = updates.copies ?? currentBook.copies;
    const newAvailable = updates.available ?? currentBook.available;
    
    if (newAvailable > newCopies) {
      throw new Error("Available copies cannot exceed total copies");
    }

    // Sanitize text inputs and remove undefined values
    const sanitizedUpdates: any = {};
    
    if (updates.title !== undefined) sanitizedUpdates.title = sanitizeInput(updates.title.trim());
    if (updates.author !== undefined) sanitizedUpdates.author = sanitizeInput(updates.author.trim());
    if (updates.genre !== undefined) sanitizedUpdates.genre = sanitizeInput(updates.genre.trim());
    if (updates.dewey !== undefined) sanitizedUpdates.dewey = sanitizeInput(updates.dewey.trim());
    if (updates.isbn !== undefined && updates.isbn !== null) sanitizedUpdates.isbn = sanitizeInput(updates.isbn.trim());
    if (updates.year !== undefined) sanitizedUpdates.year = updates.year;
    if (updates.copies !== undefined) sanitizedUpdates.copies = updates.copies;
    if (updates.available !== undefined) sanitizedUpdates.available = updates.available;

    // Handle cover URL
    if ((updates as any).cover !== undefined) {
      const coverValue = (updates as any).cover;
      // Support both URLs and uploaded file paths
      if (typeof coverValue === 'string' && (coverValue.startsWith('http://') || coverValue.startsWith('https://'))) {
        sanitizedUpdates.cover = coverValue; // Direct URL
      } else if (typeof coverValue === 'string' && coverValue.length > 0) {
        sanitizedUpdates.cover = coverValue; // Uploaded file path
      } else {
        sanitizedUpdates.cover = coverValue; // Empty or null (remove cover)
      }
    }

    // Handle synopsis
    if ((updates as any).synopsis !== undefined) {
      sanitizedUpdates.synopsis = (updates as any).synopsis ? sanitizeInput((updates as any).synopsis.trim()) : '';
    }

    sanitizedUpdates.updatedAt = serverTimestamp();

    await updateDoc(bookRef, sanitizedUpdates);

    // Log audit event (filter out undefined values from the logged updates)
    const auditUpdates: any = {};
    Object.keys(updates).forEach(key => {
      if ((updates as any)[key] !== undefined) {
        auditUpdates[key] = (updates as any)[key];
      }
    });

    await logAuditEvent({
      userId,
      userName,
      action: "book_updated",
      resourceType: "book",
      resourceId: bookId,
      details: { updates: auditUpdates, title: currentBook.title },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to update book");
  }
}

/**
 * Delete a book from the catalog
 */
export async function deleteBook(bookId: string, userId: string, userName: string): Promise<void> {
  try {
    const bookRef = doc(db, "books", bookId);
    const bookSnap = await getDoc(bookRef);

    if (!bookSnap.exists()) {
      throw new Error("Book not found");
    }

    const bookData = bookSnap.data();

    // Check if book has active loans
    const loansQuery = query(
      collection(db, "loans"),
      where("bookId", "==", bookId),
      where("status", "in", ["active", "overdue"])
    );
    const loansSnap = await getDocs(loansQuery);

    if (!loansSnap.empty) {
      throw new Error("Cannot delete book with active loans");
    }

    await deleteDoc(bookRef);

    // Log audit event
    await logAuditEvent({
      userId,
      userName,
      action: "book_deleted",
      resourceType: "book",
      resourceId: bookId,
      details: { title: bookData.title, author: bookData.author },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to delete book");
  }
}

/**
 * Get a book by ID
 */
export async function getBook(bookId: string): Promise<Book | null> {
  try {
    const bookSnap = await getDoc(doc(db, "books", bookId));
    
    if (!bookSnap.exists()) {
      return null;
    }

    const data = bookSnap.data();
    return {
      id: bookSnap.id,
      ...data,
      addedAt: data.addedAt?.toDate() || new Date(),
      updatedAt: data.updatedAt?.toDate() || new Date(),
    } as Book;
  } catch (error) {
    console.error("Failed to get book:", error);
    return null;
  }
}

/**
 * Get all books
 */
export async function getAllBooks(): Promise<Book[]> {
  try {
    const snapshot = await getDocs(collection(db, "books"));
    
    const books = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        addedAt: data.addedAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
      } as Book;
    });
    
    return books;
  } catch (error) {
    console.error("Failed to get books:", error);
    return [];
  }
}

/**
 * Search books by title, author, or genre
 */
export async function searchBooks(searchTerm: string): Promise<Book[]> {
  try {
    const allBooks = await getAllBooks();
    const term = searchTerm.toLowerCase();
    
    return allBooks.filter(
      book =>
        book.title.toLowerCase().includes(term) ||
        book.author.toLowerCase().includes(term) ||
        book.genre.toLowerCase().includes(term)
    );
  } catch (error) {
    console.error("Failed to search books:", error);
    return [];
  }
}
