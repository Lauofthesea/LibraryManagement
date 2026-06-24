// One-time counter initialization page for admins
import { useState } from "react";
import { BookOpen, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { db } from "../firebase/config";
import { doc, setDoc, getDoc, collection, getDocs } from "firebase/firestore";

export default function InitializeCountersPage() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [log, setLog] = useState<string[]>([]);

  const addLog = (message: string) => {
    setLog(prev => [...prev, message]);
    console.log(message);
  };

  const initializeCounters = async () => {
    setLoading(true);
    setError("");
    setLog([]);
    setSuccess(false);

    try {
      addLog("🚀 Starting counter initialization...");
      
      const counters = [
        { type: 'books', prefix: 'BK' },
        { type: 'members', prefix: 'MB' },
        { type: 'loans', prefix: 'LN' },
        { type: 'requests', prefix: 'RQ' },
        { type: 'reservations', prefix: 'RS' }
      ];

      for (const counter of counters) {
        const counterRef = doc(db, 'counters', counter.type);
        const counterSnap = await getDoc(counterRef);
        
        if (!counterSnap.exists()) {
          await setDoc(counterRef, {
            count: 0,
            lastId: `${counter.prefix}-000000`,
            prefix: counter.prefix,
            createdAt: new Date()
          });
          addLog(`✅ Created counter: ${counter.type} (${counter.prefix})`);
        } else {
          const data = counterSnap.data();
          addLog(`✓ Counter already exists: ${counter.type} - Current: ${data.lastId || data.count}`);
        }
      }

      addLog("");
      addLog("🎉 Counter initialization complete!");
      addLog("✅ You can now create new items with sequential IDs:");
      addLog("   • Books: BK-000001, BK-000002, ...");
      addLog("   • Members: MB-000001, MB-000002, ...");
      addLog("   • Loans: LN-000001, LN-000002, ...");
      addLog("");
      addLog("⚠️ Note: Existing items keep their old IDs");
      addLog("📝 Only NEW items get sequential IDs");
      
      setSuccess(true);
    } catch (err: any) {
      console.error("Initialization error:", err);
      setError(err.message || "Failed to initialize counters");
      addLog(`❌ Error: ${err.message}`);
      
      if (err.message?.includes("Missing or insufficient permissions")) {
        addLog("");
        addLog("⚠️ PERMISSION ERROR:");
        addLog("   Firestore rules may not be deployed correctly.");
        addLog("   Go to Firebase Console → Firestore → Rules → Publish");
      }
    }

    setLoading(false);
  };

  const checkCounters = async () => {
    setLoading(true);
    setLog([]);
    setError("");

    try {
      addLog("🔍 Checking existing counters...");
      addLog("");

      const countersSnap = await getDocs(collection(db, 'counters'));
      
      if (countersSnap.empty) {
        addLog("❌ No counters found in Firestore");
        addLog("   Click 'Initialize Counters' to create them");
      } else {
        addLog(`✅ Found ${countersSnap.size} counter(s):`);
        addLog("");
        countersSnap.forEach(doc => {
          const data = doc.data();
          addLog(`   • ${doc.id}: ${data.lastId || `${data.prefix}-${String(data.count).padStart(6, '0')}`} (count: ${data.count})`);
        });
      }
    } catch (err: any) {
      console.error("Check error:", err);
      setError(err.message || "Failed to check counters");
      addLog(`❌ Error: ${err.message}`);
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4" style={{ fontFamily: "'Nunito', sans-serif" }}>
      <div className="w-full max-w-2xl">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-lg">
            <BookOpen size={26} className="text-primary-foreground" />
          </div>
          <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Crimson Pro', serif" }}>
            Counter Initialization
          </h1>
          <p className="text-sm text-muted-foreground text-center">
            Initialize sequential ID counters for books, members, loans, etc.
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
          
          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              onClick={initializeCounters}
              disabled={loading}
              className="flex-1 py-3 px-4 rounded bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Working...
                </>
              ) : (
                "Initialize Counters"
              )}
            </button>

            <button
              onClick={checkCounters}
              disabled={loading}
              className="flex-1 py-3 px-4 rounded bg-secondary text-foreground text-sm font-medium hover:bg-secondary/80 transition-colors disabled:opacity-40 disabled:cursor-not-allowed border border-border"
            >
              Check Status
            </button>
          </div>

          {/* Success Message */}
          {success && (
            <div className="flex items-start gap-3 p-4 rounded bg-emerald-50 border border-emerald-200">
              <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-emerald-900">Initialization Complete!</p>
                <p className="text-xs text-emerald-700 mt-1">
                  Counters are ready. New items will have sequential IDs.
                </p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="flex items-start gap-3 p-4 rounded bg-destructive/10 border border-destructive/20">
              <AlertCircle size={20} className="text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-destructive">Error</p>
                <p className="text-xs text-destructive/80 mt-1">{error}</p>
              </div>
            </div>
          )}

          {/* Log Output */}
          {log.length > 0 && (
            <div className="bg-secondary/50 rounded-lg p-4 border border-border">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">Output Log</p>
              <div className="space-y-1 max-h-96 overflow-y-auto">
                {log.map((line, index) => (
                  <p key={index} className="text-xs font-mono text-foreground whitespace-pre-wrap">
                    {line}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-xs space-y-2">
            <p className="font-medium text-blue-900">📋 Instructions:</p>
            <ol className="list-decimal ml-4 space-y-1 text-blue-800">
              <li>Click "Check Status" to see if counters exist</li>
              <li>Click "Initialize Counters" to create them (one time only)</li>
              <li>After initialization, create new items to see sequential IDs</li>
            </ol>
            <p className="text-blue-700 mt-2">
              <strong>Note:</strong> Existing items keep their old IDs. Only new items get sequential IDs.
            </p>
          </div>

          {/* Back to App Link */}
          <div className="text-center pt-4">
            <button 
              onClick={() => window.location.href = '/'}
              className="text-sm text-primary hover:underline"
            >
              ← Back to App
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
