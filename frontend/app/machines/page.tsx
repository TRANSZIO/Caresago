'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { PageBreadcrumbs } from '../../components/common/PageBreadcrumbs';
import { vendingService } from '../../services/vending.service';
import { MachineItem } from '../../types/vending';
import { useAuth } from '../../providers/AuthProvider';
import {
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Trash2,
  Edit,
  Layers,
  MapPin,
  CheckCircle2,
  QrCode,
  RotateCcw,
  User as UserIcon,
  Eye,
  AlertTriangle,
  X,
} from 'lucide-react';
import { SpiralIcon } from '../../components/common/SpiralIcon';
import { MachineIcon } from '../../components/common/MachineIcon';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS, isMachineHeartbeatLive } from '../../lib/constants';
import { resolveMediaUrl } from '../../lib/media';

export default function MachinesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';
  const canCreateMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_CREATE);
  const canUpdateMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_UPDATE);
  const canDeleteMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_DELETE);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [connectionFilter, setConnectionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [productModeFilter, setProductModeFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [connectivityFilter, setConnectivityFilter] = useState('');
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Heartbeat ticker (2s) to refresh per-machine (heartbeat_time + 10s) online thresholds
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

  // Notice Message
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4500);
  };

  // Delete Modal State
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    machineId: number | null;
    machineName: string;
  }>({
    isOpen: false,
    machineId: null,
    machineName: '',
  });

  // Fetch Machines List
  const { data, isLoading, refetch } = useQuery({
    queryKey: [
      'machines',
      {
        page,
        pageSize,
        search: debouncedSearch,
        connectionFilter,
        statusFilter,
        productModeFilter,
        paymentFilter,
        connectivityFilter,
      },
    ],
    queryFn: () =>
      vendingService.listMachines({
        page,
        limit: pageSize,
        search: debouncedSearch.trim() || undefined,
        connection: connectionFilter || undefined,
        status: statusFilter || undefined,
        productMode: productModeFilter || undefined,
        paymentType: paymentFilter || undefined,
        connectivity: connectivityFilter || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: vendingService.deleteMachine,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      showNotice('Machine deactivated successfully.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to deactivate machine.');
    },
  });

  const syncConfigMutation = useMutation({
    mutationFn: (id: number) => vendingService.syncMachineConfig(id),
    onSuccess: () => {
      showNotice('Configuration update successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  const isMachineLive = (
    lastHeartbeat?: string | null,
    status?: string,
    heartbeatTimeSeconds?: number | null
  ) => isMachineHeartbeatLive(lastHeartbeat, status, heartbeatTimeSeconds, currentTime);

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <MachineIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight m-0">
                Machines
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Vending Assets Overall View
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canCreateMachine && (
              <Link
                href="/machines/create"
                className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create a New Machine
              </Link>
            )}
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
          {/* Filter Toolbar */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-3 items-start md:items-center justify-between bg-slate-50/50 dark:bg-slate-800/20 backdrop-blur-md">
            <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto">
              <div className="relative w-full md:w-60 group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-teal-500 transition-colors" />
                <input
                  type="text"
                  placeholder="Search by name, ID or location..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                  }}
                  className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-teal-500 transition-all shadow-inner"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Connection Filter: Online / Offline separate */}
              <select
                value={connectionFilter}
                onChange={(e) => {
                  setConnectionFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              >
                <option value="">All Status</option>
                <option value="ONLINE">Online</option>
                <option value="OFFLINE">Offline</option>
              </select>

              {/* Operational Status Filter: Active / Inactive separate */}
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              >
                <option value="">Machine State</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              {/* Product Mode Filter: Single / Multiproduct */}
              <select
                value={productModeFilter}
                onChange={(e) => {
                  setProductModeFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              >
                <option value="">All Modes</option>
                <option value="SINGLE">Single</option>
                <option value="MULTI">Multi</option>
              </select>

              {/* Payment Filter: Free / Payment */}
              <select
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              >
                <option value="">All Payment</option>
                <option value="FREE">Free</option>
                <option value="PAYMENT">Payment</option>
              </select>

              {/* Connectivity Filter: 4G / BLE / WIFI / LAN */}
              <select
                value={connectivityFilter}
                onChange={(e) => {
                  setConnectivityFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
              >
                <option value="">Connectivity</option>
                <option value="4G">4G</option>
                <option value="BLE">BLE</option>
                <option value="WIFI">WIFI</option>
                <option value="LAN">LAN</option>
              </select>

              {(search || connectionFilter || statusFilter || productModeFilter || paymentFilter || connectivityFilter) && (
                <button
                  onClick={() => {
                    setSearch('');
                    setDebouncedSearch('');
                    setConnectionFilter('');
                    setStatusFilter('');
                    setProductModeFilter('');
                    setPaymentFilter('');
                    setConnectivityFilter('');
                    setPage(1);
                  }}
                  className="inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  title="Clear Filters"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <RefreshCw className="h-7 w-7 animate-spin text-teal-500" />
                <span className="text-xs font-medium">Loading vending machines...</span>
              </div>
            ) : !data?.items || data.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
                <MachineIcon className="h-12 w-12 text-slate-300 dark:text-slate-700" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Machines Found</p>
                <p className="text-xs text-slate-500 max-w-sm text-center">
                  Register your first smart vending machine or adjust your search filter criteria.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 text-center w-14">S/NO</th>
                    <th className="py-2.5 px-4">MACHINE DETAILS</th>
                    <th className="py-2.5 px-4">MODEL</th>
                    <th className="py-2.5 px-4">MODE</th>
                    <th className="py-2.5 px-4">LOCATION</th>
                    <th className="py-2.5 px-4">ASSIGNED TO</th>
                    <th className="py-2.5 px-4 text-center">STATUS</th>
                    <th className="py-2.5 px-4 text-center">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                  {data.items.map((m, index) => {
                    const isOnline = isMachineLive(
                      m.last_heartbeat,
                      m.status,
                      m.config?.heartbeat_time
                    );

                    return (
                      <tr
                        key={m.id}
                        onClick={() => router.push(`/machines/${m.id}`)}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        {/* S/NO */}
                        <td className="py-3 px-4 text-center font-bold text-slate-400 dark:text-slate-500">
                          {((page - 1) * pageSize) + index + 1}
                        </td>

                        {/* Machine Details */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="relative shrink-0">
                              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-teal-600 dark:text-teal-400 overflow-hidden">
                                {m.image_url ? (
                                  <img
                                    src={resolveMediaUrl(m.image_url)}
                                    alt={m.machine_name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <MachineIcon className="h-4 w-4" />
                                )}
                              </div>
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${
                                  isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                                }`}
                                title={isOnline ? 'Online' : 'Offline'}
                              />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-slate-900 dark:text-white truncate">
                                {m.machine_name}
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 font-mono">
                                <QrCode className="h-3 w-3 text-slate-400" />
                                <span>{m.machine_id}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Machine Type & Model */}
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 w-fit">
                              {m.machine_type || 'VNDUPI'}
                            </span>
                          </div>
                        </td>

                        {/* Mode */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
                              {m.config?.product_mode || 'MULTI'}
                            </span>
                            {m.connectivity && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                                {m.connectivity}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Location */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <MapPin className="h-3.5 w-3.5 text-teal-500 shrink-0" />
                            <span className="truncate max-w-[160px]">{m.location || 'Not specified'}</span>
                          </div>
                        </td>

                        {/* Assigned To */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                            <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {m.assigned_user?.full_name || m.assigned_user?.username || 'Unassigned'}
                            </span>
                          </div>
                        </td>

                        {/* Status Badge */}
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider ${
                              isOnline
                                ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                                : 'text-red-500 bg-red-500/10 border border-red-500/20'
                            }`}
                          >
                            {isOnline ? 'Online' : 'Offline'}
                          </span>
                        </td>

                        {/* Actions */}
                        <td
                          className="py-3 px-4 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center gap-1.5">
                            {/* View / Manage Page */}
                            <Link
                              href={`/machines/${m.id}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="View Machine Overview"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>

                            {/* Machine Config Tab */}
                            <Link
                              href={`/machines/${m.id}?tab=config`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Machine Config"
                            >
                              <Sliders className="h-4 w-4" />
                            </Link>

                            {/* Spirals & Inventory Tab */}
                            <Link
                              href={`/machines/${m.id}?tab=springs`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Spirals & Inventory"
                            >
                              <SpiralIcon className="h-4 w-4" />
                            </Link>

                            {/* Edit Page */}
                            {canUpdateMachine && (
                              <Link
                                href={`/machines/${m.id}/edit`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                title="Edit Machine"
                              >
                                <Edit className="h-4 w-4" />
                              </Link>
                            )}

                            {/* Deactivate */}
                            {canDeleteMachine && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteConfirmModal({
                                    isOpen: true,
                                    machineId: m.id,
                                    machineName: m.machine_name || m.machine_id,
                                  });
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                title="Deactivate Machine"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Table Bottom Pagination Bar */}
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
                machines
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
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-2 font-bold text-slate-800 dark:text-slate-200">{page}</span>
                <button
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Delete Machine Confirmation Modal */}
        <ConfirmModal
          isOpen={deleteConfirmModal.isOpen}
          title="Deactivate Machine"
          message={`Are you sure you want to deactivate machine "${deleteConfirmModal.machineName}"? It will no longer process customer vending orders.`}
          confirmText="Deactivate"
          cancelText="Cancel"
          variant="danger"
          icon={<Trash2 className="h-5 w-5" />}
          isLoading={deleteMutation.isPending}
          onConfirm={() => {
            if (deleteConfirmModal.machineId) {
              deleteMutation.mutate(deleteConfirmModal.machineId, {
                onSettled: () => {
                  setDeleteConfirmModal({ isOpen: false, machineId: null, machineName: '' });
                },
              });
            }
          }}
          onCancel={() => setDeleteConfirmModal({ isOpen: false, machineId: null, machineName: '' })}
        />
      </div>
    </AppLayout>
  );
}
