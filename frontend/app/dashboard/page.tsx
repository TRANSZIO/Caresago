'use client';

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../providers/AuthProvider';
import { usePermission } from '../../hooks/usePermission';
import { vendingService } from '../../services/vending.service';
import { PERMISSIONS, isMachineHeartbeatLive } from '../../lib/constants';
import { SpiralIcon } from '../../components/common/SpiralIcon';
import { MachineIcon } from '../../components/common/MachineIcon';
import {
  AutoScrollRankingCard,
  SalesTrendGraph,
  PaymentMethodBreakdownCard,
  VennHealthDiagram,
  DowntimeRatioCard,
} from '../../components/dashboard/DashboardCharts';
import {
  Package,
  ShoppingCart,
  AlertTriangle,
  Plus,
  RefreshCw,
  ArrowUpRight,
  TrendingUp,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  ChevronRight,
  Sliders,
  DollarSign,
  Activity,
} from 'lucide-react';

export default function DashboardPage() {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [trendDays, setTrendDays] = useState<number>(14);

  const isSuperAdmin =
    user?.roles?.includes('SUPER_ADMIN') || user?.username?.toLowerCase() === 'superadmin';
  const canViewMachines = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_VIEW);
  const canViewTransactions = isSuperAdmin || hasPermission(PERMISSIONS.TRANSACTION_VIEW);
  const canViewErrors = isSuperAdmin || hasPermission(PERMISSIONS.ERROR_VIEW);

  // Heartbeat ticker (2s resolution so dynamic timeouts e.g. 30s -> 40s flip cleanly)
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Machines Summary (up to 100 for accurate online/offline totals, scoped by user & machine)
  const {
    data: machinesData,
    isLoading: isLoadingMachines,
    refetch: refetchMachines,
  } = useQuery({
    queryKey: ['dashboard-machines', user?.id],
    queryFn: () => vendingService.listMachines({ limit: 100 }),
    enabled: Boolean(user?.id) && canViewMachines,
  });

  // Fetch Transactions Summary (scoped by user & machine hierarchy)
  const {
    data: transactionsData,
    isLoading: isLoadingTxns,
    refetch: refetchTxns,
  } = useQuery({
    queryKey: ['dashboard-transactions', user?.id],
    queryFn: () => vendingService.listTransactions({ limit: 15 }),
    enabled: Boolean(user?.id) && canViewTransactions,
  });

  // Fetch Active Errors Summary only (scoped by user & machine)
  const { data: errorsData, refetch: refetchErrors } = useQuery({
    queryKey: ['dashboard-errors', user?.id],
    queryFn: () => vendingService.listErrors({ limit: 5, status: 'ACTIVE' }),
    enabled: Boolean(user?.id) && canViewErrors,
  });

  // Fetch Unified User & Machine-Scoped Dashboard Analytics
  const {
    data: analyticsData,
    isLoading: isLoadingAnalytics,
    refetch: refetchAnalytics,
  } = useQuery({
    queryKey: ['dashboard-analytics', user?.id, trendDays],
    queryFn: () => vendingService.getDashboardAnalytics(trendDays),
    enabled: Boolean(user?.id) && (canViewMachines || canViewTransactions),
  });

  const handleRefreshAll = () => {
    if (canViewMachines) refetchMachines();
    if (canViewTransactions) refetchTxns();
    if (canViewErrors) refetchErrors();
    if (canViewMachines || canViewTransactions) refetchAnalytics();
  };

  const isMachineLive = (
    lastHeartbeat?: string | null,
    status?: string,
    heartbeatTimeSeconds?: number | null
  ) => isMachineHeartbeatLive(lastHeartbeat, status, heartbeatTimeSeconds, currentTime);

  const machines = machinesData?.items || [];
  const transactions = transactionsData?.items || [];
  const activeErrors = (errorsData?.items || []).filter((e) => e.status === 'ACTIVE');
  const activeAlertsCount =
    errorsData?.pagination?.total !== undefined ? errorsData.pagination.total : activeErrors.length;

  // Metrics calculations
  const totalMachines = machinesData?.pagination?.total ?? machines.length;
  const onlineMachinesCount = machines.filter((m) =>
    isMachineLive(m.last_heartbeat, m.status, m.config?.heartbeat_time)
  ).length;
  const offlineMachinesCount = totalMachines > 0 ? Math.max(0, totalMachines - onlineMachinesCount) : 0;

  const grossRevenue =
    transactionsData?.summary?.grossRevenue ??
    transactions.reduce((acc, t) => {
      return ['SUCCESS', 'DISPENSED', 'PAID', 'REFUNDED'].includes(String(t.status).toUpperCase())
        ? acc + Number(t.amount || 0)
        : acc;
    }, 0);

  const refundedAmount =
    transactionsData?.summary?.refundedAmount ??
    transactions.reduce((acc, t) => {
      if (String(t.status).toUpperCase() === 'REFUNDED') {
        const refAmt = Number(t.refund_amount || 0);
        return acc + (refAmt > 0 ? refAmt : Number(t.amount || 0));
      }
      return acc + Number(t.refund_amount || 0);
    }, 0);

  const netRevenue =
    transactionsData?.summary?.netRevenue ?? Math.max(0, grossRevenue - refundedAmount);

  const successfulTxnsCount =
    transactionsData?.summary?.successCount ??
    transactions.filter((t) => ['SUCCESS', 'DISPENSED', 'PAID'].includes(String(t.status).toUpperCase())).length;

  return (
    <AppLayout>
      <div className="w-full space-y-6 pb-8">
        {/* Top Hero Banner (VendSago Operations - No duplicate Dashboard header) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-teal-900 via-slate-900 to-[#0c121e] border border-teal-500/20 p-6 md:p-8 text-white shadow-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              {/* <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-300 text-xs font-bold uppercase tracking-wider">
                <Activity className="h-3.5 w-3.5 text-teal-400 animate-pulse" />
                Live Operations Center
              </div> */}
              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white m-0">
                Welcome, {(user as any)?.full_name || (user as any)?.fullName || user?.username || 'Operator'}
              </h1>
              <p className="text-slate-300 text-xs md:text-sm max-w-xl">
                "Check machine availability, spiral stock, sales, and alerts — all from one dashboard."
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <button
                onClick={handleRefreshAll}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white text-xs font-bold transition backdrop-blur cursor-pointer"
                title="Refresh Metrics"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              {/* <Link
                href="/machines/create"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 text-xs font-bold transition shadow-lg cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Create a New Machine</span>
              </Link> */}
            </div>
          </div>
        </div>

        {/* 5 Primary Operational Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Machines Fleet */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Total Machines
              </span>
              <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <MachineIcon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {totalMachines}
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                {onlineMachinesCount} Online
              </span>
              <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
                <span className="h-2 w-2 rounded-full bg-slate-400" />
                {offlineMachinesCount} Offline
              </span>
            </div>
          </div>

          {/* Card 2: Gross Revenue */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Gross Revenue
              </span>
              <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                ₹{grossRevenue.toFixed(2)}
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>{successfulTxnsCount} paid dispenses</span>
              <Link href="/transactions" className="text-sky-600 dark:text-sky-400 font-bold hover:underline">
                View Ledger
              </Link>
            </div>
          </div>

          {/* Card 3: Net Revenue */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Net Revenue
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                ₹{netRevenue.toFixed(2)}
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>Refunded: ₹{refundedAmount.toFixed(2)}</span>
              <Link href="/transactions" className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline">
                View Ledger
              </Link>
            </div>
          </div>

          {/* Card 3: Total Transactions */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Dispense Orders
              </span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <ShoppingCart className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {transactionsData?.pagination?.total ?? transactions.length}
              </span>
              <span className="text-xs text-slate-400 font-medium">total orders</span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                {successfulTxnsCount} successful
              </span>
              <Link href="/transactions" className="text-amber-600 dark:text-amber-400 font-bold hover:underline">
                All Orders
              </Link>
            </div>
          </div>

          {/* Card 4: Alarms & Warnings */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Alarms - Warnings
              </span>
              <div className="p-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {activeAlertsCount}
              </span>
              <span className="text-xs text-slate-400 font-medium">active alerts</span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className={activeAlertsCount === 0 ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>
                {activeAlertsCount === 0 ? 'All Machines Healthy' : 'Action Required'}
              </span>
              <Link href="/errors" className="text-red-600 dark:text-red-400 font-bold hover:underline">
                View Alerts
              </Link>
            </div>
          </div>
        </div>

        {/* Auto-Scrolling Top 10 Selling Products & Top 10 Selling Machines */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AutoScrollRankingCard
            title="Top 10 Selling Products"
            subtitle="Auto-scrolling top merchandise from spiral & item sales"
            icon={<Package className="h-4 w-4" />}
            accentClass="text-emerald-500"
            isLoading={isLoadingAnalytics}
            emptyLabel="No product sales recorded yet for your accessible machines."
            items={(analyticsData?.topSellingProducts || []).map((p, idx) => ({
              id: `${p.productCode}_${idx}`,
              rank: idx + 1,
              title: p.name,
              subtitle: `${p.productCode}${p.category ? ` • ${p.category}` : ''}`,
              primaryStat: `₹${p.revenue.toFixed(2)}`,
              secondaryStat: `${p.unitsSold} sold (${p.transactionCount} txns)`,
              href: p.productId ? `/products/${p.productId}/edit` : undefined,
            }))}
          />

          <AutoScrollRankingCard
            title="Top 10 Selling Machines"
            subtitle="Auto-scrolling fleet revenue & dispense leaderboard"
            icon={<MachineIcon className="h-4 w-4" />}
            accentClass="text-teal-500"
            isLoading={isLoadingAnalytics}
            emptyLabel="No machine sales recorded yet for your accessible machines."
            items={(analyticsData?.topSellingMachines || []).map((m, idx) => ({
              id: String(m.machineDbId),
              rank: idx + 1,
              title: m.machineName,
              subtitle: `${m.machineId}${m.location ? ` • ${m.location}` : ''}`,
              primaryStat: `₹${m.grossRevenue.toFixed(2)}`,
              secondaryStat: `Net ₹${m.netRevenue.toFixed(2)} • ${m.transactionCount} txns`,
              statusDot: m.isOnline ? 'online' : 'offline',
              href: `/machines/${m.machineDbId}`,
            }))}
          />
        </div>

        {/* Sales Graph & Payment Method Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <SalesTrendGraph
              data={analyticsData?.salesTrend || []}
              days={trendDays}
              onDaysChange={setTrendDays}
            />
          </div>
          <div className="lg:col-span-5">
            <PaymentMethodBreakdownCard data={analyticsData?.paymentBreakdown || []} />
          </div>
        </div>

        {/* Venn Diagram (Sales, Performance & Machine Health) & Downtime Ratio */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            <VennHealthDiagram
              venn={
                analyticsData?.vennMetrics || {
                  totalMachines: 0,
                  salesCount: 0,
                  performanceCount: 0,
                  healthCount: 0,
                  regions: {
                    onlySales: 0,
                    onlyPerformance: 0,
                    onlyHealth: 0,
                    salesAndPerformance: 0,
                    salesAndHealth: 0,
                    performanceAndHealth: 0,
                    allThree: 0,
                    inactiveCount: 0,
                  },
                }
              }
            />
          </div>
          <div className="lg:col-span-6">
            <DowntimeRatioCard
              downtime={
                analyticsData?.downtimeMetrics || {
                  connectedSeconds: 0,
                  disconnectedSeconds: 0,
                  totalSeconds: 0,
                  uptimeRatio: 0,
                  downtimeRatio: 0,
                  machines: [],
                }
              }
            />
          </div>
        </div>

      </div>
    </AppLayout>
  );
}
