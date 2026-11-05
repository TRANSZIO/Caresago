'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { logService } from '../../services/log.service';
import { formatDate } from '../../lib/utils';
import {
  FileText,
  Eye,
  X,
  Code2,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';

interface LogItem {
  id: number;
  level: string;
  module: string;
  event_type: string;
  user_id?: number | null;
  session_id?: string | null;
  ip_address?: string | null;
  message: string;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  user?: {
    username: string;
    customer_id?: string;
    employee_id?: string;
    full_name?: string;
    email?: string;
  } | null;
}

const MODULE_OPTIONS = [
  { value: 'ALL', label: 'All Modules' },
  { value: 'AUTH', label: 'Auth & Login' },
  { value: 'MACHINE', label: 'Machines' },
  { value: 'MACHINE_CONFIG', label: 'Machine Config' },
  { value: 'MACHINE_SPRING', label: 'Spirals & Inventory' },
  { value: 'PRODUCT', label: 'Products' },
  { value: 'PAYMENT', label: 'Payment' },
  { value: 'SESSION', label: 'Sessions' },
  { value: 'USER', label: 'Users & Roles' },
];

function getDisplayUpdatedJson(metadata: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!metadata) return null;

  // 1. Direct updated payload
  if (metadata.updated_data && typeof metadata.updated_data === 'object') {
    return metadata.updated_data as Record<string, unknown>;
  }
  if (metadata.updated_json && typeof metadata.updated_json === 'object') {
    return metadata.updated_json as Record<string, unknown>;
  }

  // 2. If it has old_data and new_data, extract only the modified fields (never show old_data)
  if (metadata.new_data && typeof metadata.new_data === 'object') {
    const oldD = (metadata.old_data || {}) as Record<string, unknown>;
    const newD = metadata.new_data as Record<string, unknown>;
    const diff: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(newD)) {
      if (['id', 'created_at', 'updated_at', 'deleted_at', 'general_conf_raw', 'payment_conf_raw'].includes(k)) continue;
      if (JSON.stringify(oldD[k]) !== JSON.stringify(v)) {
        diff[k] = v;
      }
    }
    if (Object.keys(diff).length > 0) return diff;

    // Fallback: return new_data excluding auto database columns
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(newD)) {
      if (!['id', 'created_at', 'updated_at', 'deleted_at', 'general_conf_raw', 'payment_conf_raw'].includes(k)) {
        clean[k] = v;
      }
    }
    return clean;
  }

  // 3. Fallback: return metadata without old_data or entity wrapper keys
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (['old_data', 'old_json', 'id', 'created_at', 'updated_at', 'deleted_at', 'entity_type', 'entity_id'].includes(k)) continue;
    cleaned[k] = v;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

export default function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selectedModule, setSelectedModule] = useState<string>('ALL');
  const [selectedLog, setSelectedLog] = useState<LogItem | null>(null);

  const { data: logsData, isLoading } = useQuery({
    queryKey: ['logs', page, pageSize, selectedModule],
    queryFn: () =>
      logService.listLogs({
        page,
        limit: pageSize,
        module: selectedModule === 'ALL' ? undefined : selectedModule,
      }),
  });

  return (
    <AppLayout>
      <PageHeader
        className='border-none mb-0'
        title="Audit Logs"
        description="Audit trail of user actions, login/logout events, configuration changes, and administrative security events."
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-500" />
            <h3 className="font-bold text-slate-900 dark:text-white">Audit & Security Event Log</h3>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>Module:</span>
              <select
                value={selectedModule}
                onChange={(e) => {
                  setSelectedModule(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                {MODULE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {logsData?.pagination && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total {logsData.pagination.total} entries
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800">
              <tr>
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">Level</th>
                <th className="px-6 py-3.5">Module & Event</th>
                <th className="px-6 py-3.5">User</th>
                <th className="px-6 py-3.5">IP Address</th>
                <th className="px-6 py-3.5">Message</th>
                <th className="px-6 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                      <span>Loading logs...</span>
                    </div>
                  </td>
                </tr>
              ) : logsData?.items?.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No log entries recorded.
                  </td>
                </tr>
              ) : (
                logsData?.items?.map((log: LogItem) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 cursor-pointer transition"
                  >
                    <td className="px-6 py-3.5 text-slate-400 whitespace-nowrap">
                      {formatDate(log.created_at)}
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={log.level} />
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="font-bold text-slate-900 dark:text-white">{log.module}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                        {log.event_type}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      {log.user ? (
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{log.user.username || log.user.full_name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{log.user.employee_id || log.user.email || log.user.customer_id || '-'}</p>
                        </div>
                      ) : (
                        <span className="text-slate-400">System</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-slate-500">
                      {log.ip_address || '-'}
                    </td>
                    <td className="px-6 py-3.5 text-slate-700 dark:text-slate-200 max-w-md truncate">
                      {log.message}
                    </td>
                    <td className="px-6 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="p-1 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title="Inspect Event Details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Bottom Pagination Bar */}
        {logsData?.pagination && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-6 py-3.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/20 dark:text-slate-400">
            <div>
              Showing{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {logsData.pagination.total === 0 ? 0 : (page - 1) * pageSize + 1}
              </span>{' '}
              to{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {Math.min(page * pageSize, logsData.pagination.total)}
              </span>{' '}
              of{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {logsData.pagination.total}
              </span>{' '}
              entries
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 focus:outline-none"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>

              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <span className="px-2 font-medium text-slate-600 dark:text-slate-300">
                Page <span className="font-bold text-slate-800 dark:text-slate-200">{page}</span> of{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">{logsData.pagination.totalPages || 1}</span>
              </span>

              <button
                disabled={page >= (logsData.pagination.totalPages || 1)}
                onClick={() => setPage((p) => p + 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Audit Log Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white m-0">
                    Audit Log Event Details
                  </h3>
                  <p className="text-[11px] text-slate-400 m-0">
                    Log Entry #{selectedLog.id} • {selectedLog.module}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Level & Event
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selectedLog.level} />
                    <span className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      {selectedLog.event_type}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Timestamp
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 block">
                    {formatDate(selectedLog.created_at)}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Actor / User
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    {selectedLog.user?.username || 'System Automation'}
                  </span>
                  {selectedLog.user?.employee_id && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      EMP ID: {selectedLog.user.employee_id}
                    </span>
                  )}
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    IP Address & Session
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 block">
                    {selectedLog.ip_address || 'Internal (127.0.0.1)'}
                  </span>
                  {selectedLog.session_id && (
                    <span className="text-[10px] text-slate-400 font-mono truncate block">
                      {selectedLog.session_id.substring(0, 16)}...
                    </span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">
                  Message
                </span>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 leading-relaxed">
                  {selectedLog.message}
                </div>
              </div>

              {(() => {
                const updatedPayload = getDisplayUpdatedJson(selectedLog.metadata);
                if (!updatedPayload || Object.keys(updatedPayload).length === 0) return null;
                return (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5 flex items-center gap-1.5">
                      <Code2 className="h-3.5 w-3.5 text-teal-500" />
                      Updated JSON
                    </span>
                    <pre className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-teal-400 text-xs font-mono overflow-x-auto leading-relaxed">
                      {JSON.stringify(updatedPayload, null, 2)}
                    </pre>
                  </div>
                );
              })()}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-5 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl font-bold text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
