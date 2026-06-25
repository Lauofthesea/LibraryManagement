// Date formatting utilities

/**
 * Format a date to "Jan 02, 2025" or "January 02, 2025"
 */
export function formatDate(date: Date | string, longMonth: boolean = false): string {
  const d = typeof date === "string" ? new Date(date) : date;
  
  const months = longMonth 
    ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  
  const month = months[d.getMonth()];
  const day = d.getDate().toString().padStart(2, "0");
  const year = d.getFullYear();
  
  return `${month} ${day}, ${year}`;
}

/**
 * Format a date string from YYYY-MM-DD to "Jan 02, 2025"
 */
export function formatDateString(dateStr: string, longMonth: boolean = false): string {
  const [year, month, day] = dateStr.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  return formatDate(date, longMonth);
}

/**
 * Get current date formatted as "Jan 02, 2025"
 */
export function formatToday(longMonth: boolean = false): string {
  return formatDate(new Date(), longMonth);
}

/**
 * Format date with time: "Jan 02, 2025 at 3:45 PM"
 */
export function formatDateTime(date: Date | string, longMonth: boolean = false): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const dateStr = formatDate(d, longMonth);
  
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  
  return `${dateStr} at ${hours}:${minutes} ${ampm}`;
}

/**
 * Format relative date: "Today", "Yesterday", or "Jan 02, 2025"
 */
export function formatRelativeDate(date: Date | string, longMonth: boolean = false): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  
  const isSameDay = (d1: Date, d2: Date) => 
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();
  
  if (isSameDay(d, today)) return "Today";
  if (isSameDay(d, yesterday)) return "Yesterday";
  
  return formatDate(d, longMonth);
}

/**
 * Convert YYYY-MM-DD to Date object
 */
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Convert Date to YYYY-MM-DD string
 */
export function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Convert Date to ISO string with time (for storing in database)
 * Ensures business hours (9AM-4PM) for new entries created during business hours
 */
export function toDateTimeString(date: Date, enforceBusinessHours: boolean = false): string {
  if (enforceBusinessHours) {
    const hours = date.getHours();
    // If outside business hours (9AM-4PM), default to 9AM
    if (hours < 9 || hours >= 16) {
      date.setHours(9, 0, 0, 0);
    }
  }
  return date.toISOString();
}

/**
 * Get current date/time as ISO string, defaulting to 9AM if called outside business hours
 */
export function todayWithTime(): string {
  const now = new Date();
  const hours = now.getHours();
  
  // If outside business hours (before 9AM or after 4PM), default to 9AM
  if (hours < 9 || hours >= 16) {
    now.setHours(9, 0, 0, 0);
  }
  
  return now.toISOString();
}
