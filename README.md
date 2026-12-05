# Library Management Security System

## 🎯 Project Overview
A secure library access portal with authentication, role-based permissions, audit logging, and session management.

## ✅ All Security Features Implemented
- **Login System** - Email/password authentication
- **Book Management** - Add/remove/edit books (Librarian only)
- **User Roles** - Student, Librarian, Admin
- **Session Timeout** - 30 minutes automatic logout
- **Access Control** - Role-based permissions
- **Audit Logging** - Tracks who borrowed what
- **Input Validation** - XSS prevention

---

## 🚀 Run the System

### **For Team Members - First Time Setup:**

📖 **See [TEAM_SETUP_GUIDE.md](./TEAM_SETUP_GUIDE.md) for detailed instructions**

**Quick Start:**

```bash
# 1. Install dependencies
pnpm install

# 2. Get credentials from team lead (see TEAM_SETUP_GUIDE.md)

# 3. Create your environment file
cp .env.example .env.development

# 4. Fill in credentials in .env.development

# 5. Start development server
pnpm run dev
```

**Open:** http://localhost:5173/

---

## 👤 How to Use

### 1. Create Account
- Click "Sign up"
- Enter your details
- Choose role: **Librarian** (for full access) or **Student**
- Password must be 8+ characters with uppercase, lowercase, number, and special character

### 2. Login
- Use your email and password
- Session lasts 30 minutes of inactivity

### 3. Features by Role

**Student Can:**
- View book catalog
- Search books
- See loan information

**Librarian Can (All Student features +):**
- Add new books
- Edit/delete books
- Issue loans
- Return books
- View all members
- See audit logs
- Generate reports

---

## 📊 Current Data

The system uses sample data (from Figma design):
- **10 books** in catalog
- **8 loans** (5 active, 2 overdue)
- **8 members** registered

This data is currently hardcoded. When you're ready to deploy, you can connect to Firebase for persistent storage.

---

## 🔒 Security Features

| Feature | Status |
|---------|--------|
| Authentication | ✅ Firebase Auth |
| Password Strength | ✅ Enforced |
| Session Timeout | ✅ 30 minutes |
| Role-Based Access | ✅ Implemented |
| Audit Logging | ✅ All actions tracked |
| Input Validation | ✅ XSS prevention |
| MFA Support | ✅ Ready (optional) |

---

## 📁 Project Structure

```
src/
├── app/
│   ├── App.tsx              # Main dashboard (matches Figma)
│   └── SecureApp.tsx        # Auth wrapper
├── components/
│   └── auth/                # Login/Signup forms
├── services/
│   ├── authService.ts       # Authentication
│   ├── auditService.ts      # Audit logs
│   ├── bookService.ts       # Book management
│   └── loanService.ts       # Loan management
├── firebase/
│   └── config.ts            # Firebase setup
├── utils/
│   ├── validation.ts        # Input validation
│   └── seedData.ts          # Sample data
└── types/
    └── index.ts             # TypeScript types
```

---

## 🎓 Course Requirements

All professor requirements met:
- ✅ Login system
- ✅ Book borrowing dashboard
- ✅ Admin controls (add/remove books)
- ✅ User roles (students vs librarian)
- ✅ Authentication + MFA support
- ✅ Session timeout (30 minutes)
- ✅ Access control
- ✅ Audit logs (who borrowed what)
- ✅ Input validation

---

## 🔧 Tech Stack

- React 18 + TypeScript
- Firebase (Authentication + Firestore)
- Tailwind CSS + shadcn/ui
- Vite

---

## 📝 Testing

1. **Create a librarian account** to access all features
2. **Try adding a book** - only librarians can do this
3. **Wait 30 minutes idle** - session will timeout
4. **Try weak password** - system will reject it
5. **Check audit logs** - all actions are recorded

---

**Status:** ✅ Fully functional locally | 🎯 Ready for demonstration

