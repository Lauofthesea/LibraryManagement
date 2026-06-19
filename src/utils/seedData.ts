// Seed data for Firebase - Run this once to populate your database
import { collection, addDoc, writeBatch, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase/config";

export const seedBooks = [
  { id: "LB-0041", title: "The Remains of the Day", author: "Kazuo Ishiguro", genre: "Fiction", year: 1989, copies: 3, available: 1, dewey: "823.914" },
  { id: "LB-0042", title: "Invisible Cities", author: "Italo Calvino", genre: "Fiction", year: 1972, copies: 2, available: 2, dewey: "853.914" },
  { id: "LB-0043", title: "The Structure of Scientific Revolutions", author: "Thomas Kuhn", genre: "Philosophy", year: 1962, copies: 4, available: 3, dewey: "501" },
  { id: "LB-0044", title: "Middlemarch", author: "George Eliot", genre: "Fiction", year: 1871, copies: 2, available: 0, dewey: "823.8" },
  { id: "LB-0045", title: "Ways of Seeing", author: "John Berger", genre: "Art", year: 1972, copies: 5, available: 4, dewey: "701.1" },
  { id: "LB-0046", title: "The Periodic Table", author: "Primo Levi", genre: "Memoir", year: 1975, copies: 2, available: 1, dewey: "540.92" },
  { id: "LB-0047", title: "Thinking, Fast and Slow", author: "Daniel Kahneman", genre: "Psychology", year: 2011, copies: 6, available: 2, dewey: "153.4" },
  { id: "LB-0048", title: "The Second Sex", author: "Simone de Beauvoir", genre: "Philosophy", year: 1949, copies: 3, available: 3, dewey: "305.4" },
  { id: "LB-0049", title: "Gödel, Escher, Bach", author: "Douglas Hofstadter", genre: "Science", year: 1979, copies: 2, available: 0, dewey: "510" },
  { id: "LB-0050", title: "Notes from Underground", author: "Fyodor Dostoevsky", genre: "Fiction", year: 1864, copies: 4, available: 4, dewey: "891.73" },
];

export const seedLoans = [
  { id: "LN-2847", memberId: "MB-119", memberName: "Margaret Osei-Bonsu", bookId: "LB-0044", bookTitle: "Middlemarch", issuedAt: new Date("2026-06-10"), dueDate: new Date("2026-06-24"), status: "active" },
  { id: "LN-2848", memberId: "MB-083", memberName: "Tomás Ibarra", bookId: "LB-0049", bookTitle: "Gödel, Escher, Bach", issuedAt: new Date("2026-05-29"), dueDate: new Date("2026-06-12"), status: "overdue" },
  { id: "LN-2849", memberId: "MB-204", memberName: "Yuki Tanaka", bookId: "LB-0047", bookTitle: "Thinking, Fast and Slow", issuedAt: new Date("2026-06-16"), dueDate: new Date("2026-06-30"), status: "active" },
  { id: "LN-2850", memberId: "MB-057", memberName: "Chidera Aneke", bookId: "LB-0041", bookTitle: "The Remains of the Day", issuedAt: new Date("2026-05-25"), dueDate: new Date("2026-06-08"), status: "overdue" },
  { id: "LN-2851", memberId: "MB-172", memberName: "Priya Nair", bookId: "LB-0045", bookTitle: "Ways of Seeing", issuedAt: new Date("2026-06-17"), dueDate: new Date("2026-07-01"), status: "active" },
  { id: "LN-2852", memberId: "MB-031", memberName: "Lars Eriksson", bookId: "LB-0047", bookTitle: "Thinking, Fast and Slow", issuedAt: new Date("2026-06-19"), dueDate: new Date("2026-07-03"), status: "active" },
  { id: "LN-2853", memberId: "MB-198", memberName: "Adaeze Onyekachi", bookId: "LB-0046", bookTitle: "The Periodic Table", issuedAt: new Date("2026-06-01"), dueDate: new Date("2026-06-15"), status: "returned", returnedAt: new Date("2026-06-14") },
  { id: "LN-2854", memberId: "MB-144", memberName: "Henrique Monteiro", bookId: "LB-0043", bookTitle: "The Structure of Scientific Revolutions", issuedAt: new Date("2026-06-14"), dueDate: new Date("2026-06-28"), status: "active" },
];

export const seedMembers = [
  { id: "MB-031", name: "Lars Eriksson", email: "l.eriksson@mail.se", joined: new Date("2024-03-12"), totalLoans: 18, activeLoans: 1, status: "active", role: "student" },
  { id: "MB-057", name: "Chidera Aneke", email: "chidera.a@outlook.com", joined: new Date("2023-09-05"), totalLoans: 34, activeLoans: 1, status: "overdue", role: "student" },
  { id: "MB-083", name: "Tomás Ibarra", email: "t.ibarra@correo.mx", joined: new Date("2023-11-20"), totalLoans: 27, activeLoans: 1, status: "overdue", role: "student" },
  { id: "MB-119", name: "Margaret Osei-Bonsu", email: "m.osei@gmail.com", joined: new Date("2024-01-08"), totalLoans: 9, activeLoans: 1, status: "active", role: "student" },
  { id: "MB-144", name: "Henrique Monteiro", email: "henrique.m@email.pt", joined: new Date("2022-06-14"), totalLoans: 52, activeLoans: 1, status: "active", role: "student" },
  { id: "MB-172", name: "Priya Nair", email: "priya.nair@domain.in", joined: new Date("2025-02-01"), totalLoans: 6, activeLoans: 1, status: "active", role: "student" },
  { id: "MB-198", name: "Adaeze Onyekachi", email: "adaeze.o@webmail.ng", joined: new Date("2023-07-19"), totalLoans: 41, activeLoans: 0, status: "active", role: "student" },
  { id: "MB-204", name: "Yuki Tanaka", email: "y.tanaka@post.jp", joined: new Date("2024-08-22"), totalLoans: 13, activeLoans: 1, status: "active", role: "student" },
];

/**
 * Seed the database with initial data
 * Run this function once after setting up Firebase
 */
export async function seedDatabase(userId: string) {
  try {
    const batch = writeBatch(db);

    // Add books
    console.log("Seeding books...");
    for (const book of seedBooks) {
      const docRef = doc(db, "books", book.id);
      batch.set(docRef, {
        ...book,
        addedBy: userId,
        addedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Add loans
    console.log("Seeding loans...");
    for (const loan of seedLoans) {
      const docRef = doc(db, "loans", loan.id);
      batch.set(docRef, {
        ...loan,
        issuedBy: userId,
      });
    }

    // Commit the batch
    await batch.commit();
    console.log("✅ Database seeded successfully!");
    
    return { success: true, message: "Database seeded successfully!" };
  } catch (error) {
    console.error("❌ Error seeding database:", error);
    return { success: false, error };
  }
}
