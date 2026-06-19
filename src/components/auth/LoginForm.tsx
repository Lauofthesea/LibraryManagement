import { useState } from "react";
import { BookOpen, AlertCircle, Loader2 } from "lucide-react";
import { signIn } from "../../services/authService";
import { User } from "../../types";

interface LoginFormProps {
  onSuccess: (user: User) => void;
  onSessionTimeout: () => void;
}

// Field component
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

const inputCls = "w-full px-3 py-2 rounded border border-border bg-input-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition";

export function LoginForm({ onSuccess, onSessionTimeout }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signIn(email, password, onSessionTimeout);
      onSuccess(result.user);
    } catch (err: any) {
      setError(err.message || "Failed to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center mb-4">
            <BookOpen size={22} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Crimson Pro', serif" }}>Athenaeum</h1>
          <p className="text-sm text-muted-foreground mt-1">Library Management System</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-6 flex flex-col gap-4 shadow-sm">
          <Field label="Email">
            <input
              className={inputCls}
              type="email"
              placeholder="your.email@example.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(""); }}
              autoComplete="username"
              required
            />
          </Field>
          <Field label="Password">
            <input
              className={inputCls}
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => { setPassword(e.target.value); setError(""); }}
              autoComplete="current-password"
              required
            />
          </Field>
          {error && (
            <div className="flex items-start gap-2 p-3 rounded bg-destructive/10 border border-destructive/20">
              <AlertCircle size={14} className="text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive">{error}</p>
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity mt-1 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign In"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
