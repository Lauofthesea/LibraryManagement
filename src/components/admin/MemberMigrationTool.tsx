/**
 * Member Migration Tool Component
 * 
 * Admin-only tool to migrate existing members from Firebase UID to counter-based IDs (MB-######)
 */

import React, { useState } from "react";
import { AlertCircle, CheckCircle, Database, Eye, Play, RefreshCw } from "lucide-react";
import { migrateMembersToCounterIds, previewMigration } from "../../utils/migrateMembersToCounterIds";

export function MemberMigrationTool() {
  const [isLoading, setIsLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [preview, setPreview] = useState<{
    toMigrate: { id: string; email: string; displayName: string }[];
    toSkip: { id: string; email: string; reason: string }[];
  } | null>(null);
  const [result, setResult] = useState<{
    success: boolean;
    migratedCount: number;
    skippedCount: number;
    errors: string[];
    details: { oldId: string; newId: string; email: string }[];
  } | null>(null);

  const handlePreview = async () => {
    setIsLoading(true);
    setResult(null);
    try {
      const previewData = await previewMigration();
      setPreview(previewData);
      setShowPreview(true);
    } catch (error: any) {
      alert("Failed to load preview: " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMigrate = async () => {
    const confirmed = window.confirm(
      `⚠️ WARNING: This will migrate ${preview?.toMigrate.length || "all"} members to counter-based IDs.\n\n` +
      "This operation:\n" +
      "- Creates new documents with MB-###### IDs\n" +
      "- Updates all related records (loans, requests, reservations)\n" +
      "- Deletes old user documents\n\n" +
      "Are you sure you want to continue?"
    );

    if (!confirmed) return;

    setIsLoading(true);
    setShowPreview(false);
    try {
      const migrationResult = await migrateMembersToCounterIds();
      setResult(migrationResult);
      
      if (migrationResult.success) {
        alert(`✅ Migration complete!\n\nMigrated: ${migrationResult.migratedCount}\nSkipped: ${migrationResult.skippedCount}`);
      } else {
        alert(`⚠️ Migration completed with errors.\n\nMigrated: ${migrationResult.migratedCount}\nErrors: ${migrationResult.errors.length}`);
      }
    } catch (error: any) {
      alert("Migration failed: " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
          <div>
            <h3 className="font-semibold text-amber-900 mb-1">
              Member ID Migration Tool
            </h3>
            <p className="text-sm text-amber-800">
              This tool migrates existing student members from Firebase UID format to counter-based IDs (MB-######).
              Admins and librarians will keep their Firebase UIDs.
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        <button
          onClick={handlePreview}
          disabled={isLoading}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Eye className="w-4 h-4" />
          )}
          Preview Migration
        </button>

        {preview && preview.toMigrate.length > 0 && (
          <button
            onClick={handleMigrate}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            Run Migration
          </button>
        )}
      </div>

      {/* Preview Results */}
      {showPreview && preview && (
        <div className="space-y-4">
          {/* To Migrate */}
          {preview.toMigrate.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-3">
                <Database className="w-5 h-5 text-blue-600" />
                <h4 className="font-semibold text-blue-900">
                  Will be migrated ({preview.toMigrate.length})
                </h4>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {preview.toMigrate.map((user) => (
                  <div
                    key={user.id}
                    className="bg-white p-3 rounded border border-blue-100 text-sm"
                  >
                    <div className="font-medium text-gray-900">{user.displayName}</div>
                    <div className="text-gray-600">{user.email}</div>
                    <div className="text-xs text-gray-500 font-mono mt-1">
                      Current ID: {user.id}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* To Skip */}
          {preview.toSkip.length > 0 && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle className="w-5 h-5 text-gray-600" />
                <h4 className="font-semibold text-gray-900">
                  Will be skipped ({preview.toSkip.length})
                </h4>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {preview.toSkip.map((user) => (
                  <div
                    key={user.id}
                    className="bg-white p-3 rounded border border-gray-100 text-sm"
                  >
                    <div className="font-medium text-gray-900">{user.email}</div>
                    <div className="text-xs text-gray-600 mt-1">{user.reason}</div>
                    <div className="text-xs text-gray-400 font-mono mt-1">
                      ID: {user.id}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview.toMigrate.length === 0 && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-600" />
                <p className="text-green-800 font-medium">
                  No members need migration. All members are already using counter-based IDs!
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Migration Results */}
      {result && (
        <div className="space-y-4">
          <div className={`border rounded-lg p-4 ${
            result.success 
              ? "bg-green-50 border-green-200" 
              : "bg-red-50 border-red-200"
          }`}>
            <div className="flex items-center gap-2 mb-3">
              {result.success ? (
                <CheckCircle className="w-5 h-5 text-green-600" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600" />
              )}
              <h4 className={`font-semibold ${
                result.success ? "text-green-900" : "text-red-900"
              }`}>
                Migration {result.success ? "Completed" : "Completed with Errors"}
              </h4>
            </div>

            <div className="space-y-2 text-sm">
              <p className={result.success ? "text-green-800" : "text-red-800"}>
                ✅ Migrated: {result.migratedCount} members
              </p>
              <p className={result.success ? "text-green-800" : "text-red-800"}>
                ⏭️ Skipped: {result.skippedCount} users
              </p>
              {result.errors.length > 0 && (
                <div>
                  <p className="text-red-800 font-medium">❌ Errors: {result.errors.length}</p>
                  <ul className="list-disc list-inside mt-2 text-red-700">
                    {result.errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Migration Details */}
          {result.details.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <h4 className="font-semibold text-gray-900 mb-3">Migration Details</h4>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {result.details.map((detail) => (
                  <div
                    key={detail.newId}
                    className="bg-gray-50 p-3 rounded text-sm"
                  >
                    <div className="font-medium text-gray-900">{detail.email}</div>
                    <div className="text-xs text-gray-600 mt-1 space-y-1">
                      <div>Old ID: <span className="font-mono">{detail.oldId}</span></div>
                      <div>New ID: <span className="font-mono text-green-600">{detail.newId}</span></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Instructions */}
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-700">
        <h4 className="font-semibold text-gray-900 mb-2">How to Use:</h4>
        <ol className="list-decimal list-inside space-y-1">
          <li>Click "Preview Migration" to see which members will be migrated</li>
          <li>Review the list carefully</li>
          <li>Click "Run Migration" to start the migration process</li>
          <li>Wait for completion (do not close the page)</li>
          <li>Check the results</li>
        </ol>
        
        <div className="mt-3 pt-3 border-t border-gray-300">
          <p className="font-medium text-gray-900 mb-1">What gets updated:</p>
          <ul className="list-disc list-inside space-y-1 text-gray-600">
            <li>User document (old ID → new MB-###### ID)</li>
            <li>All loans for that member</li>
            <li>All borrow requests</li>
            <li>All reservations</li>
            <li>All notifications</li>
            <li>All audit logs</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
