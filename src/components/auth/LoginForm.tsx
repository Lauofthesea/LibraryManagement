/**
 * LoginForm — ISO 27001 compliant authentication UI
 *
 * Controls implemented in this component:
 *  #2  — Strong password policy (12+ chars shown in requirements)
 *  #4  — MFA: 6-digit OTP step after successful credential check
 *  #5  — HTTPS indicator in form footer
 *  #7  — Generic "Invalid username or password" error (no enumeration)
 *  #8  — Suspicious login notification banner
 *  #12 — Password reset with expiring token flow
 *  #20 — Suspicious login alert shown on sign-in
 */

import { useState } from "react";
import {
  BookOpen,
  AlertCircle,
  Loader2,
  CheckCircle,
  Mail,
  Lock,
  User as UserIcon,
  Shield,
  KeyRound,
  RefreshCw,
  Wifi,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  signIn,
  signUp,
  generateMFACode,
  verifyMFACode,
  enableMFA,
} from "../../services/mockAuthService";
import {
  generatePasswordResetToken,
  redeemPasswordResetToken,
  detectSuspiciousLogin,
} from "../../services/securityService";
import { User, UserRole } from "../../types";
import { validatePassword } from "../../utils/validation";

// ── ISO 27001 #8 — Generic error constant ────────────────────
const GENERIC_AUTH_ERROR = "Invalid username or password";

interface LoginFormProps {
  onSuccess: (user: User) => void;
  onSessionTimeout: () => void;
}

// ── Shared sub-components ─────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

const inputCls =
  "w-full px-3 py-2 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition";

const iconInputCls =
  "w-full pl-9 pr-3 py-2 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition";

// ISO 27001 #2 — Password requirement indicator
function PasswordRequirement({ met, text }: { met: boolean; text: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      {met ? (
        <CheckCircle size={12} className="text-emerald-600 shrink-0" />
      ) : (
        <div className="w-3 h-3 rounded-full border border-muted-foreground/30 shrink-0" />
      )}
      <span className={met ? "text-emerald-700" : "text-muted-foreground"}>{text}</span>
    </div>
  );
}

// Reusable password input with show/hide toggle
function PasswordInput({
  value,
  onChange,
  placeholder = "••••••••••••",
  autoComplete = "current-password",
  hasLeftIcon = true,
  className,
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
  hasLeftIcon?: boolean;
  className?: string;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const base = hasLeftIcon ? iconInputCls : inputCls;
  const extra = className ?? "";
  return (
    <div className="relative">
      {hasLeftIcon && (
        <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      )}
      <input
        className={`${base} pr-9 ${extra}`}
        type={visible ? "text" : "password"}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
}

// ISO 27001 #5 — HTTPS indicator
function HTTPSBadge() {
  const isSecure =
    window.location.protocol === "https:" ||
    window.location.hostname === "localhost";
  return (
    <div
      className={`flex items-center justify-center gap-1.5 text-xs mt-3 ${
        isSecure ? "text-emerald-600" : "text-amber-600"
      }`}
    >
      <Wifi size={11} />
      <span>
        {isSecure
          ? "Secured with HTTPS / TLS"
          : "Warning: connection is not encrypted"}
      </span>
    </div>
  );
}

// ── ISO 27001 #4 — MFA Step ───────────────────────────────────
function MFAStep({
  uid,
  mockCode,
  context,
  onSuccess,
  onCancel,
}: {
  uid: string;
  mockCode: string;
  context: "login" | "signup";
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    await new Promise((r) => setTimeout(r, 400));
    const ok = verifyMFACode(uid, code.trim());
    setLoading(false);
    if (!ok) {
      setError("Invalid or expired verification code");
      return;
    }
    onSuccess();
  };

  return (
    <div className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
      <div className="flex items-center gap-3 pb-1">
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <Shield size={16} className="text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">
            {context === "signup" ? "Verify Your Identity" : "Two-Factor Verification"}
          </p>
          <p className="text-xs text-muted-foreground">ISO 27001 A.9.4.2 — MFA required</p>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {context === "signup"
          ? "Enter the 6-digit code to confirm your account registration."
          : "Enter the 6-digit code to complete sign in."}
      </p>

      {/* Mock: show the OTP so the user can complete the flow */}
      <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-center">
        <p className="text-xs text-blue-700 mb-1">
          Mock mode — in production this is sent to your device
        </p>
        <p className="text-2xl font-mono font-bold text-blue-900 tracking-[0.3em]">
          {mockCode}
        </p>
        <p className="text-xs text-blue-600 mt-1">Valid for 10 minutes · single use</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Verification Code">
          <div className="relative">
            <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              className={iconInputCls + " text-center tracking-[0.4em] font-mono text-lg"}
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              autoComplete="one-time-code"
              autoFocus
              required
            />
          </div>
        </Field>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
            <AlertCircle size={13} className="text-destructive mt-0.5 shrink-0" />
            <p className="text-xs text-destructive">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || code.length !== 6}
          className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? <><Loader2 size={14} className="animate-spin" /> Verifying…</> : "Verify Code"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-muted-foreground hover:text-foreground text-center transition-colors"
        >
          {context === "signup" ? "Cancel registration" : "Cancel and use a different account"}
        </button>
      </form>
    </div>
  );
}

// ── ISO 27001 #12 — Password Reset Flow ──────────────────────
function ForgotPasswordPanel({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState<"request" | "redeem">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [resetToken, setResetToken] = useState(""); // mock: shown in UI
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const pwValidation = validatePassword(newPw);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await new Promise((r) => setTimeout(r, 500));
    const t = generatePasswordResetToken(email);
    setLoading(false);
    if (t) setResetToken(t);
    // ISO 27001 #8 — always show same message regardless of account existence
    setMessage(
      "If an account with that email exists, a reset link has been sent."
    );
    setStep("redeem");
  };

  const handleRedeemReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPw !== confirmPw) { setError("Passwords do not match"); return; }
    if (!pwValidation.valid) { setError(pwValidation.message); return; }
    setLoading(true);
    await new Promise((r) => setTimeout(r, 400));
    const result = redeemPasswordResetToken(token, email, newPw);
    setLoading(false);
    if (!result.success) { setError(result.error ?? "Invalid or expired link"); return; }
    setMessage("Password changed successfully. You can now sign in.");
    onBack();
  };

  return (
    <div className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
      <div className="flex items-center gap-3 pb-1">
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
          <RefreshCw size={16} className="text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">Reset Password</p>
          <p className="text-xs text-muted-foreground">ISO 27001 A.9.4.3 — Expiring token · 15 min</p>
        </div>
      </div>

      {step === "request" ? (
        <form onSubmit={handleRequestReset} className="flex flex-col gap-4">
          <Field label="Your Email">
            <div className="relative">
              <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                className={iconInputCls}
                type="email"
                placeholder="your.email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </Field>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 size={14} className="animate-spin" /> Sending…</> : "Send Reset Link"}
          </button>
          <button type="button" onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground text-center">
            Back to sign in
          </button>
        </form>
      ) : (
        <form onSubmit={handleRedeemReset} className="flex flex-col gap-4">
          {message && (
            <div className="p-3 rounded bg-emerald-50 border border-emerald-200">
              <p className="text-xs text-emerald-800">{message}</p>
            </div>
          )}
          {/* Mock: show token so user can test the flow */}
          {resetToken && (
            <div className="p-3 rounded bg-blue-50 border border-blue-200">
              <p className="text-xs text-blue-700 mb-1">Mock mode — token (expires 15 min):</p>
              <p className="text-xs font-mono text-blue-900 break-all">{resetToken}</p>
            </div>
          )}
          <Field label="Reset Token">
            <input
              className={inputCls + " font-mono text-xs"}
              placeholder="Paste your reset token"
              value={token}
              onChange={(e) => { setToken(e.target.value.trim()); setError(""); }}
              required
            />
          </Field>
          <Field label="New Password">
            <PasswordInput
              value={newPw}
              onChange={(v) => { setNewPw(v); setError(""); }}
              placeholder="New strong password"
              autoComplete="new-password"
              required
            />
            {newPw.length > 0 && (
              <div className="mt-1 flex flex-col gap-0.5">
                <PasswordRequirement met={newPw.length >= 12} text="At least 12 characters" />
                <PasswordRequirement met={/[A-Z]/.test(newPw)} text="One uppercase letter" />
                <PasswordRequirement met={/[a-z]/.test(newPw)} text="One lowercase letter" />
                <PasswordRequirement met={/[0-9]/.test(newPw)} text="One number" />
                <PasswordRequirement met={/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPw)} text="One special character" />
              </div>
            )}
          </Field>
          <Field label="Confirm Password">
            <PasswordInput
              value={confirmPw}
              onChange={(v) => { setConfirmPw(v); setError(""); }}
              placeholder="Repeat new password"
              autoComplete="new-password"
              hasLeftIcon={false}
              required
            />
          </Field>
          {error && (
            <div className="flex items-start gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
              <AlertCircle size={13} className="text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive">{error}</p>
            </div>
          )}
          <button
            type="submit"
            disabled={loading || !pwValidation.valid}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : "Set New Password"}
          </button>
          <button type="button" onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground text-center">
            Back to sign in
          </button>
        </form>
      )}
    </div>
  );
}

// ── Login panel ───────────────────────────────────────────────
function LoginPanel({
  onSuccess,
  onSessionTimeout,
  onSwitchToSignup,
  onForgotPassword,
}: {
  onSuccess: (user: User) => void;
  onSessionTimeout: () => void;
  onSwitchToSignup: () => void;
  onForgotPassword: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // ISO 27001 #8 — single generic error state
  const [error, setError] = useState("");
  // ISO 27001 #20 — suspicious login warning
  const [suspiciousWarning, setSuspiciousWarning] = useState("");
  // ISO 27001 #4 — MFA state
  const [mfaPending, setMfaPending] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [mockOTP, setMockOTP] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuspiciousWarning("");
    setLoading(true);
    try {
      const result = await signIn(email, password, onSessionTimeout);
      setLoading(false);

      // ISO 27001 #20 — check for suspicious login patterns
      const warning = detectSuspiciousLogin(result.user.uid, email);
      if (warning) setSuspiciousWarning(warning);

      // ISO 27001 #4 — MFA is ALWAYS required for all users
      const otp = generateMFACode(result.user.uid);
      setMockOTP(otp);
      setPendingUser(result.user);
      setMfaPending(true);
    } catch (err: any) {
      setLoading(false);
      // ISO 27001 #8 — only swap the bare credential-mismatch message for the
      // generic copy; pass all other errors (lockout, rate-limit, etc.) through
      // verbatim so the user knows what to do.
      const msg: string = err.message ?? "";
      setError(msg === "Invalid email or password" ? GENERIC_AUTH_ERROR : msg);
    }
  };

  if (mfaPending && pendingUser) {
    return (
      <MFAStep
        uid={pendingUser.uid}
        mockCode={mockOTP}
        context="login"
        onSuccess={() => {
          setMfaPending(false);
          onSuccess(pendingUser!);
        }}
        onCancel={() => {
          setMfaPending(false);
          setPendingUser(null);
          setMockOTP("");
        }}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
      {/* ISO 27001 #20 — suspicious login banner */}
      {suspiciousWarning && (
        <div className="flex items-start gap-2 p-3 rounded bg-amber-50 border border-amber-200">
          <AlertCircle size={13} className="text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800">{suspiciousWarning}</p>
        </div>
      )}

      <Field label="Email">
        <input
          className={inputCls}
          type="email"
          placeholder="your.email@example.com"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setError(""); }}
          autoComplete="username"
          required
        />
      </Field>

      <Field label="Password">
        <PasswordInput
          value={password}
          onChange={(v) => { setPassword(v); setError(""); }}
          placeholder="••••••••••••"
          autoComplete="current-password"
          required
        />
      </Field>

      {/* ISO 27001 #8 — generic error */}
      {error && (
        <div className="flex flex-col gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
          <div className="flex items-start gap-2">
            <AlertCircle size={14} className="text-destructive mt-0.5 shrink-0" />
            <p className="text-xs text-destructive">{error}</p>
          </div>
          {/* Dev helper: if account is locked or credentials wrong, offer a reset */}
          {(error.includes("locked") || error === GENERIC_AUTH_ERROR) && (
            <button
              type="button"
              onClick={() => {
                // Clear all mock auth state so the user can start fresh
                ["mock_users","mock_session","iso_failed_logins","iso_lockouts",
                 "iso_audit_log","iso_security_events","iso_sessions",
                 "iso_rate_limits","iso_password_history","iso_reset_tokens",
                 "iso_mfa_challenges","iso_csrf_token"].forEach(k => localStorage.removeItem(k));
                setError("");
                setEmail("");
                setPassword("");
              }}
              className="text-xs text-destructive/70 hover:text-destructive underline text-left"
            >
              Dev mode: clear all stored data and start fresh →
            </button>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {loading ? <><Loader2 size={16} className="animate-spin" />Signing in…</> : "Sign In"}
      </button>

      <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
        <button type="button" onClick={onForgotPassword} className="text-primary hover:underline">
          Forgot password?
        </button>
        <button type="button" onClick={onSwitchToSignup} className="text-primary hover:underline font-medium">
          Create account
        </button>
      </div>
    </form>
  );
}

// ── Terms & Conditions / Privacy Policy modals ───────────────
function LegalModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-card border border-border rounded-xl shadow-2xl w-full max-w-lg z-10 flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h3 className="font-semibold text-foreground" style={{ fontFamily: "'Crimson Pro', serif", fontSize: "1.1rem" }}>
            {title}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5 text-sm text-foreground leading-relaxed flex flex-col gap-4">
          {children}
        </div>
        <div className="px-6 py-4 border-t border-border shrink-0">
          <button
            onClick={onClose}
            className="w-full py-2 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
          >
            I understand
          </button>
        </div>
      </div>
    </div>
  );
}

function TermsModal({ onClose }: { onClose: () => void }) {
  return (
    <LegalModal title="Terms and Conditions" onClose={onClose}>
      <p className="text-xs text-muted-foreground">Last updated: June 19, 2026</p>

      <section>
        <h4 className="font-semibold mb-1">1. Acceptance of Terms</h4>
        <p className="text-sm text-muted-foreground">
          By creating an account on Athenaeum Library Management System, you agree to
          be bound by these Terms and Conditions. If you do not agree, do not register
          or use the system.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">2. User Accounts</h4>
        <p className="text-sm text-muted-foreground">
          You are responsible for maintaining the confidentiality of your login
          credentials. You must notify the library administration immediately if you
          suspect unauthorised use of your account. Each user may hold only one active
          account.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">3. Acceptable Use</h4>
        <p className="text-sm text-muted-foreground">
          You agree to use the system only for lawful library-related activities. You
          must not attempt to gain unauthorised access to other accounts, circumvent
          security controls, or use the system to distribute harmful content.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">4. Borrowing Obligations</h4>
        <p className="text-sm text-muted-foreground">
          You are responsible for all books borrowed under your account. Items must be
          returned by their due date. Repeated failure to return items on time may
          result in account suspension.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">5. Security Compliance</h4>
        <p className="text-sm text-muted-foreground">
          This system is managed in accordance with ISO/IEC 27001:2022 information
          security standards. All user activity is logged and monitored. You consent
          to this monitoring by using the system.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">6. Account Termination</h4>
        <p className="text-sm text-muted-foreground">
          The library reserves the right to suspend or terminate accounts that violate
          these terms or exhibit suspicious activity, as determined by system
          administrators.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">7. Changes to Terms</h4>
        <p className="text-sm text-muted-foreground">
          These terms may be updated periodically. Continued use of the system after
          changes constitutes acceptance of the revised terms.
        </p>
      </section>
    </LegalModal>
  );
}

function PrivacyModal({ onClose }: { onClose: () => void }) {
  return (
    <LegalModal title="Privacy Policy" onClose={onClose}>
      <p className="text-xs text-muted-foreground">Last updated: June 19, 2026</p>

      <section>
        <h4 className="font-semibold mb-1">1. Information We Collect</h4>
        <p className="text-sm text-muted-foreground">
          We collect the following personal data when you register: full name, email
          address, and role. We also record activity logs including login timestamps,
          borrowing history, and security events as required by ISO 27001 A.12.4.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">2. How We Use Your Information</h4>
        <p className="text-sm text-muted-foreground">
          Your personal data is used solely to operate the library management system —
          managing your account, processing book loans, and ensuring system security.
          We do not sell or share your data with third parties.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">3. Data Storage & Security</h4>
        <p className="text-sm text-muted-foreground">
          All data is stored securely in compliance with ISO/IEC 27001:2022. Passwords
          are hashed using industry-standard algorithms (bcrypt / Argon2). Access to
          personal data is restricted by role-based access controls.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">4. Data Retention</h4>
        <p className="text-sm text-muted-foreground">
          Member records are retained for 2 years after account closure. Borrowing
          records are retained for 5 years for compliance purposes. Audit logs are
          retained for 1 year. Security incident logs are retained for 2 years.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">5. Your Rights</h4>
        <p className="text-sm text-muted-foreground">
          You have the right to access, correct, or request deletion of your personal
          data. You may export your personal data at any time from the Security &amp;
          Compliance dashboard (ISO 27001 A.18.1.3 / GDPR Art. 15).
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">6. Cookies & Session Data</h4>
        <p className="text-sm text-muted-foreground">
          We use session identifiers to maintain your login state. Sessions expire
          after 30 minutes of inactivity. No third-party tracking cookies are used.
        </p>
      </section>

      <section>
        <h4 className="font-semibold mb-1">7. Contact</h4>
        <p className="text-sm text-muted-foreground">
          For any privacy-related concerns, contact the library system administrator.
        </p>
      </section>
    </LegalModal>
  );
}

// ── Sign-up panel ─────────────────────────────────────────────
function SignupPanel({
  onSuccess,
  onSwitchToLogin,
}: {
  onSuccess: (user: User) => void;
  onSwitchToLogin: () => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  // ISO 27001 #4 — MFA enrollment state for signup
  const [mfaPending, setMfaPending] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [mockOTP, setMockOTP] = useState("");

  const pwValidation = validatePassword(password);
  const showHints = password.length > 0;
  const passwordsMatch = password === confirmPassword;
  const confirmTouched = confirmPassword.length > 0;

  const canSubmit =
    pwValidation.valid &&
    passwordsMatch &&
    confirmTouched &&
    agreedToTerms &&
    !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!pwValidation.valid) { setError(pwValidation.message); return; }
    if (!passwordsMatch) { setError("Passwords do not match"); return; }
    if (!agreedToTerms) { setError("You must accept the Terms and Conditions to continue"); return; }
    setLoading(true);
    try {
      const user = await signUp(email, password, displayName, role);
      const otp = generateMFACode(user.uid);
      setMockOTP(otp);
      setPendingUser(user);
      setMfaPending(true);
    } catch (err: any) {
      setError(err.message || "Failed to create account");
    } finally {
      setLoading(false);
    }
  };

  if (mfaPending && pendingUser) {
    return (
      <MFAStep
        uid={pendingUser.uid}
        mockCode={mockOTP}
        context="signup"
        onSuccess={() => {
          enableMFA(pendingUser.uid);
          setMfaPending(false);
          onSuccess({ ...pendingUser, mfaEnabled: true });
        }}
        onCancel={() => {
          setMfaPending(false);
          setPendingUser(null);
          setMockOTP("");
          setDisplayName("");
          setEmail("");
          setPassword("");
          setConfirmPassword("");
        }}
      />
    );
  }

  return (
    <>
      {showTerms && <TermsModal onClose={() => setShowTerms(false)} />}
      {showPrivacy && <PrivacyModal onClose={() => setShowPrivacy(false)} />}

      <form
        onSubmit={handleSubmit}
        className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm"
      >
        <Field label="Full Name">
          <div className="relative">
            <UserIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input className={iconInputCls} type="text" placeholder="Jane Doe" value={displayName}
              onChange={(e) => { setDisplayName(e.target.value); setError(""); }} required />
          </div>
        </Field>

        <Field label="Email">
          <div className="relative">
            <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input className={iconInputCls} type="email" placeholder="your.email@example.com" value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }} autoComplete="username" required />
          </div>
        </Field>

        {/* ISO 27001 #2 — Password (12-char minimum) */}
        <Field label="Password">
          <PasswordInput
            value={password}
            onChange={(v) => { setPassword(v); setError(""); }}
            placeholder="At least 12 characters"
            autoComplete="new-password"
            required
          />
          {showHints && (
            <div className="mt-2 flex flex-col gap-1">
              <PasswordRequirement met={password.length >= 12} text="At least 12 characters" />
              <PasswordRequirement met={/[A-Z]/.test(password)} text="One uppercase letter" />
              <PasswordRequirement met={/[a-z]/.test(password)} text="One lowercase letter" />
              <PasswordRequirement met={/[0-9]/.test(password)} text="One number" />
              <PasswordRequirement met={/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)} text="One special character" />
            </div>
          )}
        </Field>

        {/* Confirm password */}
        <Field label="Confirm Password">
          <PasswordInput
            value={confirmPassword}
            onChange={(v) => { setConfirmPassword(v); setError(""); }}
            placeholder="Repeat your password"
            autoComplete="new-password"
            hasLeftIcon={false}
            className={
              confirmTouched
                ? passwordsMatch
                  ? "border-emerald-400 focus:border-emerald-500"
                  : "border-destructive/60 focus:border-destructive"
                : ""
            }
            required
          />
          {confirmTouched && (
            <div className="flex items-center gap-1.5 mt-1 text-xs">
              {passwordsMatch ? (
                <><CheckCircle size={11} className="text-emerald-600" /><span className="text-emerald-700">Passwords match</span></>
              ) : (
                <><AlertCircle size={11} className="text-destructive" /><span className="text-destructive">Passwords do not match</span></>
              )}
            </div>
          )}
        </Field>

        <Field label="Role">
          <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="student">Student</option>
            <option value="librarian">Librarian</option>
          </select>
        </Field>

        {/* Terms & Conditions + Privacy Policy checkbox */}
        <div className="flex items-start gap-3">
          <input
            id="agree-terms"
            type="checkbox"
            checked={agreedToTerms}
            onChange={(e) => { setAgreedToTerms(e.target.checked); setError(""); }}
            className="mt-0.5 w-4 h-4 rounded border-border accent-primary shrink-0 cursor-pointer"
          />
          <label htmlFor="agree-terms" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
            I have read and agree to the{" "}
            <button
              type="button"
              onClick={() => setShowTerms(true)}
              className="text-primary hover:underline font-medium"
            >
              Terms and Conditions
            </button>
            {" "}and{" "}
            <button
              type="button"
              onClick={() => setShowPrivacy(true)}
              className="text-primary hover:underline font-medium"
            >
              Privacy Policy
            </button>
          </label>
        </div>

        {/* MFA notice */}
        <div className="flex items-start gap-2 p-3 rounded bg-blue-50 border border-blue-200">
          <Shield size={13} className="text-blue-600 mt-0.5 shrink-0" />
          <p className="text-xs text-blue-700">
            A verification code will be required after registration (ISO 27001 A.9.4.2 — MFA).
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
            <AlertCircle size={14} className="text-destructive mt-0.5 shrink-0" />
            <p className="text-xs text-destructive">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading
            ? <><Loader2 size={16} className="animate-spin" />Creating account…</>
            : "Create Account"}
        </button>

        <p className="text-center text-xs text-muted-foreground pt-1">
          Already have an account?{" "}
          <button type="button" onClick={onSwitchToLogin} className="text-primary hover:underline font-medium">
            Sign in
          </button>
        </p>
      </form>
    </>
  );
}

// ── Main export ───────────────────────────────────────────────
export function LoginForm({ onSuccess, onSessionTimeout }: LoginFormProps) {
  const [view, setView] = useState<"login" | "signup" | "forgot">("login");

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-sm"
        style={{ maxHeight: "100dvh", overflowY: "auto" }}
      >
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center mb-4">
            <BookOpen size={22} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>
            Athenaeum
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Library Management System</p>
        </div>

        {/* Tab switcher — only on login/signup */}
        {view !== "forgot" && (
          <div className="flex rounded-lg border border-border bg-secondary/40 p-1 mb-4">
            <button type="button" onClick={() => setView("login")}
              className={`flex-1 py-1.5 text-sm rounded-md font-medium transition-colors ${view === "login" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              Sign In
            </button>
            <button type="button" onClick={() => setView("signup")}
              className={`flex-1 py-1.5 text-sm rounded-md font-medium transition-colors ${view === "signup" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              Create Account
            </button>
          </div>
        )}

        {view === "login" && (
          <LoginPanel
            onSuccess={onSuccess}
            onSessionTimeout={onSessionTimeout}
            onSwitchToSignup={() => setView("signup")}
            onForgotPassword={() => setView("forgot")}
          />
        )}
        {view === "signup" && (
          <SignupPanel onSuccess={onSuccess} onSwitchToLogin={() => setView("login")} />
        )}
        {view === "forgot" && (
          <ForgotPasswordPanel onBack={() => setView("login")} />
        )}

        {/* ISO 27001 #5 — HTTPS indicator */}
        <HTTPSBadge />
      </div>
    </div>
  );
}
