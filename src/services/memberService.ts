// Member management service
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  getDocs,
  deleteDoc,
  serverTimestamp,
  query,
  where,
  setDoc,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { Member } from "../types";
import { logAuditEvent } from "./auditService";
import { getNextId } from "./counterService";

/**
 * Get all members
 */
export async function getAllMembers(): Promise<Member[]> {
  try {
    const snapshot = await getDocs(collection(db, "users"));
    
    const members = snapshot.docs
      .map(doc => {
        const data = doc.data();
        
        // Safely handle different date formats
        let joinedDate = new Date();
        try {
          if (data.joined?.toDate) {
            joinedDate = data.joined.toDate();
          } else if (data.createdAt?.toDate) {
            joinedDate = data.createdAt.toDate();
          } else if (data.joined) {
            joinedDate = new Date(data.joined);
          } else if (data.createdAt) {
            joinedDate = new Date(data.createdAt);
          }
        } catch (e) {
          joinedDate = new Date(); // Fallback to current date
        }
        
        const member = {
          id: doc.id,
          name: data.name || data.displayName || "Unknown",
          email: data.email,
          role: data.role,
          joined: joinedDate,
          totalLoans: data.totalLoans || 0,
          activeLoans: data.activeLoans || 0,
          status: data.status || "active",
          photoURL: data.photoURL || undefined, // Add photoURL field
        } as Member;
        
        // Log member with photoURL for debugging
        if (member.name === "Sana" || data.photoURL) {
          console.log(`👤 Member ${member.name}: photoURL=${member.photoURL ? member.photoURL.substring(0, 30) + "..." : "NONE"}`);
        }
        
        return member;
      })
      .filter(user => user.role === "student" || user.role === "librarian");
    
    console.log(`✅ Loaded ${members.length} members`);
    return members;
  } catch (error) {
    console.error("Failed to get members:", error);
    return [];
  }
}

/**
 * Get a single member by ID
 */
export async function getMember(memberId: string): Promise<Member | null> {
  try {
    const memberDoc = await getDoc(doc(db, "users", memberId));
    
    if (!memberDoc.exists()) {
      return null;
    }
    
    const data = memberDoc.data();
    return {
      id: memberDoc.id,
      name: data.name || data.displayName || "Unknown",
      email: data.email,
      role: data.role,
      joined: data.joined?.toDate() || data.createdAt?.toDate() || new Date(),
      totalLoans: data.totalLoans || 0,
      activeLoans: data.activeLoans || 0,
      status: data.status || "active",
    } as Member;
  } catch (error) {
    console.error("Failed to get member:", error);
    return null;
  }
}

/**
 * Add a new member
 */
export async function addMember(
  memberData: Omit<Member, "id" | "joined" | "totalLoans" | "activeLoans" | "status">,
  addedBy: string,
  addedByName: string
): Promise<string> {
  try {
    // Check if member with this email already exists
    const q = query(collection(db, "users"), where("email", "==", memberData.email));
    const existingMembers = await getDocs(q);
    
    if (!existingMembers.empty) {
      throw new Error("A member with this email already exists");
    }

    // Generate new ID
    const memberId = await getNextId("members");

    const newMember = {
      ...memberData,
      joined: serverTimestamp(),
      totalLoans: 0,
      activeLoans: 0,
      status: "active",
    };

    // Use setDoc with generated ID instead of addDoc
    await setDoc(doc(db, "users", memberId), newMember);

    // Log audit event
    await logAuditEvent({
      userId: addedBy,
      userName: addedByName,
      action: "member_added",
      resourceType: "member",
      resourceId: memberId,
      details: {
        name: memberData.name,
        email: memberData.email,
        role: memberData.role,
      },
    });

    return memberId;
  } catch (error: any) {
    throw new Error(error.message || "Failed to add member");
  }
}

/**
 * Update member information
 */
export async function updateMember(
  memberId: string,
  updates: Partial<Omit<Member, "id" | "joined" | "totalLoans" | "activeLoans">>,
  updatedBy: string,
  updatedByName: string
): Promise<void> {
  try {
    const memberRef = doc(db, "users", memberId);
    const memberSnap = await getDoc(memberRef);

    if (!memberSnap.exists()) {
      throw new Error("Member not found");
    }

    await updateDoc(memberRef, updates);

    // Log audit event
    await logAuditEvent({
      userId: updatedBy,
      userName: updatedByName,
      action: "member_updated",
      resourceType: "member",
      resourceId: memberId,
      details: updates,
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to update member");
  }
}

/**
 * Suspend a member
 */
export async function suspendMember(
  memberId: string,
  suspendedBy: string,
  suspendedByName: string
): Promise<void> {
  try {
    const memberRef = doc(db, "users", memberId);
    const memberSnap = await getDoc(memberRef);

    if (!memberSnap.exists()) {
      throw new Error("Member not found");
    }

    await updateDoc(memberRef, {
      status: "suspended",
    });

    // Log audit event
    await logAuditEvent({
      userId: suspendedBy,
      userName: suspendedByName,
      action: "member_suspended",
      resourceType: "member",
      resourceId: memberId,
      details: {
        memberName: memberSnap.data().name || memberSnap.data().displayName,
      },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to suspend member");
  }
}

/**
 * Reinstate a suspended member
 */
export async function reinstateMember(
  memberId: string,
  reinstatedBy: string,
  reinstatedByName: string
): Promise<void> {
  try {
    const memberRef = doc(db, "users", memberId);
    const memberSnap = await getDoc(memberRef);

    if (!memberSnap.exists()) {
      throw new Error("Member not found");
    }

    await updateDoc(memberRef, {
      status: "active",
    });

    // Log audit event
    await logAuditEvent({
      userId: reinstatedBy,
      userName: reinstatedByName,
      action: "member_reinstated",
      resourceType: "member",
      resourceId: memberId,
      details: {
        memberName: memberSnap.data().name || memberSnap.data().displayName,
      },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to reinstate member");
  }
}

/**
 * Delete a member
 */
export async function deleteMember(
  memberId: string,
  deletedBy: string,
  deletedByName: string
): Promise<void> {
  try {
    const memberRef = doc(db, "users", memberId);
    const memberSnap = await getDoc(memberRef);

    if (!memberSnap.exists()) {
      throw new Error("Member not found");
    }

    const memberData = memberSnap.data();

    // Check if member has active loans
    if (memberData.activeLoans > 0) {
      throw new Error("Cannot delete member with active loans");
    }

    await deleteDoc(memberRef);

    // Log audit event
    await logAuditEvent({
      userId: deletedBy,
      userName: deletedByName,
      action: "member_deleted",
      resourceType: "member",
      resourceId: memberId,
      details: {
        name: memberData.name,
        email: memberData.email,
      },
    });
  } catch (error: any) {
    throw new Error(error.message || "Failed to delete member");
  }
}
