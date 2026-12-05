// Input validation utilities

/**
 * Validates email format
 */
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validates password strength according to ISO 27001 standards
 * Requirements:
 * - Minimum 12 characters
 * - At least one uppercase letter (A-Z)
 * - At least one lowercase letter (a-z)
 * - At least one number (0-9)
 * - At least one special character (!@#$%^&*()_+-=[]{}|;:,.<>?)
 */
export function validatePassword(password: string): { valid: boolean; message: string } {
  if (password.length < 12) {
    return { valid: false, message: "Password must be at least 12 characters" };
  }

  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one uppercase letter" };
  }

  if (!/[a-z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one lowercase letter" };
  }

  if (!/[0-9]/.test(password)) {
    return { valid: false, message: "Password must contain at least one number" };
  }

  if (!/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password)) {
    return { valid: false, message: "Password must contain at least one special character (!@#$%^&*...)" };
  }

  return { valid: true, message: "Password meets all requirements" };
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
