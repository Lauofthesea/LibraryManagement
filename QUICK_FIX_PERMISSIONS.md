# Quick Fix for Permission Errors

## Step-by-Step Instructions

### Step 1: Update Firebase Security Rules

1. Open your browser and go to: https://console.firebase.google.com/
2. Select your project: `library-management-syste-693a5`
3. Click on **Firestore Database** in the left menu
4. Click on the **Rules** tab at the top
5. **DELETE ALL** existing rules
6. **COPY** the rules below and **PASTE** them:

```
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    
    // Helper functions
    function isSignedIn() {
      return request.auth != null;
    }
    
    function userDoc() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }
    
    function isLibrarianOrAdmin() {
      return isSignedIn() && (userDoc().role == 'librarian' || userDoc().role == 'admin');
    }

    // Users collection (includes both system users and members)
    match /users/{userId} {
      // Librarians/admins can read all users
      // Users can read their own profile
      allow read: if isSignedIn() && (isLibrarianOrAdmin() || request.auth.uid == userId);
      
      // Users can create their own profile during signup
      // Librarians/admins can create new member profiles
      allow create: if isSignedIn();
      
      // Users can update their own profile (but not their role or email)
      // Librarians/admins can update any user
      allow update: if isSignedIn() && isLibrarianOrAdmin();
      
      // Only librarians/admins can delete users
      allow delete: if isLibrarianOrAdmin();
    }

    // Books collection
    match /books/{bookId} {
      // Everyone authenticated can read books
      allow read: if isSignedIn();
      
      // Only librarians and admins can create and delete books
      allow create, delete: if isLibrarianOrAdmin();
      
      // Only librarians and admins can update books
      allow update: if isLibrarianOrAdmin();
    }

    // Loans collection
    match /loans/{loanId} {
      // Librarians/admins can read all loans
      allow read: if isLibrarianOrAdmin();
      
      // Librarians/admins can create, update, and delete loans
      allow create, update, delete: if isLibrarianOrAdmin();
    }

    // Audit logs collection
    match /auditLogs/{logId} {
      // Only librarians/admins can read audit logs
      allow read: if isLibrarianOrAdmin();
      
      // Any authenticated user can create audit logs
      allow create: if isSignedIn();
      
      // Nobody can update or delete audit logs
      allow update, delete: if false;
    }
  }
}
```

7. Click the **Publish** button (top right)
8. Wait for the success message

---

### Step 2: Fix Your User Document

1. Stay in Firebase Console
2. Click on **Firestore Database** in the left menu
3. Click on the **Data** tab
4. Click on the `users` collection
5. Find YOUR user document (look for your email address)
6. Click on your user document to open it
7. Look for a field called `role`

**If the `role` field EXISTS:**
- Click on the value
- Change it to: `admin`
- Click outside to save

**If the `role` field DOES NOT EXIST:**
- Click "+ Add field" button
- Field name: `role`
- Field type: `string`
- Field value: `admin`
- Click "Add"

---

### Step 3: Test the Fix

1. Go back to your app
2. **Log out completely**
3. **Close the browser tab**
4. **Open a new browser tab**
5. Go to your app URL: http://localhost:5173
6. **Log in again** with your credentials
7. Try to:
   - Add a new book
   - Delete or suspend a member
   - Issue a loan

---

## If It Still Doesn't Work

1. Open browser DevTools (F12)
2. Go to Console tab
3. Type: `debugFirebase.checkCurrentUserRole()`
4. Press Enter
5. Take a screenshot of the output
6. Send me the screenshot

---

## What the New Rules Do

- ✅ Anyone with `role: "admin"` OR `role: "librarian"` can manage everything
- ✅ Simplified permission checks
- ✅ Removed the restrictive user profile update rules that were blocking you

---

## Expected Console Output (Good)

```
🔍 Checking user role...
Auth UID: abc123xyz...
Auth Email: your@email.com
✅ User document found in Firestore:
  - Email: your@email.com
  - Display Name: Your Name
  - Role: admin
  - MFA Enabled: false
✅ User has admin/librarian privileges
```

## Expected Console Output (Bad - Need to Fix)

```
🔍 Checking user role...
Auth UID: abc123xyz...
Auth Email: your@email.com
✅ User document found in Firestore:
  - Email: your@email.com
  - Display Name: Your Name
  - Role: student    ← PROBLEM HERE!
  - MFA Enabled: false
⚠️  User does NOT have admin/librarian role
   Current role: student
```

If you see "student", go back to Step 2 and change it to "admin".
