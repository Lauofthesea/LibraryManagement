# Firebase Setup Guide

## Issues Found and Solutions

### Issue 1: Available Count Showing 0
**Problem**: Books added with 22 copies show 0 available instead of 22.

**Root Cause**: The book data in Firebase might not have the `available` field set correctly, or there's a mismatch between what's stored and what's displayed.

**Solution Steps**:
1. Open Firebase Console → Firestore Database
2. Find your test book document (the one showing 0 available)
3. Check if the `available` field exists and has the correct value
4. If it's missing or incorrect, manually edit it to match the `copies` field
5. Or delete the test book and add it again through the app

**Prevention**: The code now correctly sets `available` equal to `copies` when adding a new book (line 128 in App.tsx).

---

### Issue 2: Permission Denied for Delete/Suspend Members
**Problem**: Getting "Missing or insufficient permissions" even when logged in as admin/librarian.

**Root Cause**: Your current Firebase security rules don't allow admin/librarian users to manage members in the `users` collection.

**Solution Steps**:

#### Step 1: Update Firebase Security Rules
1. Go to Firebase Console → Firestore Database → Rules tab
2. Copy the contents of `firestore.rules` file (created in your project root)
3. Paste it into the Firebase Console rules editor
4. Click "Publish"

The new rules include:
- Support for both `admin` and `librarian` roles
- Permission for admins/librarians to read, create, update, and delete users
- Members are stored in the `users` collection (as your code currently does)

#### Step 2: Verify Your User Document Has Admin Role
1. Go to Firebase Console → Firestore Database
2. Click on the `users` collection
3. Find your user document (should match your email)
4. Verify it has a field `role` set to `"admin"` or `"librarian"`

**Example user document structure**:
```json
{
  "email": "admin@library.edu",
  "displayName": "Admin User",
  "role": "admin",  // ← THIS MUST BE SET!
  "mfaEnabled": false,
  "createdAt": "2024-01-01T00:00:00Z",
  "lastLogin": "2024-01-01T00:00:00Z"
}
```

#### Step 3: If Role Field is Missing
If your user document doesn't have the role field, add it:
1. Click on your user document in Firestore
2. Click "Add field"
3. Field name: `role`
4. Field type: `string`
5. Field value: `admin` (or `librarian`)
6. Click "Save"

---

## Testing After Setup

1. **Log out** from the app
2. **Log back in** (this ensures the new role is loaded)
3. Try adding a new book with multiple copies
4. Verify the "Available" count matches the "Copies" count
5. Try suspending or deleting a member
6. Verify no permission errors

---

## Security Rules Summary

The updated rules provide:
- ✅ Admin and librarian roles have full access to manage users/members
- ✅ Admin and librarian roles can manage books
- ✅ Admin and librarian roles can manage loans
- ✅ Students can only read their own data
- ✅ All authenticated users can create audit logs
- ✅ Only admins/librarians can read audit logs

---

## Quick Debug Checklist

If you're still having issues:

1. **Check browser console** for specific error messages
2. **Verify in Firestore** that your user document has `role: "admin"` or `role: "librarian"`
3. **Check Firebase Rules** are published (Rules tab should show the updated rules)
4. **Try refreshing the page** after updating rules
5. **Check the book document** in Firestore to see the actual `available` value
6. **Clear browser cache** if changes aren't taking effect

---

## Contact Points

If issues persist, check:
1. Firebase Console → Firestore → Data tab (verify structure)
2. Firebase Console → Firestore → Rules tab (verify rules are published)
3. Browser DevTools → Console tab (check for JavaScript errors)
4. Browser DevTools → Network tab (check for failed Firebase requests)
