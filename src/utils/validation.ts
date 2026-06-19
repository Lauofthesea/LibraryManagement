// Input validation utilities

/**
 * Validates email format
 */
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validates password strength
 *
 * ISO 27001 A.9.4.3 — Password Management System
 * Requirements (minimum 12 characters per policy):
 *   - Minimum 12 characters
 *   - At least one uppercase letter (A-Z)
 *   - At least one lowercase letter (a-z)
 *   - At least one number (0-9)
 *   - At least one special character
 *
 * SECURITY TEST: validatePassword("weak") → { valid: false }
 * SECURITY TEST: validatePassword("Str0ng!Pass#12") → { valid: true }
 */
export function validatePassword(password: string): { valid: boolean; message: string } {
  if (password.length < 12) {
    return { valid: false, message: "Password must be at least 12 characters" };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: "Password must contain an uppercase letter" };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: "Password must contain a lowercase letter" };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: "Password must contain a number" };
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    return { valid: false, message: "Password must contain a special character" };
  }
  return { valid: true, message: "Password is strong" };
}

/**
 * Sanitizes user input to prevent XSS
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Validates ISBN (10 or 13 digits)
 */
export function validateISBN(isbn: string): boolean {
  const cleaned = isbn.replace(/[-\s]/g, "");
  return /^\d{10}(\d{3})?$/.test(cleaned);
}

/**
 * Validates book title (non-empty, max 200 chars)
 */
export function validateBookTitle(title: string): { valid: boolean; message: string } {
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    return { valid: false, message: "Title cannot be empty" };
  }
  if (trimmed.length > 200) {
    return { valid: false, message: "Title must be 200 characters or less" };
  }
  return { valid: true, message: "" };
}

/**
 * Validates author name (non-empty, max 100 chars)
 */
export function validateAuthorName(name: string): { valid: boolean; message: string } {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { valid: false, message: "Author name cannot be empty" };
  }
  if (trimmed.length > 100) {
    return { valid: false, message: "Author name must be 100 characters or less" };
  }
  return { valid: true, message: "" };
}

/**
 * Validates year (1000-current year)
 */
export function validateYear(year: number): { valid: boolean; message: string } {
  const currentYear = new Date().getFullYear();
  if (year < 1000 || year > currentYear) {
    return { valid: false, message: `Year must be between 1000 and ${currentYear}` };
  }
  return { valid: true, message: "" };
}

/**
 * Validates positive integer
 */
export function validatePositiveInteger(value: number): { valid: boolean; message: string } {
  if (!Number.isInteger(value) || value < 0) {
    return { valid: false, message: "Must be a positive whole number" };
  }
  return { valid: true, message: "" };
}
