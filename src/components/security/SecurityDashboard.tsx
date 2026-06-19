/**
 * ISO 27001 Security Dashboard
 * Visible to librarians and admins only.
 *
 * Covers:
 *  A.12.4  — Event logging viewer
 *  A.16.1  — Security incident management
 *  A.12.6  — Security posture / vulnerability check
 *  A.9.1.2 — RBAC matrix viewer
 *  A.18.1  — Data retention policies
 *  A.9.4.3 — Password policy display
 */

import { useState, useEffect } from "react";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Clock,
  Users,
  Lock,
  FileText,
  Download,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Eye,
  Database,
  Activity,
} from "lucide-react";
import {
  getAuditLogs,
  getSecurityEvents,
  resolveSecurityEvent,
  runSecurityPostureCheck,
  getSecuritySummary,
  exportUserData,
  ACCESS_CONTROL_MATRIX,
  DATA_RETENTION_POLICIES,
  checkRateLimit,
  logAuditEvent,
} from "../../services/securityService";
import { AuditLog, SecurityEvent, PASSWORD_POLICY } from "../../types";
import type { User } from "../../types";

interface Props {
  currentUser: User;
}

// ── Helpers ───────────────────────────────────────────────────

function severityBadge(severity: string) {
  const map: Record<string, string> = {
    pass: "bg-emerald-100 text-emerald-800",
    info: "bg-blue-100 text-blue-800",
    warning: "bg-amber-100 text-amber-800",
    critical: "bg-red-100 text-red-800",
    success: "bg-emerald-100 text-emerald-800",
    failure: "bg-red-100 text-red-800",
  };
  return map[severity] ?? "bg-stone-100 text-stone-700";
}

function SeverityIcon({ s }: { s: string }) {
  if (s === "pass" || s === "success")
    return <CheckCircle2 size={13} className="text-emerald-600" />;
  if (s === "critical" || s === "failure")
    return <XCircle size={13} className="text-red-600" />;
  if (s === "warning")
    return <AlertTriangle size={13} className="text-amber-600" />;
  return <Info size={13} className="text-blue-600" />;
}

function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  control,
}: {
  icon: React.ElementType;
  title: string;
  subtitle?: string;
  control: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <Icon size={16} className="text-primary" />
        </div>
        <div>
          <h3
            className="text-base font-semibold text-foreground"
            style={{ fontFamily: "'Crimson Pro', serif" }}
          >
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      <span className="text-xs font-mono text-muted-foreground bg-secondary px-2 py-0.5 rounded shrink-0">
        {control}
      </span>
    </div>
  );
}

// ── Security Posture Panel ────────────────────────────────────

function PosturePanel() {
  const results = runSecurityPostureCheck();
  const passing = results.filter((r) => r.severity === "pass").length;

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <SectionHeader
        icon={ShieldCheck}
        title="Security Posture Check"
        subtitle={`${passing}/${results.length} controls passing`}
        control="A.12.6"
      />
      <div className="flex flex-col gap-2">
        {results.map((r) => (
          <div
            key={r.id}
            className="flex items-start gap-3 p-3 rounded-lg border border-border bg-secondary/30"
          >
            <SeverityIcon s={r.severity} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground">
                  {r.id}
                </span>
                <span className="text-xs text-muted-foreground">{r.control}</span>
              </div>
              <p className="text-sm text-foreground mt-0.5">{r.finding}</p>
            </div>
            <span
              className={`text-xs font-mono px-2 py-0.5 rounded shrink-0 ${severityBadge(r.severity)}`}
            >
              {r.severity}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Audit Log Viewer ─────────────────────────────────────────

function AuditLogPanel({ currentUser }: { currentUser: User }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    setLogs(getAuditLogs());
  }, []);

  const filtered =
    filter === "all" ? logs : logs.filter((l) => l.resourceType === filter);

  const handleExport = () => {
    if (!checkRateLimit("export", currentUser.uid)) {
      alert("Export rate limit reached. Please wait before exporting again.");
      return;
    }
    const csv = [
      ["Timestamp", "User", "Action", "Resource", "Outcome", "Severity", "Details"],
      ...filtered.map((l) => [
        l.timestamp.toISOString(),
        l.userName,
        l.action,
        l.resourceType,
        l.outcome ?? "",
        l.severity ?? "",
        JSON.stringify(l.details),
      ]),
    ]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit_log_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    logAuditEvent({
      userId: currentUser.uid,
      userName: currentUser.displayName,
      action: "audit_log_exported",
      resourceType: "system",
      details: { count: filtered.length, filter },
      severity: "info",
      outcome: "success",
    });

    setLogs(getAuditLogs());
  };

  const filters = ["all", "auth", "book", "loan", "member", "security", "system"];

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <SectionHeader
        icon={FileText}
        title="Audit Log"
        subtitle={`${logs.length} events recorded`}
        control="A.12.4.1"
      />

      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-2.5 py-1 rounded text-xs font-mono uppercase tracking-wide transition-colors ${
              filter === f
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:bg-secondary/80"
            }`}
          >
            {f}
          </button>
        ))}
        <button
          onClick={handleExport}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded border border-border text-xs text-foreground hover:bg-secondary transition-colors"
        >
          <Download size={12} /> Export CSV
        </button>
      </div>

      <div className="flex flex-col gap-1 max-h-80 overflow-y-auto [&::-webkit-scrollbar]:hidden">
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            No audit events found.
          </p>
        ) : (
          filtered.slice(0, 100).map((log) => (
            <div key={log.id} className="border border-border rounded-lg overflow-hidden">
              <button
                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-secondary/40 transition-colors text-left"
                onClick={() => setExpanded(expanded === log.id ? null : log.id)}
              >
                <SeverityIcon s={log.outcome ?? "info"} />
                <span className="text-xs font-mono text-muted-foreground w-36 shrink-0">
                  {log.timestamp.toLocaleTimeString()}
                </span>
                <span className="text-xs font-medium text-foreground flex-1 truncate">
                  {log.action}
                </span>
                <span
                  className={`text-xs font-mono px-2 py-0.5 rounded ${severityBadge(log.resourceType)}`}
                >
                  {log.resourceType}
                </span>
                <span className="text-muted-foreground">
                  {expanded === log.id ? (
                    <ChevronUp size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </span>
              </button>
              {expanded === log.id && (
                <div className="px-3 pb-3 bg-secondary/20 border-t border-border">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1 mt-2 text-xs">
                    <div>
                      <span className="font-mono text-muted-foreground">User: </span>
                      <span className="text-foreground">{log.userName}</span>
                    </div>
                    <div>
                      <span className="font-mono text-muted-foreground">Severity: </span>
                      <span className={`font-mono px-1.5 py-0.5 rounded ${severityBadge(log.severity ?? "info")}`}>
                        {log.severity ?? "info"}
                      </span>
                    </div>
                    <div>
                      <span className="font-mono text-muted-foreground">Resource ID: </span>
                      <span className="text-foreground font-mono">{log.resourceId ?? "—"}</span>
                    </div>
                    <div>
                      <span className="font-mono text-muted-foreground">Session: </span>
                      <span className="text-foreground font-mono truncate">{log.sessionId?.slice(0, 12) ?? "—"}</span>
                    </div>
                    <div className="col-span-2 mt-1">
                      <span className="font-mono text-muted-foreground">Details: </span>
                      <span className="text-foreground font-mono">
                        {JSON.stringify(log.details)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ── Security Incidents Panel ──────────────────────────────────

function IncidentsPanel() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    setEvents(getSecurityEvents());
  }, []);

  const filtered = showResolved ? events : events.filter((e) => !e.resolved);

  const handleResolve = (id: string) => {
    resolveSecurityEvent(id);
    setEvents(getSecurityEvents());
  };

  const typeIcon: Record<string, React.ElementType> = {
    failed_login: Lock,
    account_locked: ShieldAlert,
    suspicious_activity: AlertTriangle,
    password_changed: Lock,
    session_expired: Clock,
    unauthorized_access: ShieldAlert,
    data_export: Download,
  };

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <SectionHeader
        icon={ShieldAlert}
        title="Security Incidents"
        subtitle={`${filtered.length} ${showResolved ? "total" : "open"} incidents`}
        control="A.16.1"
      />
      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={() => setShowResolved(!showResolved)}
          className={`px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wide transition-colors ${
            showResolved
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground"
          }`}
        >
          {showResolved ? "Showing All" : "Open Only"}
        </button>
      </div>

      <div className="flex flex-col gap-2 max-h-72 overflow-y-auto [&::-webkit-scrollbar]:hidden">
        {filtered.length === 0 ? (
          <div className="flex items-center gap-2 p-4 rounded-lg bg-emerald-50 border border-emerald-200">
            <CheckCircle2 size={16} className="text-emerald-600" />
            <p className="text-sm text-emerald-700">No open security incidents.</p>
          </div>
        ) : (
          filtered.map((event) => {
            const Icon = typeIcon[event.type] ?? ShieldAlert;
            return (
              <div
                key={event.id}
                className={`flex items-start gap-3 p-3 rounded-lg border ${
                  event.resolved
                    ? "border-border bg-secondary/20 opacity-60"
                    : "border-amber-200 bg-amber-50/50"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    event.resolved ? "bg-secondary" : "bg-amber-100"
                  }`}
                >
                  <Icon
                    size={14}
                    className={event.resolved ? "text-muted-foreground" : "text-amber-700"}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-muted-foreground">
                      {event.type.replace(/_/g, " ")}
                    </span>
                    {event.resolved && (
                      <span className="text-xs font-mono text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded">
                        resolved
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-foreground mt-0.5">{event.details}</p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">
                    {event.email ?? event.userId ?? "—"} ·{" "}
                    {event.timestamp.toLocaleString()}
                  </p>
                </div>
                {!event.resolved && (
                  <button
                    onClick={() => handleResolve(event.id)}
                    className="px-2.5 py-1 rounded text-xs border border-emerald-300 text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
                  >
                    Resolve
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ── Password Policy Panel ─────────────────────────────────────

function PasswordPolicyPanel() {
  const policies = [
    {
      label: "Minimum Length",
      value: `${PASSWORD_POLICY.minLength} characters`,
      ok: true,
    },
    { label: "Uppercase Required", value: "Yes", ok: PASSWORD_POLICY.requireUppercase },
    { label: "Lowercase Required", value: "Yes", ok: PASSWORD_POLICY.requireLowercase },
    { label: "Numbers Required", value: "Yes", ok: PASSWORD_POLICY.requireNumbers },
    {
      label: "Special Characters Required",
      value: "Yes",
      ok: PASSWORD_POLICY.requireSpecialChars,
    },
    {
      label: "Password Expiry",
      value: `${PASSWORD_POLICY.maxAgeDays} days`,
      ok: PASSWORD_POLICY.maxAgeDays <= 90,
    },
    {
      label: "Password History",
      value: `Last ${PASSWORD_POLICY.historyCount} passwords`,
      ok: PASSWORD_POLICY.historyCount >= 5,
    },
    {
      label: "Max Failed Attempts",
      value: `${PASSWORD_POLICY.maxFailedAttempts} attempts`,
      ok: PASSWORD_POLICY.maxFailedAttempts <= 5,
    },
    {
      label: "Lockout Duration",
      value: `${PASSWORD_POLICY.lockoutDurationMinutes} minutes`,
      ok: PASSWORD_POLICY.lockoutDurationMinutes >= 15,
    },
  ];

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <SectionHeader
        icon={Lock}
        title="Password Policy"
        subtitle="ISO 27001 compliant configuration"
        control="A.9.4.3"
      />
      <div className="grid grid-cols-1 gap-2">
        {policies.map((p) => (
          <div
            key={p.label}
            className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0"
          >
            <div className="flex items-center gap-2">
              {p.ok ? (
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
              ) : (
                <XCircle size={13} className="text-red-600 shrink-0" />
              )}
              <span className="text-sm text-foreground">{p.label}</span>
            </div>
            <span className="text-xs font-mono text-muted-foreground">
              {p.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── RBAC Matrix Panel ─────────────────────────────────────────

function RBACPanel() {
  const roles = ["student", "librarian", "admin"] as const;
  const resources = ["books", "loans", "members", "reports", "audit_logs", "security"];

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <SectionHeader
        icon={Users}
        title="Access Control Matrix"
        subtitle="Role-Based Access Control (RBAC)"
        control="A.9.1.2"
      />
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left py-2 pr-4 font-mono text-muted-foreground uppercase tracking-wide">
                Resource
              </th>
              {roles.map((r) => (
                <th
                  key={r}
                  className="text-center py-2 px-3 font-mono text-muted-foreground uppercase tracking-wide"
                >
                  {r}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {resources.map((res) => (
              <tr key={res} className="border-b border-border last:border-0">
                <td className="py-2 pr-4 font-mono text-foreground">{res}</td>
                {roles.map((role) => {
                  const entry = ACCESS_CONTROL_MATRIX.find(
                    (e) => e.role === role && e.resource === res
                  );
                  const actions = entry?.actions ?? [];
                  return (
                    <td key={role} className="py-2 px-3 text-center">
                      {actions.length === 0 ? (
                        <XCircle size={13} className="text-red-400 mx-auto" />
                      ) : (
                        <div className="flex flex-wrap justify-center gap-1">
                          {actions.map((a) => (
                            <span
                              key={a}
                              className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px]"
                            >
                              {a}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Data Retention Panel ──────────────────────────────────────

function DataRetentionPanel({ currentUser }: { currentUser: User }) {
  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <SectionHeader
        icon={Database}
        title="Data Retention Policies"
        subtitle="ISO 27001 A.18.1.3 — Protection of Records"
        control="A.18.1"
      />
      <div className="flex flex-col gap-3">
        {DATA_RETENTION_POLICIES.map((p) => (
          <div
            key={p.resourceType}
            className="flex items-start justify-between gap-4 p-3 rounded-lg border border-border bg-secondary/30"
          >
            <div>
              <p className="text-sm font-medium text-foreground font-mono">
                {p.resourceType}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">{p.legalBasis}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-mono text-foreground">
                {p.retentionDays}d
              </p>
              <p className="text-xs text-muted-foreground">
                {Math.round(p.retentionDays / 365 * 10) / 10}yr
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Personal data export — GDPR / ISO 27001 A.18.1 */}
      <div className="mt-4 p-3 rounded-lg border border-border bg-blue-50/50">
        <p className="text-xs font-medium text-foreground mb-1">
          Personal Data Export (GDPR / ISO 27001 A.18.1.3)
        </p>
        <p className="text-xs text-muted-foreground mb-3">
          Export your own personal data record as a JSON file.
        </p>
        <button
          onClick={() => exportUserData(currentUser.uid, currentUser.displayName)}
          className="flex items-center gap-2 px-3 py-1.5 rounded border border-blue-300 bg-blue-100 text-blue-800 text-xs font-medium hover:bg-blue-200 transition-colors"
        >
          <Download size={12} /> Export My Data
        </button>
      </div>
    </div>
  );
}

// ── Summary Metrics Row ───────────────────────────────────────

function MetricCard({
  label,
  value,
  icon: Icon,
  alert,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-4 flex flex-col gap-2 ${
        alert
          ? "border-destructive/30 bg-destructive/5"
          : "border-border bg-card"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
          {label}
        </span>
        <div
          className={`w-7 h-7 rounded flex items-center justify-center ${
            alert ? "bg-destructive/10" : "bg-secondary"
          }`}
        >
          <Icon
            size={14}
            className={alert ? "text-destructive" : "text-muted-foreground"}
          />
        </div>
      </div>
      <p
        className={`text-2xl font-semibold ${alert ? "text-destructive" : "text-foreground"}`}
        style={{ fontFamily: "'Crimson Pro', serif" }}
      >
        {value}
      </p>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────

export function SecurityDashboard({ currentUser }: Props) {
  const [summary, setSummary] = useState(getSecuritySummary());
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const refresh = () => {
    setSummary(getSecuritySummary());
    setLastRefreshed(new Date());
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2
            className="text-2xl"
            style={{ fontFamily: "'Crimson Pro', serif" }}
          >
            Security & Compliance
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            ISO/IEC 27001:2022 · Information Security Management
          </p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-xs font-mono text-muted-foreground">
            Refreshed {lastRefreshed.toLocaleTimeString()}
          </p>
          <button
            onClick={refresh}
            className="flex items-center gap-2 px-3 py-2 rounded border border-border text-sm hover:bg-secondary transition-colors"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {/* ISO 27001 compliance notice */}
      <div className="flex items-start gap-3 p-4 rounded-lg bg-blue-50 border border-blue-200">
        <Shield size={16} className="text-blue-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-medium text-blue-800">
            ISO/IEC 27001:2022 — Information Security Management System
          </p>
          <p className="text-xs text-blue-700 mt-0.5">
            This dashboard monitors compliance with Annex A controls. All security
            events, audit logs, access control decisions, and policy configurations
            are tracked in real-time. Data is stored locally for the mock
            environment — in production, these are persisted to a secure backend.
          </p>
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Failed Logins (24h)"
          value={summary.failedLoginsLast24h}
          icon={Lock}
          alert={summary.failedLoginsLast24h > 5}
        />
        <MetricCard
          label="Locked Accounts"
          value={summary.lockedAccounts}
          icon={ShieldAlert}
          alert={summary.lockedAccounts > 0}
        />
        <MetricCard
          label="Open Incidents"
          value={summary.openIncidents}
          icon={AlertTriangle}
          alert={summary.openIncidents > 0}
        />
        <MetricCard
          label="Audit Events (24h)"
          value={summary.auditEventsLast24h}
          icon={Activity}
        />
      </div>

      {/* Posture check + Incidents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PosturePanel />
        <IncidentsPanel />
      </div>

      {/* Password policy + RBAC */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PasswordPolicyPanel />
        <RBACPanel />
      </div>

      {/* Audit log + Data retention */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AuditLogPanel currentUser={currentUser} />
        <DataRetentionPanel currentUser={currentUser} />
      </div>
    </div>
  );
}
