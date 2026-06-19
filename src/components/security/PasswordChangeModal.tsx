/**
 * ISO 27001 A.9.4.3 — Password Change Modal
 * Shown when:
 *  - User's password has expired (maxAgeDays exceeded)
 *  - mustChangePassword flag is set
 *  - User voluntarily changes password from account settings
 */

import { useState } from "react";
import { Lock, CheckCircle, AlertCircle, Loader2, X, Eye, EyeOff } from "lucide-react";
import { changePassword } from "../../services/mockAuthService";
import { validatePassword } from "../../utils/validation";
import { PASSWORD_POLICY } from "../../types";
import type { User } from "../../types";

interface Props {
  user: User;
  forced?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

// ── Requirement indicator ─────────────────────────────────────
function Req({ met, text }: { met: boolean; text: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      {met ? (
        <CheckCircle size={11} className="text-emerald-600 shrink-0" />
      ) : (
        <div className="w-3 h-3 rounded-full border border-muted-foreground/30 shrink-0" />
      )}
      <span className={met ? "text-emerald-700" : "text-muted-foreground"}>{text}</span>
    </div>
  );
}

// ── Password field with eye toggle ────────────────────────────
function PwField({
  label,
  value,
  onChange,
  autoComplete,
  placeholder = "••••••••••••",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  const cls =
    "w-full px-3 py-2 pr-9 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition";
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          className={cls}
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required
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
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────
export function PasswordChangeModal({ user, forced = false, onClose, onSuccess }: Props) {
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const pwValidation = validatePassword(newPw);
  const showHints = newPw.length > 0;
  const matches = newPw === confirmPw;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!pwValidation.valid) { setError(pwValidation.message); return; }
    if (!matches) { setError("Passwords do not match"); return; }
    if (newPw === currentPw) { setError("New password must differ from current password"); return; }

    setLoading(true);
    try {
      await changePassword(user.uid, currentPw, newPw, user.displayName);
      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to change password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={forced ? undefined : onClose} />
      <div className="relative bg-card border border-border rounded-xl shadow-2xl w-full max-w-md z-10">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
              <Lock size={16} className="text-primary" />
            </div>
            <div>
              <h3
                className="font-semibold text-foreground"
                style={{ fontFamily: "'Crimson Pro', serif", fontSize: "1.1rem" }}
              >
                {forced ? "Password Expired" : "Change Password"}
              </h3>
              <p className="text-xs text-muted-foreground">ISO 27001 A.9.4.3</p>
            </div>
          </div>
          {!forced && (
            <button
              onClick={onClose}
              className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="px-6 py-5">
          {forced && (
            <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200 mb-4">
              <AlertCircle size={14} className="text-amber-600 mt-0.5 shrink-0" />
              <p className="text-xs text-amber-800">
                Your password has expired (maximum age: {PASSWORD_POLICY.maxAgeDays} days).
                You must set a new password to continue.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Current password */}
            <PwField
              label="Current Password"
              value={currentPw}
              onChange={(v) => { setCurrentPw(v); setError(""); }}
              autoComplete="current-password"
            />

            {/* New password + requirements */}
            <div className="flex flex-col gap-1.5">
              <PwField
                label="New Password"
                value={newPw}
                onChange={(v) => { setNewPw(v); setError(""); }}
                autoComplete="new-password"
                placeholder="At least 12 characters"
              />
              {showHints && (
                <div className="flex flex-col gap-1 pt-1">
                  <Req met={newPw.length >= 12} text="At least 12 characters" />
                  <Req met={/[A-Z]/.test(newPw)} text="One uppercase letter" />
                  <Req met={/[a-z]/.test(newPw)} text="One lowercase letter" />
                  <Req met={/[0-9]/.test(newPw)} text="One number" />
                  <Req met={/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPw)} text="One special character" />
                  <Req met={newPw !== currentPw} text="Different from current password" />
                </div>
              )}
            </div>

            {/* Confirm new password */}
            <div className="flex flex-col gap-1.5">
              <PwField
                label="Confirm New Password"
                value={confirmPw}
                onChange={(v) => { setConfirmPw(v); setError(""); }}
                autoComplete="new-password"
              />
              {confirmPw.length > 0 && (
                <div className="flex items-center gap-2 text-xs mt-0.5">
                  {matches ? (
                    <><CheckCircle size={11} className="text-emerald-600" /><span className="text-emerald-700">Passwords match</span></>
                  ) : (
                    <><AlertCircle size={11} className="text-red-600" /><span className="text-red-600">Passwords do not match</span></>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
                <AlertCircle size={13} className="text-destructive mt-0.5 shrink-0" />
                <p className="text-xs text-destructive">{error}</p>
              </div>
            )}

            <div className="flex gap-3 pt-1">
              {!forced && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 px-4 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={loading || !pwValidation.valid || !matches}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading
                  ? <><Loader2 size={14} className="animate-spin" /> Changing...</>
                  : "Change Password"
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
