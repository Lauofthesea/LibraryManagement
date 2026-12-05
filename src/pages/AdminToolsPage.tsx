import React from "react";
import { MemberMigrationTool } from "../components/admin/MemberMigrationTool";
import { ArrowLeft, Settings, Database } from "lucide-react";

interface AdminToolsPageProps {
  onBack: () => void;
}

export function AdminToolsPage({ onBack }: AdminToolsPageProps) {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="font-medium">Back to Dashboard</span>
              </button>
            </div>
          </div>
          
          <div className="flex items-center gap-3 mt-4">
            <Settings className="w-8 h-8 text-blue-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Admin Tools
              </h1>
              <p className="text-sm text-gray-600">
                System administration and maintenance tools
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid gap-6">
          {/* Migration Tool Card */}
          <div className="bg-white rounded-lg shadow">
            <div className="border-b border-gray-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Database className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    Member ID Migration
                  </h2>
                  <p className="text-sm text-gray-600">
                    Convert existing members from Firebase UID to counter-based IDs (MB-######)
                  </p>
                </div>
              </div>
            </div>
            
            <div className="p-6">
              <MemberMigrationTool />
            </div>
          </div>

          {/* Future Tools Placeholder */}
          <div className="bg-white rounded-lg shadow p-6 border-2 border-dashed border-gray-300">
            <div className="text-center py-8">
              <Settings className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                More Tools Coming Soon
              </h3>
              <p className="text-sm text-gray-600">
                Additional administration tools will be added here
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
