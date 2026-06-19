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

    const docRef = await addDoc(collection(db, "books"), sanitizedBook);

    // Log audit event
    await logAuditEvent({
      userId,
      userName,
      action: "book_added",
      resourceType: "book",
      resourceId: docRef.id,
      details: { title: bookData.title, author: bookData.author },
    });

    return docRef.id;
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
    if (updates.isbn !== undefined) sanitizedUpdates.isbn = sanitizeInput(updates.isbn.trim());
    if (updates.year !== undefined) sanitizedUpdates.year = updates.year;
    if (updates.copies !== undefined) sanitizedUpdates.copies = updates.copies;
    if (updates.available !== undefined) sanitizedUpdates.available = updates.available;

    sanitizedUpdates.updatedAt = serverTimestamp();

    await updateDoc(bookRef, sanitizedUpdates);

    // Log audit event
    await logAuditEvent({
      userId,
      userName,
      action: "book_updated",
      resourceType: "book",
      resourceId: bookId,
      details: { updates, title: currentBook.title },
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
      const book = {
        id: doc.id,
        ...data,
        addedAt: data.addedAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
      } as Book;
      console.log(`Book ${book.title}: copies=${book.copies}, available=${book.available}`);
      return book;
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
