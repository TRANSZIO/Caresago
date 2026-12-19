'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, AlertTriangle, X, ExternalLink } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../lib/constants';
import { vendingService } from '../../services/vending.service';
import { wsClient } from '../../realtime/websocket';
import { REALTIME_EVENTS } from '../../realtime/events';

interface LiveErrorToast {
  uid: string;
  machineDbId: number;
  machineCode: string;
  springNumber?: number | null;
  errorCode?: string;
  message: string;
}

/**
 * Header error notification bell & live WebSocket alert toast for incoming 1504 machine/spiral faults.
 */
export function ErrorNotifications() {
  const { user, isAuthenticated } = useAuth();
  const { hasPermission } = usePermission();
  const queryClient = useQueryClient();

  const isSuperAdmin = user?.roles?.includes('SUPER_ADMIN') || user?.username === 'superadmin';
  const canViewErrors =
    isSuperAdmin ||
    hasPermission(PERMISSIONS.ERROR_VIEW) ||
    hasPermission(PERMISSIONS.INVENTORY_REFILL) ||
    hasPermission(PERMISSIONS.INVENTORY_VIEW);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [toasts, setToasts] = useState<LiveErrorToast[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { data: activeErrorsData } = useQuery({
    queryKey: ['machine-errors', { status: 'ACTIVE', headerBell: true }],
    queryFn: () => vendingService.listErrors({ status: 'ACTIVE', limit: 15, page: 1 }),
    enabled: Boolean(isAuthenticated && canViewErrors),
  });

  const activeErrors = activeErrorsData?.items || [];
  const activeCount = activeErrorsData?.pagination?.total ?? activeErrors.length;
  const hasHardwareFaults = activeErrors.some((err) => err.error_code !== 'LOW_STOCK');

  useEffect(() => {
    if (!isAuthenticated || !canViewErrors) return;

    const unsubscribe = wsClient.subscribe((payload) => {
      if (payload.event === REALTIME_EVENTS.MACHINE_ERROR_RESOLVED) {
        const d = (payload.data || {}) as Record<string, any>;
        const resolvedMachineDbId = Number(d.machineDbId ?? d.machine_id ?? payload.entity_id ?? 0);
        const resolvedMachineCode = d.machineId ? String(d.machineId) : '';
        const resolvedSpring = d.springNumber !== undefined && d.springNumber !== null ? Number(d.springNumber) : null;
        const resolvedCode = d.errorCode ? String(d.errorCode) : undefined;

        setToasts((prev) =>
          prev.filter((t) => {
            const sameMachine =
              (resolvedMachineDbId > 0 && t.machineDbId === resolvedMachineDbId) ||
              (resolvedMachineCode && t.machineCode === resolvedMachineCode);
            if (!sameMachine) return true;
            if (d.allSpringsReset) return t.errorCode === 'LOW_STOCK';
            if (resolvedCode && t.errorCode !== resolvedCode) return true;
            if (resolvedSpring !== null && t.springNumber !== resolvedSpring) return true;
            return false;
          })
        );

        queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
        queryClient.invalidateQueries({ queryKey: ['machine-details'] });
        queryClient.invalidateQueries({ queryKey: ['machine-inventory'] });
        return;
      }

      if (payload.event !== REALTIME_EVENTS.MACHINE_ERROR_OCCURRED) return;
      const d = (payload.data || {}) as Record<string, any>;
      const machineDbId = Number(d.machine_id || 0);
      const machineCode = String(d.machine_code || d.machine?.machine_id || (machineDbId ? `Machine #${machineDbId}` : 'Machine'));
      const springNo = d.spring_number !== undefined && d.spring_number !== null ? Number(d.spring_number) : null;
      const errCode = d.error_code ? String(d.error_code) : undefined;
      const isLowStock = errCode === 'LOW_STOCK';
      const message = String(
        d.error_description || d.error_info || (isLowStock ? 'Low Stock threshold reached' : 'Hardware / Motor Error detected')
      );

      const uid = `${payload.entity_id || Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [
        { uid, machineDbId, machineCode, springNumber: springNo, errorCode: errCode, message },
        ...prev.slice(0, 3),
      ]);

      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details'] });
      queryClient.invalidateQueries({ queryKey: ['machine-inventory'] });

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.uid !== uid));
      }, 9000);
    });

    return () => {
      unsubscribe();
    };
  }, [isAuthenticated, canViewErrors, queryClient]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [dropdownOpen]);

  if (!canViewErrors) return null;

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setDropdownOpen((v) => !v)}
          className="relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer"
          aria-label="Error notifications"
          title="Machine & Spiral Error Notifications"
        >
          <Bell className={`h-4 w-4 ${activeCount > 0 ? (hasHardwareFaults ? 'text-red-500' : 'text-amber-500') : ''}`} />
          {activeCount > 0 && (
            <span
              className={`absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full text-white text-[10px] font-black flex items-center justify-center shadow ${
                hasHardwareFaults ? 'bg-red-600' : 'bg-amber-500'
              }`}
            >
              {activeCount > 99 ? '99+' : activeCount}
            </span>
          )}
        </button>

        {dropdownOpen && (
          <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-500" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Active Alerts ({activeCount})
                </span>
              </div>
              <Link
                href="/errors"
                onClick={() => setDropdownOpen(false)}
                className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1"
              >
                <span>View All</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {activeErrors.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No active hardware or spiral errors.
                </div>
              ) : (
                activeErrors.map((err) => {
                  const isLowStockAlert = err.error_code === 'LOW_STOCK';
                  return (
                  <Link
                    key={err.id}
                    href={`/machines/${err.machine_id}?tab=springs`}
                    onClick={() => setDropdownOpen(false)}
                    className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {err.machine?.machine_id || `Machine #${err.machine_id}`}
                        {err.spring_number ? ` • Spiral #${err.spring_number}` : ''}
                      </span>
                      {err.error_code && (
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                            isLowStockAlert
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {isLowStockAlert ? 'LOW STOCK' : err.error_code}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] font-medium mt-0.5 truncate ${
                        isLowStockAlert
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {err.error_info}
                    </p>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {new Date(err.created_at).toLocaleString()}
                    </span>
                  </Link>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live WebSocket Error Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed top-20 right-4 z-[90] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
          {toasts.map((t) => {
            const isLowStockToast = t.errorCode === 'LOW_STOCK';
            return (
            <div
              key={t.uid}
              className={`p-3.5 rounded-2xl border bg-white dark:bg-slate-900 shadow-2xl flex items-start gap-2.5 animate-in fade-in slide-in-from-right-4 ${
                isLowStockToast ? 'border-amber-500/40' : 'border-red-500/40'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                  isLowStockToast
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'bg-red-500/10 text-red-600 dark:text-red-400'
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                  <span>{t.machineCode}</span>
                  {t.springNumber && (
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                        isLowStockToast
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          : 'bg-red-500/10 text-red-600 dark:text-red-400'
                      }`}
                    >
                      Spiral #{t.springNumber}
                    </span>
                  )}
                </div>
                <p
                  className={`text-[11px] font-semibold mt-0.5 ${
                    isLowStockToast
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {t.message}
                  {!isLowStockToast && t.errorCode ? ` (Code ${t.errorCode})` : ''}
                </p>
                {t.machineDbId > 0 && (
                  <Link
                    href={`/machines/${t.machineDbId}?tab=springs`}
                    onClick={() => setToasts((prev) => prev.filter((x) => x.uid !== t.uid))}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline mt-1"
                  >
                    <span>{isLowStockToast ? 'Refill Spiral' : 'Inspect & Reset Spiral'}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </Link>
                )}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.uid !== t.uid))}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            );
          })}
        </div>
      )}
    </>
  );
}
