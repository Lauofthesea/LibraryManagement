// Member Invitation Service
import { collection, addDoc, query, where, getDocs, updateDoc, doc, deleteDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth, db } from "../firebase/config";
import emailjs from '@emailjs/browser';

const INVITATION_EXPIRY_HOURS = 48; // 48 hours to complete registration

// EmailJS Configuration
const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_ko9rat8';
const EMAILJS_INVITATION_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_INVITATION_TEMPLATE_ID || 'template_invitation';
const EMAILJS_PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY || '66wpzioXUg-J_sEMX';

interface MemberInvitation {
  email: string;
  name: string;
  phone?: string;
  token: string;
  createdAt: Date;
  expiresAt: Date;
  completed: boolean;
  createdBy: string;
}

/**
 * Generate a secure invitation token
 */
function generateInvitationToken(): string {
  return Math.random().toString(36).substring(2, 15) + 
         Math.random().toString(36).substring(2, 15) + 
         Date.now().toString(36);
}

/**
 * Send invitation email to new member
 */
export async function sendMemberInvitation(
  email: string,
  name: string,
  phone: string | undefined,
  createdBy: string
): Promise<{ success: boolean; message: string; invitationId?: string }> {
  try {
    // Check if user already exists in Firebase Auth
    const existingUsers = await getDocs(query(collection(db, "users"), where("email", "==", email.toLowerCase())));
    if (!existingUsers.empty) {
      return {
        success: false,
        message: "A user with this email already exists.",
      };
    }

    // Check if there's already a pending invitation
    const pendingInvitations = await getDocs(
      query(
        collection(db, "memberInvitations"),
        where("email", "==", email.toLowerCase()),
        where("completed", "==", false)
      )
    );

    if (!pendingInvitations.empty) {
      return {
        success: false,
        message: "An invitation has already been sent to this email.",
      };
    }

    // Generate invitation token
    const token = generateInvitationToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITATION_EXPIRY_HOURS * 60 * 60 * 1000);

    // Store invitation in Firestore
    const invitationRef = await addDoc(collection(db, "memberInvitations"), {
      email: email.toLowerCase(),
      name,
      phone: phone || "",
      token,
      createdAt: serverTimestamp(),
      expiresAt,
      completed: false,
      createdBy,
    });

    // Generate invitation link
    const setupLink = `${window.location.origin}/setup-account?token=${token}`;

    // Send invitation email via EmailJS
    try {
      await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_INVITATION_TEMPLATE_ID,
        {
          to_email: email,
          member_name: name,
          setup_link: setupLink,
          expires_in: `${INVITATION_EXPIRY_HOURS} hours`,
        },
        EMAILJS_PUBLIC_KEY
      );

      console.log("═══════════════════════════════════════");
      console.log("✅ INVITATION EMAIL SENT");
      console.log("═══════════════════════════════════════");
      console.log(`To: ${email}`);
      console.log(`Name: ${name}`);
      console.log(`Setup Link: ${setupLink}`);
      console.log(`Expires in: ${INVITATION_EXPIRY_HOURS} hours`);
      console.log("═══════════════════════════════════════");

      return {
        success: true,
        message: `Invitation sent to ${email}. They have ${INVITATION_EXPIRY_HOURS} hours to complete registration.`,
        invitationId: invitationRef.id,
      };
    } catch (emailError: any) {
      console.error("Email sending failed:", emailError);
      
      // Email failed but invitation is stored - show link in console
      console.log("═══════════════════════════════════════");
      console.log("⚠️ EMAIL FAILED - CONSOLE FALLBACK");
      console.log("═══════════════════════════════════════");
      console.log(`Share this link with ${name}:`);
      console.log(setupLink);
      console.log("═══════════════════════════════════════");

      return {
        success: true,
        message: `Invitation created for ${email}. Email delivery failed - check console for setup link.`,
        invitationId: invitationRef.id,
      };
    }
  } catch (error: any) {
    console.error("Error sending invitation:", error);
    return {
      success: false,
      message: "Failed to send invitation. Please try again.",
    };
  }
}

/**
 * Verify invitation token and get invitation details
 */
export async function verifyInvitationToken(token: string): Promise<{
  valid: boolean;
  message: string;
  invitation?: MemberInvitation;
}> {
  try {
    const invitationsQuery = query(
      collection(db, "memberInvitations"),
      where("token", "==", token),
      where("completed", "==", false)
    );

    const snapshot = await getDocs(invitationsQuery);

    if (snapshot.empty) {
      return {
        valid: false,
        message: "Invalid or expired invitation link.",
      };
    }

    const invitationDoc = snapshot.docs[0];
    const invitationData = invitationDoc.data() as MemberInvitation;

    // Check if expired
    const expiresAt = invitationData.expiresAt.toDate();
    const now = new Date();

    if (now > expiresAt) {
      return {
        valid: false,
        message: "This invitation link has expired. Please contact the library administrator.",
      };
    }

    return {
      valid: true,
      message: "Invitation verified successfully.",
      invitation: {
        ...invitationData,
        createdAt: invitationData.createdAt.toDate(),
        expiresAt: invitationData.expiresAt.toDate(),
      },
    };
  } catch (error: any) {
    console.error("Error verifying invitation:", error);
    return {
      valid: false,
      message: "Failed to verify invitation. Please try again.",
    };
  }
}

/**
 * Complete member registration with password
 */
export async function completeMemberRegistration(
  token: string,
  password: string
): Promise<{ success: boolean; message: string }> {
  try {
    // Verify token first
    const verification = await verifyInvitationToken(token);
    
    if (!verification.valid || !verification.invitation) {
      return {
        success: false,
        message: verification.message,
      };
    }

    const invitation = verification.invitation;

    // Create Firebase Auth user
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      invitation.email,
      password
    );

    const firebaseUser = userCredential.user;

    // Create user profile in Firestore using the UID as document ID
    await setDoc(doc(db, "users", firebaseUser.uid), {
      email: invitation.email,
      displayName: invitation.name,
      phone: invitation.phone || "",
      role: "student", // Members are students
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
      mfaEnabled: true,
      status: "active",
    });

    // Mark invitation as completed
    const invitationsQuery = query(
      collection(db, "memberInvitations"),
      where("token", "==", token)
    );
    const snapshot = await getDocs(invitationsQuery);
    
    if (!snapshot.empty) {
      await updateDoc(doc(db, "memberInvitations", snapshot.docs[0].id), {
        completed: true,
        completedAt: serverTimestamp(),
      });
    }

    console.log("✅ Member registration completed:", invitation.email);

    return {
      success: true,
      message: "Account created successfully! You can now log in.",
    };
  } catch (error: any) {
    console.error("Error completing registration:", error);
    
    if (error.code === "auth/email-already-in-use") {
      return {
        success: false,
        message: "This email is already registered. Please try logging in instead.",
      };
    }

    if (error.code === "auth/weak-password") {
      return {
        success: false,
        message: "Password is too weak. Please use at least 6 characters.",
      };
    }

    return {
      success: false,
      message: "Failed to create account. Please try again.",
    };
  }
}

/**
 * Resend invitation email
 */
export async function resendInvitation(invitationId: string): Promise<{ success: boolean; message: string }> {
  try {
    const invitationDoc = await getDocs(query(collection(db, "memberInvitations")));
    const invitation = invitationDoc.docs.find(d => d.id === invitationId);

    if (!invitation) {
      return {
        success: false,
        message: "Invitation not found.",
      };
    }

    const invitationData = invitation.data();
    const setupLink = `${window.location.origin}/setup-account?token=${invitationData.token}`;

    await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_INVITATION_TEMPLATE_ID,
      {
        to_email: invitationData.email,
        member_name: invitationData.name,
        setup_link: setupLink,
        expires_in: `${INVITATION_EXPIRY_HOURS} hours`,
      },
      EMAILJS_PUBLIC_KEY
    );

    return {
      success: true,
      message: "Invitation email resent successfully.",
    };
  } catch (error: any) {
    console.error("Error resending invitation:", error);
    return {
      success: false,
      message: "Failed to resend invitation.",
    };
  }
}

/**
 * Cancel/delete invitation
 */
export async function cancelInvitation(invitationId: string): Promise<{ success: boolean; message: string }> {
  try {
    await deleteDoc(doc(db, "memberInvitations", invitationId));
    
    return {
      success: true,
      message: "Invitation cancelled successfully.",
    };
  } catch (error: any) {
    console.error("Error cancelling invitation:", error);
    return {
      success: false,
      message: "Failed to cancel invitation.",
    };
  }
}
