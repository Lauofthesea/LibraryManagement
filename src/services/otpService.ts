// OTP Service for Email-based Multi-Factor Authentication
import { collection, addDoc, query, where, getDocs, updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase/config";
import emailjs from '@emailjs/browser';

// EmailJS Configuration
const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_ko9rat8';
const EMAILJS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_ctrfhlj';
const EMAILJS_PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY || '66wpzioXUg-J_sEMX';

const OTP_EXPIRY_MINUTES = 10;
const OTP_LENGTH = 6;

interface OTPRecord {
  email: string;
  otp: string;
  createdAt: Date;
  expiresAt: Date;
  verified: boolean;
  attempts: number;
}

/**
 * Generate a random 6-digit OTP
 */
function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Send OTP to user's email
 */
export async function sendOTPToEmail(email: string): Promise<{ success: boolean; message: string }> {
  try {
    // Generate OTP
    const otp = generateOTP();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // Store OTP in Firestore
    await addDoc(collection(db, "otpCodes"), {
      email: email.toLowerCase(),
      otp,
      createdAt: serverTimestamp(),
      expiresAt,
      verified: false,
      attempts: 0,
    });

    // Send actual email via EmailJS
    try {
      await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        {
          user_email: email,
          otp_code: otp,
          to_email: email,
        },
        EMAILJS_PUBLIC_KEY
      );

      console.log("═══════════════════════════════════════");
      console.log("✅ OTP EMAIL SENT SUCCESSFULLY");
      console.log("═══════════════════════════════════════");
      console.log(`To: ${email}`);
      console.log(`OTP Code: ${otp} (also sent to email)`);
      console.log(`Expires in: ${OTP_EXPIRY_MINUTES} minutes`);
      console.log("═══════════════════════════════════════");

      return {
        success: true,
        message: `Verification code sent to ${email}. Check your inbox!`,
      };
    } catch (emailError: any) {
      // Email failed but OTP is stored - log to console as fallback
      console.error("Email sending failed, but OTP is stored:", emailError);
      console.log("═══════════════════════════════════════");
      console.log("⚠️ EMAIL FAILED - USING CONSOLE FALLBACK");
      console.log("═══════════════════════════════════════");
      console.log(`To: ${email}`);
      console.log(`OTP Code: ${otp}`);
      console.log(`Expires in: ${OTP_EXPIRY_MINUTES} minutes`);
      console.log("═══════════════════════════════════════");

      return {
        success: true,
        message: `Verification code sent to ${email}. Check your email (or console if email failed).`,
      };
    }
  } catch (error: any) {
    console.error("Error sending OTP:", error);
    return {
      success: false,
      message: "Failed to send verification code. Please try again.",
    };
  }
}

/**
 * Verify OTP code
 */
export async function verifyOTP(email: string, otp: string): Promise<{ valid: boolean; message: string }> {
  try {
    // Query for the OTP
    const otpQuery = query(
      collection(db, "otpCodes"),
      where("email", "==", email.toLowerCase()),
      where("otp", "==", otp),
      where("verified", "==", false)
    );

    const snapshot = await getDocs(otpQuery);

    if (snapshot.empty) {
      return {
        valid: false,
        message: "Invalid verification code. Please check and try again.",
      };
    }

    const otpDoc = snapshot.docs[0];
    const otpData = otpDoc.data();

    // Check if OTP has expired
    const expiresAt = otpData.expiresAt.toDate();
    const now = new Date();

    if (now > expiresAt) {
      return {
        valid: false,
        message: "Verification code has expired. Please request a new one.",
      };
    }

    // Check attempts (max 5 attempts)
    if (otpData.attempts >= 5) {
      return {
        valid: false,
        message: "Too many failed attempts. Please request a new code.",
      };
    }

    // Mark as verified
    await updateDoc(doc(db, "otpCodes", otpDoc.id), {
      verified: true,
      verifiedAt: serverTimestamp(),
    });

    console.log("✅ OTP verified successfully for:", email);

    return {
      valid: true,
      message: "Verification successful!",
    };
  } catch (error: any) {
    console.error("Error verifying OTP:", error);
    return {
      valid: false,
      message: "Failed to verify code. Please try again.",
    };
  }
}

/**
 * Increment failed attempt counter
 */
export async function incrementOTPAttempt(email: string, otp: string): Promise<void> {
  try {
    const otpQuery = query(
      collection(db, "otpCodes"),
      where("email", "==", email.toLowerCase()),
      where("otp", "==", otp)
    );

    const snapshot = await getDocs(otpQuery);

    if (!snapshot.empty) {
      const otpDoc = snapshot.docs[0];
      const currentAttempts = otpDoc.data().attempts || 0;

      await updateDoc(doc(db, "otpCodes", otpDoc.id), {
        attempts: currentAttempts + 1,
      });
    }
  } catch (error) {
    console.error("Error incrementing OTP attempt:", error);
  }
}

/**
 * Clean up old/expired OTPs (should be run periodically)
 */
export async function cleanupExpiredOTPs(): Promise<void> {
  try {
    const now = new Date();
    const otpQuery = query(collection(db, "otpCodes"));
    const snapshot = await getDocs(otpQuery);

    const deletePromises = snapshot.docs
      .filter(docSnapshot => {
        const data = docSnapshot.data();
        const expiresAt = data.expiresAt.toDate();
        return now > expiresAt || data.verified;
      })
      .map(docSnapshot => updateDoc(doc(db, "otpCodes", docSnapshot.id), { deleted: true }));

    await Promise.all(deletePromises);
    console.log(`🧹 Cleaned up ${deletePromises.length} expired/used OTP codes`);
  } catch (error) {
    console.error("Error cleaning up OTPs:", error);
  }
}

/**
 * Check if user has MFA enabled
 */
export async function isMFAEnabled(email: string): Promise<boolean> {
  // For now, we'll enable MFA for all users
  // In production, this would check the user's profile in Firestore
  return true;
}

/**
 * Resend OTP (with rate limiting)
 */
export async function resendOTP(email: string): Promise<{ success: boolean; message: string }> {
  try {
    // Check for recent OTP requests (rate limiting)
    const recentQuery = query(
      collection(db, "otpCodes"),
      where("email", "==", email.toLowerCase())
    );

    const snapshot = await getDocs(recentQuery);

    if (!snapshot.empty) {
      const latestDoc = snapshot.docs[snapshot.docs.length - 1];
      const latestData = latestDoc.data();
      const createdAt = latestData.createdAt.toDate();
      const now = new Date();
      const secondsSinceLastRequest = (now.getTime() - createdAt.getTime()) / 1000;

      // Require at least 30 seconds between requests
      if (secondsSinceLastRequest < 30) {
        return {
          success: false,
          message: `Please wait ${Math.ceil(30 - secondsSinceLastRequest)} seconds before requesting a new code.`,
        };
      }
    }

    // Send new OTP
    return await sendOTPToEmail(email);
  } catch (error: any) {
    console.error("Error resending OTP:", error);
    return {
      success: false,
      message: "Failed to resend code. Please try again.",
    };
  }
}
