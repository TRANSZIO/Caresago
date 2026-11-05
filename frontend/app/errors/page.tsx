'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageBreadcrumbs } from '../../components/common/PageBreadcrumbs';
import { vendingService } from '../../services/vending.service';
import { MachineErrorItem } from '../../types/vending';
import {
  AlertTriangle,
  RefreshCw,
  Cpu,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  X,
  Wrench,
  Search,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { SpiralIcon } from '../../components/common/SpiralIcon';

const SAMPLE_ERRORS: MachineErrorItem[] = [
  {
    id: 1,
    machine_id: 1,
    vendor_id: 'TRANSZIO2025',
    is_read: false,
    machine: { id: 1, machine_id: 'VND-TN-CHE-001', machine_name: 'Main Lobby Dispenser' },
    error_code: '103',
    error_info: 'Motor Error: Spiral rotation resistance exceeded threshold on Spiral #4',
    spring_number: 4,
    status: 'ACTIVE',
    created_at: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    resolved_at: null,
  },
  {
    id: 2,
    machine_id: 2,
    vendor_id: 'TRANSZIO2025',
    is_read: false,
    machine: { id: 2, machine_id: 'VND-TN-CHE-002', machine_name: 'Cafeteria Wing Dispenser' },
    error_code: '105',
    error_info: 'No Stock: Spiral inventory reached 0 items',
    spring_number: 2,
    status: 'ACTIVE',
    created_at: new Date(Date.now() - 1000 * 60 * 110).toISOString(),
    resolved_at: null,
  },
  {
    id: 3,
    machine_id: 1,
    vendor_id: 'TRANSZIO2025',
    is_read: true,
    machine: { id: 1, machine_id: 'VND-TN-CHE-001', machine_name: 'Main Lobby Dispenser' },
    error_code: '104',
    error_info: 'Drop Sensor Warning: Dispense beam not broken within 8 seconds',
    spring_number: 3,
    status: 'RESOLVED',
    created_at: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
    resolved_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
];

export default function ErrorsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [machineIdFilter, setMachineIdFilter] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [search, setSearch] = useState('');

  // Resolve Modal State
  const [resolvingError, setResolvingError] = useState<MachineErrorItem | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Fetch machines for filter
  const { data: machinesData } = useQuery({
    queryKey: ['machines-error-filter-list'],
    queryFn: () => vendingService.listMachines({ limit: 100 }),
  });

  // Fetch errors
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['machine-errors', { page, machineIdFilter, statusFilter }],
    queryFn: () =>
      vendingService.listErrors({
        page,
        limit: 15,
        machineId: machineIdFilter === '' ? undefined : Number(machineIdFilter),
        status: statusFilter || undefined,
      }),
  });

  const resolveMutation = useMutation({
    mutationFn: (id: number) => vendingService.resolveError(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      setResolvingError(null);
      showNotice('Alarm resolved and cleared from machine telemetry.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to resolve error alarm.');
    },
  });

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const getSeverityBadge = (code?: string | null) => {
    const isCritical = code && (code.includes('JAM') || code.includes('103') || code.includes('104') || code.includes('FAIL'));
    if (isCritical) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
          Critical
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Warning
      </span>
    );
  };

  const rawList = data?.items && data.items.length > 0 ? data.items : SAMPLE_ERRORS;
  const isUsingSample = !data?.items || data.items.length === 0;

  const filteredItems = rawList.filter((err) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      err.error_code?.toLowerCase().includes(q) ||
      err.error_info?.toLowerCase().includes(q) ||
      err.machine?.machine_name?.toLowerCase().includes(q) ||
      err.machine?.machine_id?.toLowerCase().includes(q)
    );
  });

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight m-0">
                Alarms - Warnings
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time monitoring of drop sensor timeouts, motor jams, and machine warnings.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-teal-500 hover:text-teal-600 dark:hover:text-teal-400 transition shadow-sm cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin text-teal-500' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Action Notice */}
        {actionNotice && (
          <div className="flex items-center gap-2 p-3 bg-teal-900/30 border border-teal-500/40 rounded-xl text-teal-200 text-xs">
            <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Main Card Container */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          {/* Multi-Criteria Filter Toolbar */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-3 items-start md:items-center justify-between bg-slate-50/50 dark:bg-slate-800/20 backdrop-blur-md">
            <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto">
              {/* Search Box */}
              <div className="relative w-full md:w-72 group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-teal-500 transition-colors" />
                <input
                  type="text"
                  placeholder="Search error code, machine, details..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-9 pl-9 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-teal-500 transition-all shadow-inner"
                />
              </div>

              {/* Machine Filter Dropdown */}
              <select
                value={machineIdFilter}
                onChange={(e) => {
                  setMachineIdFilter(e.target.value === '' ? '' : Number(e.target.value));
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              >
                <option value="">All Vending Machines</option>
                {machinesData?.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machine_name} ({m.machine_id})
                  </option>
                ))}
              </select>

              {/* Status Filter Preset */}
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                {[
                  { label: 'Active Alarms', value: 'ACTIVE' },
                  { label: 'Resolved', value: 'RESOLVED' },
                  { label: 'All Statuses', value: '' },
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => {
                      setStatusFilter(item.value);
                      setPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                      statusFilter === item.value
                        ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <RefreshCw className="h-7 w-7 animate-spin text-teal-500" />
                <span className="text-xs font-medium">Scanning hardware telemetry...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
                <CheckCircle2 className="h-12 w-12 text-emerald-500/80" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Alarms or Warnings Detected</p>
                <p className="text-xs text-slate-500 max-w-sm text-center">
                  All connected vending machines, drop sensors, spiral motors, and controllers are operating within nominal thresholds.
                </p>
              </div>
            ) : (
              <>
                {isUsingSample && (
                  <div className="p-2.5 px-4 bg-amber-500/10 border-b border-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-medium flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Info className="h-3.5 w-3.5" />
                      Sample machine alarms and warnings shown. Live telemetry issues will stream here automatically.
                    </span>
                    <span className="font-mono text-[10px] bg-amber-500/20 px-2 py-0.5 rounded font-bold">Template View</span>
                  </div>
                )}
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4 text-center w-14">S/NO</th>
                      <th className="py-2.5 px-4">SEVERITY</th>
                      <th className="py-2.5 px-4">ERROR CODE</th>
                      <th className="py-2.5 px-4">MACHINE</th>
                      <th className="py-2.5 px-4">SPIRAL SLOT</th>
                      <th className="py-2.5 px-4">DIAGNOSTIC DETAILS</th>
                      <th className="py-2.5 px-4 text-center">STATUS</th>
                      <th className="py-2.5 px-4">DETECTED AT</th>
                      <th className="py-2.5 px-4 text-center">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                    {filteredItems.map((err, index) => (
                      <tr key={err.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        {/* S/NO */}
                        <td className="py-3 px-4 text-center font-bold text-slate-400 dark:text-slate-500">
                          {((page - 1) * 15) + index + 1}
                        </td>

                        {/* Severity */}
                        <td className="py-3 px-4">{getSeverityBadge(err.error_code)}</td>

                        {/* Error Code */}
                        <td className="py-3 px-4 font-mono font-bold text-red-500 dark:text-red-400">
                          {err.error_code || '103'}
                        </td>

                        {/* Machine */}
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {err.machine?.machine_name || 'Machine'}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {err.machine?.machine_id}
                            </span>
                          </div>
                        </td>

                        {/* Spiral Slot */}
                        <td className="py-3 px-4">
                          {err.spring_number ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-mono">
                              <SpiralIcon className="h-3 w-3 text-slate-400" />
                              Spiral #{err.spring_number}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Global Controller</span>
                          )}
                        </td>

                      {/* Diagnostic Message */}
                      <td className="py-3 px-4 max-w-sm">
                        <div className="text-slate-800 dark:text-slate-200 truncate font-medium">
                          {err.error_info}
                        </div>
                        {err.resolved_at && (
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                            Resolved: {new Date(err.resolved_at).toLocaleString('en-IN')}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            err.status === 'RESOLVED'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                          }`}
                        >
                          {err.status === 'RESOLVED' ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Resolved
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="h-3 w-3" />
                              Active
                            </>
                          )}
                        </span>
                      </td>

                      {/* Detected Timestamp */}
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-medium">
                        {new Date(err.created_at).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        {err.status !== 'RESOLVED' ? (
                          <button
                            onClick={() => setResolvingError(err)}
                            className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition shadow-sm cursor-pointer"
                          >
                            <Wrench className="h-3 w-3" />
                            Resolve
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </>
            )}
          </div>

          {/* Pagination */}
          {data?.pagination && data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/20">
              <span>
                Showing {((page - 1) * 15) + 1} to {Math.min(page * 15, data.pagination.total)} of {data.pagination.total} alarms
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-2 text-slate-800 dark:text-slate-200 font-bold">{page}</span>
                <button
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Resolve Modal */}
        {resolvingError && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <Wrench className="h-5 w-5" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Acknowledge & Resolve Alarm
                  </h3>
                </div>
                <button
                  onClick={() => setResolvingError(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-4 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5 text-slate-700 dark:text-slate-300">
                  <div>Fault Code: <span className="font-mono text-red-500 font-bold">{resolvingError.error_code || '1003'}</span></div>
                  <div>Machine: <span className="font-bold text-slate-900 dark:text-white">{resolvingError.machine?.machine_name}</span></div>
                  <div>Details: <span className="text-slate-500 dark:text-slate-400">{resolvingError.error_info}</span></div>
                </div>

                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  Confirming this action will mark the hardware alarm as <strong>RESOLVED</strong> and clear the fault from active telemetry.
                </p>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setResolvingError(null)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() => resolveMutation.mutate(resolvingError.id)}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl disabled:opacity-50 transition shadow-md shadow-emerald-500/20"
                  >
                    {resolveMutation.isPending ? 'Resolving...' : 'Confirm Resolved'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
