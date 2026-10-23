'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageBreadcrumbs } from '../../components/common/PageBreadcrumbs';
import { vendingService } from '../../services/vending.service';
import { TransactionItem } from '../../types/vending';
import {
  CreditCard,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  Cpu,
  Calendar,
  Download,
  IndianRupee,
  X,
  Filter,
} from 'lucide-react';

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [machineIdFilter, setMachineIdFilter] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState('All');

  // Refund Modal State
  const [refundTarget, setRefundTarget] = useState<TransactionItem | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Fetch machines list for dropdown
  const { data: machinesData } = useQuery({
    queryKey: ['machines-filter-list'],
    queryFn: () => vendingService.listMachines({ limit: 100 }),
  });

  // Fetch transactions with pagination & filters
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['transactions', { page, pageSize, machineIdFilter, statusFilter, paymentTypeFilter, search, datePreset }],
    queryFn: () =>
      vendingService.listTransactions({
        page,
        limit: pageSize,
        machineId: machineIdFilter === '' ? undefined : Number(machineIdFilter),
        status: statusFilter === 'All' ? undefined : statusFilter,
      }),
  });

  const refundMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) =>
      vendingService.refundTransaction(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      setRefundTarget(null);
      setRefundReason('');
      showNotice('Transaction refunded successfully and ledger updated.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Refund processing failed.');
    },
  });

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4500);
  };

  const handleClearFilters = () => {
    setSearch('');
    setMachineIdFilter('');
    setStatusFilter('All');
    setPaymentTypeFilter('All');
    setDatePreset('All');
    setPage(1);
  };

  const isFilterActive =
    search !== '' ||
    machineIdFilter !== '' ||
    statusFilter !== 'All' ||
    paymentTypeFilter !== 'All' ||
    datePreset !== 'All';

  // Export CSV handler
  const handleExportCSV = () => {
    if (!data?.items || data.items.length === 0) {
      showNotice('No transactions available to export.');
      return;
    }

    const headers = ['S/No', 'Transaction ID', 'Date & Time', 'Machine', 'Item', 'Qty', 'Payment Type', 'Amount (INR)', 'Status'];
    const rows = data.items.map((t, idx) => [
      idx + 1,
      t.transaction_id,
      new Date(t.timestamp).toLocaleString('en-IN'),
      t.machine?.machine_id || '',
      t.product?.name || 'Standard Item',
      t.quantity || 1,
      t.payment_type || 'UPI',
      Number(t.amount).toFixed(2),
      t.status,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.map((cell) => `"${cell}"`).join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `caresago_transactions_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotice('Transaction ledger exported to CSV successfully.');
  };

  // Payment Badge styling matching coffee_vending
  const getPaymentBadge = (raw: string) => {
    const key = (raw || '').toLowerCase().trim();
    if (key.includes('upi')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500/10 text-amber-500 border border-amber-500/30">
          UPI
        </span>
      );
    }
    if (key.includes('cash')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-orange-500/10 text-orange-500 border border-orange-500/30">
          Cash
        </span>
      );
    }
    if (key.includes('coin')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-cyan-500/10 text-cyan-500 border border-cyan-500/30">
          Coin
        </span>
      );
    }
    if (key.includes('free')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-slate-500/10 text-slate-400 border border-slate-500/30">
          Free
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-purple-500/10 text-purple-400 border border-purple-500/30">
        Access
      </span>
    );
  };

  // Status Badge styling matching coffee_vending
  const getStatusBadge = (status: string) => {
    const raw = String(status || '').toUpperCase();
    if (raw === 'SUCCESS' || raw === 'DISPENSED' || raw === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-emerald-500 bg-emerald-500/10 border border-emerald-500/20">
          <CheckCircle2 size={12} /> SUCCESS
        </span>
      );
    }
    if (raw === 'REFUNDED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-amber-500 bg-amber-500/10 border border-amber-500/20">
          <RotateCcw size={12} /> REFUNDED
        </span>
      );
    }
    if (raw === 'PENDING') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-blue-500 bg-blue-500/10 border border-blue-500/20">
          <Clock size={12} /> PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-red-500 bg-red-500/10 border border-red-500/20">
        <XCircle size={12} /> FAILED
      </span>
    );
  };

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumbs items={[{ label: 'Transactions' }]} />

        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight m-0">
                Transactions
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time sales telemetry, Dynamic UPI QR dispenses, payment breakdowns, and refunds.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-amber-500 hover:text-amber-500 transition shadow-sm"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Action Notice Alert */}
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
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-amber-500 transition-colors" />
                <input
                  type="text"
                  placeholder="Search Txn ID, Machine, Item..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-9 pl-9 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-500 transition-all shadow-inner"
                />
              </div>

              {/* Machine Filter Dropdown */}
              <select
                value={machineIdFilter}
                onChange={(e) => {
                  setMachineIdFilter(e.target.value === '' ? '' : Number(e.target.value));
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="">All Machines</option>
                {machinesData?.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machine_name} ({m.machine_id})
                  </option>
                ))}
              </select>

              {/* Status Dropdown */}
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="All">All Statuses</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="PENDING">PENDING</option>
                <option value="FAILED">FAILED</option>
                <option value="REFUNDED">REFUNDED</option>
              </select>

              {/* Payment Type Dropdown */}
              <select
                value={paymentTypeFilter}
                onChange={(e) => {
                  setPaymentTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="All">All Payments</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Coin">Coin</option>
                <option value="Free">Free</option>
              </select>

              {/* Date Presets */}
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                {['All', 'Today', '7 Days', '30 Days'].map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setDatePreset(p);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      datePreset === p
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {/* Reset Filters */}
              {isFilterActive && (
                <button
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Reset Filters"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto justify-end">
              <button
                onClick={() => refetch()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:border-amber-500 transition-all"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <RefreshCw className="h-7 w-7 animate-spin text-amber-500" />
                <span className="text-xs font-medium">Loading transaction records...</span>
              </div>
            ) : !data?.items || data.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
                <CreditCard className="h-12 w-12 text-slate-300 dark:text-slate-700" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Transactions Found</p>
                <p className="text-xs text-slate-500 max-w-sm text-center">
                  Vending transactions, Dynamic UPI payments, and dispense logs will stream here in real time.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 text-center w-14">S/NO</th>
                    <th className="py-2.5 px-4">TRANSACTION ID</th>
                    <th className="py-2.5 px-4">DATE & TIME</th>
                    <th className="py-2.5 px-4">ITEM / MACHINE</th>
                    <th className="py-2.5 px-4 text-center">QTY</th>
                    <th className="py-2.5 px-4">PAYMENT TYPE</th>
                    <th className="py-2.5 px-4 text-right">AMOUNT</th>
                    <th className="py-2.5 px-4 text-center">STATUS</th>
                    <th className="py-2.5 px-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                  {data.items.map((t, index) => (
                    <tr
                      key={t.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* S/NO */}
                      <td className="py-3 px-4 text-center font-bold text-slate-400 dark:text-slate-500">
                        {((page - 1) * pageSize) + index + 1}
                      </td>

                      {/* Transaction ID code badge */}
                      <td className="py-3 px-4">
                        <code className="text-xs font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                          {t.transaction_id}
                        </code>
                      </td>

                      {/* Date & Time with Clock */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 text-xs">
                          <Clock size={13} className="text-slate-400 shrink-0" />
                          <span>
                            {new Date(t.timestamp).toLocaleString('en-IN', {
                              month: 'short',
                              day: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                              hour12: false,
                            })}
                          </span>
                        </div>
                      </td>

                      {/* Item & Machine Details */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {t.product?.name || 'Standard Item'}
                          </span>
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                            MID: {t.machine?.machine_id || '-'} • Coil #{t.spring_number || '-'}
                          </span>
                        </div>
                      </td>

                      {/* Quantity */}
                      <td className="py-3 px-4 text-center font-bold text-slate-900 dark:text-white">
                        {t.quantity || 1}
                      </td>

                      {/* Payment Type Badge */}
                      <td className="py-3 px-4">
                        {getPaymentBadge(t.payment_type)}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-4 text-right">
                        <span className="text-sm font-black text-slate-900 dark:text-white">
                          ₹{Number(t.amount).toFixed(2)}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-4 text-center">
                        {getStatusBadge(t.status)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        {t.status !== 'REFUNDED' && (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(t)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="Issue Refund"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Table Bottom Pagination Bar matching coffee_vending */}
          {data?.pagination && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="text-slate-500 font-medium">
                Showing{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {((page - 1) * pageSize) + 1}
                </span>{' '}
                -{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {Math.min(page * pageSize, data.pagination.total)}
                </span>{' '}
                of{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {data.pagination.total}
                </span>{' '}
                records
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                </select>

                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                >
                  Previous
                </button>
                <span className="px-2 font-bold text-slate-800 dark:text-slate-200">{page}</span>
                <button
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Refund Dialog Modal */}
        {refundTarget && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-amber-500">
                  <RotateCcw className="h-5 w-5" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Authorize Transaction Refund
                  </h3>
                </div>
                <button
                  onClick={() => setRefundTarget(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1 text-slate-600 dark:text-slate-300">
                  <div>Txn ID: <code className="font-mono text-teal-600 dark:text-teal-400 font-bold">{refundTarget.transaction_id}</code></div>
                  <div>Machine: <span className="font-semibold text-slate-900 dark:text-white">{refundTarget.machine?.machine_name}</span></div>
                  <div>Amount: <span className="font-bold text-amber-500 text-sm">₹{Number(refundTarget.amount).toFixed(2)}</span></div>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Reason for Refund
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Spiral motor rotation jam / Drop sensor timeout"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRefundTarget(null)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={refundMutation.isPending}
                    onClick={() =>
                      refundMutation.mutate({
                        id: refundTarget.id,
                        reason: refundReason || 'Manual Admin Refund',
                      })
                    }
                    className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl disabled:opacity-50 transition shadow"
                  >
                    {refundMutation.isPending ? 'Processing...' : 'Confirm Refund'}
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
