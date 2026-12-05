'use client';

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../providers/AuthProvider';
import { vendingService } from '../../services/vending.service';
import { isMachineHeartbeatLive } from '../../lib/constants';
import { SpiralIcon } from '../../components/common/SpiralIcon';
import {
  Cpu,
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
  const [currentTime, setCurrentTime] = useState(Date.now());

  // Heartbeat ticker (2s resolution so dynamic timeouts e.g. 30s -> 40s flip cleanly)
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Machines Summary (up to 100 for accurate online/offline totals)
  const {
    data: machinesData,
    isLoading: isLoadingMachines,
    refetch: refetchMachines,
  } = useQuery({
    queryKey: ['dashboard-machines'],
    queryFn: () => vendingService.listMachines({ limit: 100 }),
  });

  // Fetch Transactions Summary
  const {
    data: transactionsData,
    isLoading: isLoadingTxns,
    refetch: refetchTxns,
  } = useQuery({
    queryKey: ['dashboard-transactions'],
    queryFn: () => vendingService.listTransactions({ limit: 15 }),
  });

  // Fetch Active Errors Summary only
  const { data: errorsData, refetch: refetchErrors } = useQuery({
    queryKey: ['dashboard-errors'],
    queryFn: () => vendingService.listErrors({ limit: 5, status: 'ACTIVE' }),
  });

  const handleRefreshAll = () => {
    refetchMachines();
    refetchTxns();
    refetchErrors();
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

  const totalSalesAmount =
    transactionsData?.summary?.totalRevenue ??
    transactions.reduce((acc, t) => {
      return t.status === 'SUCCESS' ? acc + Number(t.amount || 0) : acc;
    }, 0);

  const successfulTxnsCount =
    transactionsData?.summary?.successCount ??
    transactions.filter((t) => t.status === 'SUCCESS').length;

  return (
    <AppLayout>
      <div className="w-full space-y-6 pb-8">
        {/* Top Hero Banner (VendSago Operations - No duplicate Dashboard header) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-teal-900 via-slate-900 to-[#0c121e] border border-teal-500/20 p-6 md:p-8 text-white shadow-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-300 text-xs font-bold uppercase tracking-wider">
                <Activity className="h-3.5 w-3.5 text-teal-400 animate-pulse" />
                Live Operations Center
              </div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white m-0">
                Welcome back, {(user as any)?.full_name || (user as any)?.fullName || user?.username || 'Operator'}
              </h1>
              <p className="text-slate-300 text-xs md:text-sm max-w-xl">
                Machines Overall view, real-time vending, spiral inventory, and sales telemetry across your network.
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
              <Link
                href="/machines/create"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 text-xs font-bold transition shadow-lg cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Create a New Machine</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Primary Operational Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Machines Fleet */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Machines
              </span>
              <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <Cpu className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {totalMachines}
              </span>
              <span className="text-xs text-slate-400 font-medium">units</span>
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

          {/* Card 2: Revenue */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Sales Volume
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                ₹{totalSalesAmount.toFixed(2)}
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>{successfulTxnsCount} successful dispenses</span>
              <Link href="/transactions" className="text-teal-600 dark:text-teal-400 font-bold hover:underline">
                View Ledger
              </Link>
            </div>
          </div>

          {/* Card 3: Total Transactions */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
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
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">Dynamic UPI & Cash</span>
              <Link href="/transactions" className="text-amber-600 dark:text-amber-400 font-bold hover:underline">
                All Orders
              </Link>
            </div>
          </div>

          {/* Card 4: Alarms & Warnings */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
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

        {/* 2-Column Section: Machines Overall View & Quick Actions / Recent Vending */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8 cols): Machines Overall View Table */}
          <div className="lg:col-span-8 space-y-4">
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Machines Overall view
                  </h3>
                </div>
                <Link
                  href="/machines"
                  className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1"
                >
                  <span>View All Machines</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {isLoadingMachines ? (
                <div className="flex items-center justify-center py-12 text-slate-400 gap-2">
                  <RefreshCw className="h-5 w-5 animate-spin text-teal-500" />
                  <span className="text-xs">Loading machine status...</span>
                </div>
              ) : machines.length === 0 ? (
                /* Rich Default Template when 0 machines */
                <div className="p-8 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-center space-y-3 bg-slate-50/50 dark:bg-slate-800/20">
                  <div className="h-12 w-12 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
                    <Cpu className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                      Ready to Connect Your First Machine
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      No vending units onboarded yet. Create a new machine credential to enable spiral slot mapping, sensor configuration, and dynamic QR payments.
                    </p>
                  </div>
                  <Link
                    href="/machines/create"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-600 to-teal-700 text-white rounded-xl text-xs font-bold shadow transition cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create a New Machine</span>
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 px-3">MACHINE</th>
                        <th className="py-2.5 px-3">SPIRALS & STOCK</th>
                        <th className="py-2.5 px-3">LOCATION</th>
                        <th className="py-2.5 px-3 text-center">STATUS</th>
                        <th className="py-2.5 px-3 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {machines.slice(0, 5).map((m) => {
                        const isOnline = isMachineLive(
                          m.last_heartbeat,
                          m.status,
                          m.config?.heartbeat_time
                        );
                        const totalCap = m.springs?.reduce((a, s) => a + (s.capacity || 0), 0) || 0;
                        const currStock = m.springs?.reduce((a, s) => a + (s.current_stock || 0), 0) || 0;
                        const pct = totalCap > 0 ? Math.round((currStock / totalCap) * 100) : 0;

                        return (
                          <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition">
                            <td className="py-3 px-3">
                              <div className="flex flex-col">
                                <Link
                                  href={`/machines/${m.id}`}
                                  className="font-bold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition"
                                >
                                  {m.machine_name}
                                </Link>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {m.machine_id}
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <SpiralIcon className="h-3.5 w-3.5 text-teal-500 shrink-0" />
                                <div className="min-w-[100px]">
                                  <div className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5">
                                    <span>{currStock}/{totalCap}</span>
                                    <span>{pct}%</span>
                                  </div>
                                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full ${pct < 20 ? 'bg-red-500' : pct < 50 ? 'bg-amber-500' : 'bg-teal-500'}`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-3 text-slate-500 truncate max-w-[140px]">
                              {m.location || 'Site pending'}
                            </td>

                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isOnline
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                    : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                                }`}
                              >
                                {isOnline ? 'Online' : 'Offline'}
                              </span>
                            </td>

                            <td className="py-3 px-3 text-right">
                              <Link
                                href={`/machines/${m.id}`}
                                className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-teal-500 hover:text-white text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>Manage</span>
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Quick Actions Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Link
                href="/machines/create"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500 dark:hover:border-teal-500 transition shadow-sm group flex flex-col justify-between"
              >
                <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 w-fit group-hover:scale-110 transition">
                  <Plus className="h-4 w-4" />
                </div>
                <div className="mt-3">
                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                    Create a New Machine
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Deploy new smart unit
                  </span>
                </div>
              </Link>

              <Link
                href="/products/create"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500 dark:hover:border-teal-500 transition shadow-sm group flex flex-col justify-between"
              >
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 w-fit group-hover:scale-110 transition">
                  <Package className="h-4 w-4" />
                </div>
                <div className="mt-3">
                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                    Add Product
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Catalog & default price
                  </span>
                </div>
              </Link>

              <Link
                href="/transactions"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500 dark:hover:border-teal-500 transition shadow-sm group flex flex-col justify-between"
              >
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 w-fit group-hover:scale-110 transition">
                  <ShoppingCart className="h-4 w-4" />
                </div>
                <div className="mt-3">
                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                    Transactions
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Vending & refunds
                  </span>
                </div>
              </Link>

              <Link
                href="/errors"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500 dark:hover:border-teal-500 transition shadow-sm group flex flex-col justify-between"
              >
                <div className="p-2.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 w-fit group-hover:scale-110 transition">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="mt-3">
                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                    Alarms - Warnings
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Sensor & motor faults
                  </span>
                </div>
              </Link>
            </div>
          </div>

          {/* Right Column (4 cols): Recent Vending Transactions Feed */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-amber-500" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Real-time Vending
                  </h3>
                </div>
                <Link
                  href="/transactions"
                  className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  View All
                </Link>
              </div>

              {isLoadingTxns ? (
                <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                  <RefreshCw className="h-4 w-4 animate-spin text-amber-500" />
                  <span className="text-xs">Loading orders...</span>
                </div>
              ) : transactions.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <Clock className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Awaiting First Dispense
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                    Transactions and Dynamic QR dispense logs will stream here live as customers order.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {transactions.slice(0, 6).map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 dark:text-white block truncate">
                          {t.product?.name ||
                            (t.item_number
                              ? `Item #${t.item_number}`
                              : t.spring_number
                                ? `Spiral #${t.spring_number}`
                                : 'Standard Item')}
                        </span>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono mt-0.5 flex-wrap">
                          <span>{t.machine?.machine_id || 'Machine'}</span>
                          {t.product?.product_code && (
                            <>
                              <span>•</span>
                              <span className="text-teal-500 font-bold">{t.product.product_code}</span>
                            </>
                          )}
                          {(t.spring_number || t.item_number) && (
                            <>
                              <span>•</span>
                              <span>
                                {t.spring_number ? `S#${t.spring_number}` : `I#${t.item_number}`}
                              </span>
                            </>
                          )}
                          <span>•</span>
                          <span className="uppercase">{t.payment_type || 'UPI'}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-bold text-slate-900 dark:text-white block">
                          ₹{Number(t.amount).toFixed(2)}
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider ${
                            t.status === 'SUCCESS' ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          {t.status === 'SUCCESS' ? 'Success' : t.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Platform Help & Explanation Callout */}
            <div className="p-5 rounded-2xl border border-teal-500/20 bg-teal-50/50 dark:bg-teal-950/20 space-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800 dark:text-teal-300">
                <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                VendSago Operation Guidance
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Use <strong>Config Update</strong> on any machine to broadcast settings and active payment options. Sensor flags, stock limits, and price per spiral are updated directly from the machine workspace.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
