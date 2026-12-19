'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Calendar,
  Download,
  IndianRupee,
  X,
  Filter,
  Eye,
  Check,
  AlertTriangle,
  ChevronDown,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { SpiralIcon } from '../../components/common/SpiralIcon';
import { useAuth } from '../../providers/AuthProvider';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../lib/constants';

interface MultiSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

function MultiSelectCheckboxDropdown({
  placeholder,
  options,
  selectedValues,
  onChange,
  searchable = false,
  searchPlaceholder = 'Filter options...',
  emptyText = 'No options available',
}: {
  placeholder: string;
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [innerSearch, setInnerSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const filteredOptions = useMemo(() => {
    const q = innerSearch.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, innerSearch]);

  const toggleValue = (val: string) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const buttonText = useMemo(() => {
    if (selectedValues.length === 0) return placeholder;
    if (selectedValues.length === 1) {
      return options.find((o) => o.value === selectedValues[0])?.label || selectedValues[0];
    }
    if (selectedValues.length <= 2) {
      return selectedValues
        .map((val) => options.find((o) => o.value === val)?.label || val)
        .join(', ');
    }
    return `${placeholder.replace(/^All\s+/i, '')} (${selectedValues.length})`;
  }, [selectedValues, options, placeholder]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center justify-between gap-2 h-9 px-3 rounded-xl border text-xs font-semibold transition-all min-w-[140px] max-w-[230px] ${
          selectedValues.length > 0
            ? 'border-amber-500/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-500/50'
        }`}
      >
        <span className="truncate">{buttonText}</span>
        <div className="flex items-center gap-1 shrink-0">
          {selectedValues.length > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black">
              {selectedValues.length}
            </span>
          )}
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1.5 z-50 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-2 space-y-1.5">
          {/* Header Actions */}
          <div className="flex items-center justify-between px-1.5 py-1 border-b border-slate-100 dark:border-slate-800 text-[11px]">
            <button
              type="button"
              onClick={() => onChange(options.map((o) => o.value))}
              disabled={options.length === 0 || selectedValues.length === options.length}
              className="font-bold text-teal-600 dark:text-teal-400 hover:underline disabled:opacity-40"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              disabled={selectedValues.length === 0}
              className="font-bold text-slate-500 hover:text-red-500 disabled:opacity-40"
            >
              Clear
            </button>
          </div>

          {/* Optional Search Input */}
          {searchable && (
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={innerSearch}
                onChange={(e) => setInnerSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          {/* Checkbox Options */}
          <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
            {filteredOptions.length === 0 ? (
              <div className="py-4 text-center text-[11px] text-slate-400">{emptyText}</div>
            ) : (
              filteredOptions.map((opt) => {
                const isChecked = selectedValues.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition ${
                      isChecked
                        ? 'bg-amber-500/10 text-slate-900 dark:text-white font-bold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleValue(opt.value)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-amber-500 focus:ring-amber-500 cursor-pointer accent-amber-500"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate">{opt.label}</span>
                      {opt.sublabel && (
                        <span className="block text-[10px] font-mono text-slate-400 truncate">
                          {opt.sublabel}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const STATUS_OPTIONS: MultiSelectOption[] = [
  { value: 'SUCCESS', label: 'Success' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REFUND_INITIATED', label: 'Refund Initiated' },
  { value: 'REFUNDED', label: 'Refund Success' },
  { value: 'PENDING', label: 'Pending' },
];

const PAYMENT_OPTIONS: MultiSelectOption[] = [
  { value: 'UPI', label: 'UPI' },
  { value: 'Coin', label: 'Coin' },
  { value: 'Cash', label: 'Cash' },
  { value: 'Free', label: 'Free' },
  { value: 'RFID', label: 'RFID / Access' },
];

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin =
    currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';
  const canViewTransactions = isSuperAdmin || hasPermission(PERMISSIONS.TRANSACTION_VIEW);
  const canRefundTransactions = isSuperAdmin || hasPermission(PERMISSIONS.TRANSACTION_REFUND);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedMachineIds, setSelectedMachineIds] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedPaymentTypes, setSelectedPaymentTypes] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [datePreset, setDatePreset] = useState('All');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // SSA Detail Slide-over Modal State
  const [selectedTxn, setSelectedTxn] = useState<TransactionItem | null>(null);

  // Refund Modal State
  const [refundTarget, setRefundTarget] = useState<TransactionItem | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<'csv' | 'pdf' | null>(null);

  // Fetch user-accessible machines list for filter dropdown
  const { data: machinesData } = useQuery({
    queryKey: ['machines-filter-list'],
    queryFn: () => vendingService.listMachines({ limit: 100 }),
    enabled: canViewTransactions,
  });

  const machineOptions: MultiSelectOption[] = useMemo(() => {
    return (machinesData?.items || []).map((m) => ({
      value: String(m.id),
      label: m.machine_name,
      sublabel: m.machine_id,
    }));
  }, [machinesData]);

  const dateRange = useMemo(() => {
    const now = new Date();
    if (datePreset === 'Today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      return { startDate: start.toISOString(), endDate: end.toISOString() };
    }
    if (datePreset === '7 Days') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return { startDate: start.toISOString(), endDate: now.toISOString() };
    }
    if (datePreset === '30 Days') {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return { startDate: start.toISOString(), endDate: now.toISOString() };
    }
    return { startDate: undefined, endDate: undefined };
  }, [datePreset]);

  // Fetch transactions with pagination, hierarchy scoping & multi-select filters
  const { data, isLoading, refetch } = useQuery({
    queryKey: [
      'transactions',
      {
        page,
        pageSize,
        selectedMachineIds,
        selectedStatuses,
        selectedPaymentTypes,
        debouncedSearch,
        datePreset,
      },
    ],
    queryFn: () =>
      vendingService.listTransactions({
        page,
        limit: pageSize,
        machineIds: selectedMachineIds.length > 0 ? selectedMachineIds.join(',') : undefined,
        statuses: selectedStatuses.length > 0 ? selectedStatuses.join(',') : undefined,
        paymentTypes: selectedPaymentTypes.length > 0 ? selectedPaymentTypes.join(',') : undefined,
        search: debouncedSearch || undefined,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      }),
    enabled: canViewTransactions,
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
    setDebouncedSearch('');
    setSelectedMachineIds([]);
    setSelectedStatuses([]);
    setSelectedPaymentTypes([]);
    setDatePreset('All');
    setPage(1);
  };

  const isFilterActive =
    search !== '' ||
    selectedMachineIds.length > 0 ||
    selectedStatuses.length > 0 ||
    selectedPaymentTypes.length > 0 ||
    datePreset !== 'All';

  const getProductName = (t: TransactionItem) =>
    t.product?.name ||
    (t.item_number
      ? `Item #${t.item_number}`
      : t.spring_number
        ? `Spiral #${t.spring_number}`
        : 'Standard Item');

  const getProductCode = (t: TransactionItem) =>
    t.product?.product_code ||
    (t.item_number ? `ITEM-${t.item_number}` : t.spring_number ? `SPIRAL-${t.spring_number}` : '—');

  const getVendingStatus = (t: TransactionItem): 'Success' | 'Failed' | 'Pending' => {
    const vs = String(t.vending_status || '').toUpperCase();
    const ps = String(t.status || '').toUpperCase();
    if (vs === 'DISPENSED' || vs === 'SUCCESS' || (!vs && ps === 'SUCCESS')) {
      return 'Success';
    }
    if (
      ['DISPENSE_FAILED', 'FAILED', 'FAILURE'].includes(vs) ||
      ['FAILED', 'FAILURE', 'DISPENSE_FAILED', 'REFUNDED', 'REFUND_SUCCESS', 'REFUND_INITIATED', 'REFUND_FAILED'].includes(ps)
    ) {
      return 'Failed';
    }
    return 'Pending';
  };

  const getPaymentStatus = (
    t: TransactionItem
  ): 'Success' | 'Failed' | 'Refund Initiated' | 'Refund Success' | 'Pending' => {
    const ps = String(t.status || '').toUpperCase();
    if (ps === 'REFUNDED' || ps === 'REFUND_SUCCESS') return 'Refund Success';
    if (ps === 'REFUND_INITIATED') return 'Refund Initiated';
    if (ps === 'FAILED' || ps === 'FAILURE' || ps === 'REFUND_FAILED') return 'Failed';
    if (ps === 'SUCCESS' || ps === 'DISPENSED' || ps === 'PAID') return 'Success';
    return 'Pending';
  };

  const isRefundEligible = (t: TransactionItem) => {
    const isUpi = String(t.payment_type || '').toUpperCase().includes('UPI');
    const ps = String(t.status || '').toUpperCase();
    const isFailed =
      getVendingStatus(t) === 'Failed' ||
      ['FAILED', 'FAILURE', 'DISPENSE_FAILED', 'REFUND_FAILED'].includes(ps);
    const isAlreadyRefunded = ['REFUNDED', 'REFUND_SUCCESS', 'REFUND_INITIATED'].includes(ps);
    return isUpi && isFailed && !isAlreadyRefunded && Number(t.amount) > 0;
  };

  const getAutoRefundInfo = (t: TransactionItem) => {
    const ps = String(t.status || '').toUpperCase();
    const isManual = String(t.error_reason || '').toLowerCase().includes('manual');
    const refundAmt = Number(t.refund_amount || t.amount || 0).toFixed(2);
    const isUpi = String(t.payment_type || '').toUpperCase().includes('UPI');

    if (ps === 'REFUND_INITIATED') {
      return {
        text: `Initiated (₹${refundAmt})`,
        shortText: 'Initiated',
        variant: 'initiated' as const,
        canTrigger: false,
      };
    }
    if (ps === 'REFUNDED' || ps === 'REFUND_SUCCESS') {
      return {
        text: `${isManual ? 'Manual' : 'Success'} (₹${refundAmt})`,
        shortText: isManual ? 'Manual' : 'Yes',
        variant: 'success' as const,
        canTrigger: false,
      };
    }
    if (ps === 'REFUND_FAILED') {
      return {
        text: 'Failed',
        shortText: 'Failed',
        variant: 'failed' as const,
        canTrigger: isUpi && Number(t.amount) > 0,
      };
    }
    if (getVendingStatus(t) === 'Failed' && isUpi && Number(t.amount) > 0) {
      return {
        text: 'Pending',
        shortText: 'Pending',
        variant: 'pending' as const,
        canTrigger: true,
      };
    }
    return {
      text: '—',
      shortText: 'No',
      variant: 'none' as const,
      canTrigger: false,
    };
  };

  const formatTxnTime = (timestamp: string) =>
    new Date(timestamp).toLocaleString('en-IN', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

  const fetchAllFilteredForExport = async (): Promise<{ items: TransactionItem[]; total: number }> => {
    const res = await vendingService.listTransactions({
      page: 1,
      limit: 1000,
      machineIds: selectedMachineIds.length > 0 ? selectedMachineIds.join(',') : undefined,
      statuses: selectedStatuses.length > 0 ? selectedStatuses.join(',') : undefined,
      paymentTypes: selectedPaymentTypes.length > 0 ? selectedPaymentTypes.join(',') : undefined,
      search: debouncedSearch || undefined,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
    });
    return {
      items: res?.items || [],
      total: res?.pagination?.total ?? (res?.items?.length || 0),
    };
  };

  // Export Excel (CSV) handler
  const handleExportCSV = async () => {
    setExportingType('csv');
    try {
      const { items, total } = await fetchAllFilteredForExport();
      if (items.length === 0) {
        showNotice('No transactions available to export.');
        return;
      }

      const headers = [
        'SN',
        'Transaction ID',
        'Machine ID',
        'Time',
        'Product',
        'Item Code',
        'Amount (INR)',
        'Payment Type',
        'Vending Status',
        'Payment Status',
        'Automatic Refund',
      ];
      const rows = items.map((t, idx) => [
        Math.max(1, total - idx),
        t.transaction_id,
        t.machine?.machine_id || `M-${t.machine_id}`,
        formatTxnTime(t.timestamp),
        getProductName(t),
        getProductCode(t),
        Number(t.amount).toFixed(2),
        t.payment_type || 'UPI',
        getVendingStatus(t),
        getPaymentStatus(t),
        getAutoRefundInfo(t).text,
      ]);

      const csvLines = [
        headers.join(','),
        ...rows.map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
        ),
      ].join('\n');

      const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `caresago_transactions_${Date.now()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showNotice(`Exported ${items.length} transactions to Excel (CSV).`);
    } catch {
      showNotice('Failed to export Excel (CSV).');
    } finally {
      setExportingType(null);
    }
  };

  // Export PDF handler
  const handleExportPDF = async () => {
    setExportingType('pdf');
    try {
      const { items, total } = await fetchAllFilteredForExport();
      if (items.length === 0) {
        showNotice('No transactions available to export.');
        return;
      }

      const { jsPDF } = await import('jspdf');
      const autoTableModule = await import('jspdf-autotable');
      const autoTable = autoTableModule.default;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      doc.setFontSize(14);
      doc.text('CareSago Transactions Report', 28, 32);
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')}  |  Total Records: ${total}`,
        28,
        48
      );

      const tableRows = items.map((t, idx) => [
        String(Math.max(1, total - idx)),
        `${t.transaction_id}\n${t.machine?.machine_id || `M-${t.machine_id}`}`,
        formatTxnTime(t.timestamp),
        `${getProductName(t)}\n${getProductCode(t)}`,
        `INR ${Number(t.amount).toFixed(2)}`,
        t.payment_type || 'UPI',
        getVendingStatus(t),
        getPaymentStatus(t),
        getAutoRefundInfo(t).text.replace('₹', 'INR '),
      ]);

      autoTable(doc, {
        startY: 60,
        margin: { left: 28, right: 28 },
        head: [
          [
            'SN',
            'Transaction ID / Machine ID',
            'Time',
            'Product / Item Code',
            'Amount',
            'Payment Type',
            'Vending Status',
            'Payment Status',
            'Automatic Refund',
          ],
        ],
        body: tableRows,
        styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
        headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold' },
        columnStyles: {
          0: { halign: 'center', cellWidth: 32 },
          4: { halign: 'right' },
          5: { halign: 'center' },
          6: { halign: 'center' },
          7: { halign: 'center' },
          8: { halign: 'center' },
        },
      });

      doc.save(`caresago_transactions_${Date.now()}.pdf`);
      showNotice(`Exported ${items.length} transactions to PDF.`);
    } catch {
      showNotice('Failed to export PDF report.');
    } finally {
      setExportingType(null);
    }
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

  const getVendingStatusBadge = (t: TransactionItem) => {
    const label = getVendingStatus(t);
    if (label === 'Success') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
          <CheckCircle2 size={12} /> Success
        </span>
      );
    }
    if (label === 'Failed') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20">
          <XCircle size={12} /> Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-500/10 border border-blue-500/20">
        <Clock size={12} /> Pending
      </span>
    );
  };

  const getPaymentStatusBadge = (t: TransactionItem) => {
    const label = getPaymentStatus(t);
    if (label === 'Success') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
          <CheckCircle2 size={12} /> Success
        </span>
      );
    }
    if (label === 'Refund Success') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 bg-teal-500/10 border border-teal-500/20">
          <RotateCcw size={12} /> Refund Success
        </span>
      );
    }
    if (label === 'Refund Initiated') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20">
          <RotateCcw size={12} /> Refund Initiated
        </span>
      );
    }
    if (label === 'Pending') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-500/10 border border-blue-500/20">
          <Clock size={12} /> Pending
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20">
        <XCircle size={12} /> Failed
      </span>
    );
  };

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight m-0">
                  Transactions
                </h1>
                {canViewTransactions && data?.pagination && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                    Total: {data.pagination.total}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time Vending, Sales, Refunds and Warnings
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={exportingType !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
              <span>{exportingType === 'csv' ? 'Exporting...' : 'Export Excel (CSV)'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={exportingType !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <FileText className="h-4 w-4 text-red-500" />
              <span>{exportingType === 'pdf' ? 'Exporting...' : 'Export PDF'}</span>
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
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-visible">
          {/* Multi-Criteria Filter Toolbar */}
          <div className="p-3 rounded-t-2xl border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-3 items-start md:items-center justify-between bg-slate-50/50 dark:bg-slate-800/20 backdrop-blur-md">
            <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto">
              {/* Search Box */}
              <div className="relative w-full md:w-64 group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-amber-500 transition-colors" />
                <input
                  type="text"
                  placeholder="Search Txn ID, UTR, Machine, Item..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-500 transition-all shadow-inner"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    title="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Multi-Select Machine Checkbox Filter */}
              <MultiSelectCheckboxDropdown
                placeholder="All Machines"
                options={machineOptions}
                selectedValues={selectedMachineIds}
                onChange={(next) => {
                  setSelectedMachineIds(next);
                  setPage(1);
                }}
                searchable
                searchPlaceholder="Filter your machines..."
                emptyText="No assigned machines found"
              />

              {/* Multi-Select Status Checkbox Filter */}
              <MultiSelectCheckboxDropdown
                placeholder="All Statuses"
                options={STATUS_OPTIONS}
                selectedValues={selectedStatuses}
                onChange={(next) => {
                  setSelectedStatuses(next);
                  setPage(1);
                }}
              />

              {/* Multi-Select Payment Type Checkbox Filter */}
              <MultiSelectCheckboxDropdown
                placeholder="All Payments"
                options={PAYMENT_OPTIONS}
                selectedValues={selectedPaymentTypes}
                onChange={(next) => {
                  setSelectedPaymentTypes(next);
                  setPage(1);
                }}
              />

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
            {!canViewTransactions ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <AlertTriangle className="h-9 w-9 text-amber-500" />
                <div className="text-center space-y-1">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Permission Required
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm">
                    You do not have permission (TRANSACTION_VIEW) to view transaction records.
                  </p>
                </div>
              </div>
            ) : isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <RefreshCw className="h-7 w-7 animate-spin text-amber-500" />
                <span className="text-xs font-medium">Loading transaction records...</span>
              </div>
            ) : !data?.items || data.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <CreditCard className="h-9 w-9 text-slate-300 dark:text-slate-700" />
                <div className="text-center space-y-1">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {isFilterActive ? 'No Matching Transactions Found' : 'No Transactions Recorded'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm">
                    {isFilterActive
                      ? 'No transactions match your current search or selected machine, status, payment, or date filters.'
                      : 'Real transactions from your accessible vending machines and verified payment webhooks will appear here automatically.'}
                  </p>
                </div>
                {isFilterActive && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-bold hover:bg-amber-500/20 transition"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset All Filters</span>
                  </button>
                )}
              </div>
            ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 text-center w-16">SN</th>
                        <th className="py-2.5 px-4">TRANSACTION ID</th>
                        <th className="py-2.5 px-4">TIME</th>
                        <th className="py-2.5 px-4">PRODUCT</th>
                        <th className="py-2.5 px-4 text-right">AMOUNT</th>
                        <th className="py-2.5 px-4 text-center">PAYMENT TYPE</th>
                        <th className="py-2.5 px-4 text-center">VENDING STATUS</th>
                        <th className="py-2.5 px-4 text-center">PAYMENT STATUS</th>
                        <th className="py-2.5 px-4 text-center">AUTOMATIC REFUND</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                      {data.items.map((t, index) => {
                        const totalCount = data.pagination?.total ?? data.items.length;
                        const serialNumber = Math.max(1, totalCount - ((page - 1) * pageSize) - index);
                        const autoRefund = getAutoRefundInfo(t);

                        return (
                          <tr
                            key={t.id}
                            onClick={() => setSelectedTxn(t)}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                          >
                            {/* SN (Higher count for recent transaction) */}
                            <td className="py-3 px-4 text-center font-bold text-slate-500 dark:text-slate-400 font-mono">
                              #{serialNumber}
                            </td>

                            {/* Transaction ID with Machine ID underneath in small */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5">
                                <code className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-md border border-teal-500/20 group-hover:border-teal-500/50 transition">
                                  {t.transaction_id}
                                </code>
                                <Eye className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition shrink-0" />
                              </div>
                              <span className="text-[10px] font-mono text-slate-400 block mt-1">
                                {t.machine?.machine_id || `M-${t.machine_id}`}
                              </span>
                            </td>

                            {/* Time */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 text-xs whitespace-nowrap">
                                <Clock size={13} className="text-slate-400 shrink-0" />
                                <span>{formatTxnTime(t.timestamp)}</span>
                              </div>
                            </td>

                            {/* Product (Exact name + Item Code underneath) */}
                            <td className="py-3 px-4">
                              <span className="font-bold text-slate-900 dark:text-white block truncate max-w-[180px]">
                                {getProductName(t)}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 block mt-0.5">
                                {getProductCode(t)}
                              </span>
                            </td>

                            {/* Amount */}
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                ₹{Number(t.amount).toFixed(2)}
                              </span>
                            </td>

                            {/* Payment Type */}
                            <td className="py-3 px-4 text-center">
                              {getPaymentBadge(t.payment_type)}
                            </td>

                            {/* Vending Status (Success / Failed) */}
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              {getVendingStatusBadge(t)}
                            </td>

                            {/* Payment Status (Success / Failed / Refund Initiated / Refund Success) */}
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              {getPaymentStatusBadge(t)}
                            </td>

                            {/* Automatic Refund */}
                            <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              {autoRefund.variant === 'success' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 bg-teal-500/10 border border-teal-500/20">
                                  <RotateCcw className="h-3 w-3" /> {autoRefund.text}
                                </span>
                              )}
                              {autoRefund.variant === 'initiated' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20">
                                  <Clock className="h-3 w-3" /> {autoRefund.text}
                                </span>
                              )}
                              {autoRefund.variant === 'failed' && (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20">
                                    Failed
                                  </span>
                                  {canRefundTransactions && autoRefund.canTrigger && (
                                    <button
                                      type="button"
                                      onClick={() => setRefundTarget(t)}
                                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 border border-amber-500/30 transition cursor-pointer"
                                    >
                                      Retry
                                    </button>
                                  )}
                                </div>
                              )}
                              {autoRefund.variant === 'pending' && (
                                canRefundTransactions ? (
                                  <button
                                    type="button"
                                    onClick={() => setRefundTarget(t)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 border border-amber-500/30 transition cursor-pointer"
                                    title="Trigger Refund"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Refund</span>
                                  </button>
                                ) : (
                                  <span className="text-xs font-semibold text-slate-400">Pending</span>
                                )
                              )}
                              {autoRefund.variant === 'none' && (
                                <span className="text-xs font-semibold text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
            )}
          </div>

          {/* Table Bottom Pagination Bar */}
          {data?.pagination && data.pagination.total > 0 && (
            <div className="px-4 py-3 rounded-b-2xl border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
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
                  <option value={5}>5 / page</option>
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
                <span className="px-2 font-bold text-slate-800 dark:text-slate-200">
                  Page {page} of {Math.max(1, data.pagination.totalPages)}
                </span>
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

        {/* SSA Detailed View Slide-over Modal */}
        {selectedTxn && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-base text-slate-900 dark:text-white m-0">
                      Transaction Audit (SSA Details)
                    </h3>
                    <p className="text-[11px] text-slate-400 m-0">
                      Full Single System Architecture ledger inspection
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedTxn(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                {/* Status Hero Card */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-black text-slate-400 tracking-wider block">
                      Transaction ID
                    </span>
                    <span className="text-base font-mono font-black text-teal-600 dark:text-teal-400">
                      {selectedTxn.transaction_id}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-black text-slate-400 tracking-wider block">
                      Total Amount
                    </span>
                    <span className="text-xl font-black text-slate-900 dark:text-white">
                      ₹{Number(selectedTxn.amount).toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Grid Details */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Machine Credential
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white block text-sm">
                      {selectedTxn.machine?.machine_id || `M-${selectedTxn.machine_id}`}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block mt-0.5">
                      {selectedTxn.machine?.machine_name || 'Vending Machine'}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Dispensed Item
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white block text-sm truncate">
                      {selectedTxn.product?.name ||
                        (selectedTxn.item_number
                          ? `Item #${selectedTxn.item_number}`
                          : 'Selected Item')}
                    </span>
                    <span className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold block mt-0.5 flex items-center gap-1">
                      <SpiralIcon className="h-3 w-3" />
                      Spiral #{selectedTxn.spring_number || '1'} • Item #{selectedTxn.item_number || selectedTxn.spring_number || '1'} • Qty: {selectedTxn.quantity || 1}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Payment Channel
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      {getPaymentBadge(selectedTxn.payment_type)}
                      <span className="text-slate-600 dark:text-slate-400 font-semibold text-xs">
                        {selectedTxn.payment_type}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Vending &amp; Payment Status
                    </span>
                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      {getVendingStatusBadge(selectedTxn)}
                      {getPaymentStatusBadge(selectedTxn)}
                    </div>
                  </div>
                </div>

                {/* Payment Reference & Timestamp */}
                {(Boolean(selectedTxn.utr_no?.trim()) || selectedTxn.timestamp) && (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                    {selectedTxn.utr_no?.trim() && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">UTR Number:</span>
                        <code className="font-mono font-bold text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/20">
                          {selectedTxn.utr_no.trim()}
                        </code>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">Transaction Time:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {formatTxnTime(selectedTxn.timestamp)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Refund Status */}
                {(selectedTxn.status === 'REFUNDED' ||
                  selectedTxn.status === 'REFUND_SUCCESS' ||
                  selectedTxn.status === 'REFUND_INITIATED') && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs">
                    <span className="font-bold block">
                      {selectedTxn.status === 'REFUND_INITIATED' ? 'Refund Initiated' : 'Refund Processed'}
                    </span>
                    <span className="text-[11px]">
                      {selectedTxn.error_reason || 'Ledger credited back to customer account.'}
                    </span>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                <div>
                  {canRefundTransactions && isRefundEligible(selectedTxn) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedTxn;
                        setSelectedTxn(null);
                        setRefundTarget(target);
                      }}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs transition flex items-center gap-1.5 shadow cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Issue Refund</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTxn(null)}
                  className="px-5 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl font-bold text-xs transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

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
