'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { historyService } from '../../services/history.service';
import { formatDate } from '../../lib/utils';
import { History, Eye, X } from 'lucide-react';

interface HistoryItem {
  id: number;
  entity_type: string;
  entity_id: string;
  action: string;
  old_data?: Record<string, unknown> | null;
  new_data?: Record<string, unknown> | null;
  changed_by?: number | null;
  created_at: string;
}

export default function HistoryPage() {
  const [page, setPage] = useState(1);
  const [activeDiff, setActiveDiff] = useState<HistoryItem | null>(null);

  const { data: historyData, isLoading } = useQuery({
    queryKey: ['history', page],
    queryFn: () => historyService.listHistory({ page, limit: 30 }),
  });

  return (
    <AppLayout>
      <PageHeader
        title="Audit Mutation History"
        description="Immutable record of entity modifications, state diffs, and administrative actions."
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <History className="h-5 w-5 text-emerald-500" />
          <h3 className="font-bold text-slate-900 dark:text-white">Database Mutation Timeline</h3>
        </div>

        <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
          <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800">
            <tr>
              <th className="px-6 py-3.5">Timestamp</th>
              <th className="px-6 py-3.5">Entity</th>
              <th className="px-6 py-3.5">Entity ID</th>
              <th className="px-6 py-3.5">Action</th>
              <th className="px-6 py-3.5">Changed By</th>
              <th className="px-6 py-3.5 text-right">State Diff</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">
                  Loading mutation history...
                </td>
              </tr>
            ) : historyData?.items?.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">
                  No mutation history recorded.
                </td>
              </tr>
            ) : (
              historyData?.items?.map((item: HistoryItem) => (
                <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="px-6 py-3.5 text-slate-400 whitespace-nowrap">
                    {formatDate(item.created_at)}
                  </td>
                  <td className="px-6 py-3.5 font-bold text-slate-900 dark:text-white">
                    {item.entity_type}
                  </td>
                  <td className="px-6 py-3.5 font-mono text-emerald-600 dark:text-emerald-400">
                    #{item.entity_id}
                  </td>
                  <td className="px-6 py-3.5 font-medium">{item.action}</td>
                  <td className="px-6 py-3.5 text-slate-500">
                    {item.changed_by ? `User #${item.changed_by}` : 'System'}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      onClick={() => setActiveDiff(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* JSON Diff Inspector Modal */}
      {activeDiff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  State Mutation: {activeDiff.action}
                </h3>
                <p className="text-xs text-slate-500">
                  Entity {activeDiff.entity_type} #{activeDiff.entity_id} at {formatDate(activeDiff.created_at)}
                </p>
              </div>
              <button
                onClick={() => setActiveDiff(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <span className="font-semibold text-red-600 dark:text-red-400">Previous State (old_data):</span>
                <pre className="mt-1.5 max-h-60 overflow-y-auto rounded-lg border border-red-200 bg-red-50/50 p-3 font-mono dark:border-red-950 dark:bg-red-950/20 text-slate-800 dark:text-slate-200">
                  {activeDiff.old_data ? JSON.stringify(activeDiff.old_data, null, 2) : 'null'}
                </pre>
              </div>
              <div>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">New State (new_data):</span>
                <pre className="mt-1.5 max-h-60 overflow-y-auto rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 font-mono dark:border-emerald-950 dark:bg-emerald-950/20 text-slate-800 dark:text-slate-200">
                  {activeDiff.new_data ? JSON.stringify(activeDiff.new_data, null, 2) : 'null'}
                </pre>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setActiveDiff(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
