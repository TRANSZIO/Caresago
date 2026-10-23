'use client';

import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { MetricCard } from '../../components/common/MetricCard';
import { SearchBar } from '../../components/common/SearchBar';
import { CustomSelect } from '../../components/common/CustomSelect';
import { permissionService } from '../../services/permission.service';
import { usePermission } from '../../hooks/usePermission';
import { useAuth } from '../../providers/AuthProvider';
import {
  KeyRound,
  ShieldCheck,
  Layers,
  RefreshCw,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Shield,
  Check,
  Filter,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { PermissionItem } from '../../types/permission';

const PAGE_SIZE = 10;

export default function PermissionsPage() {
  const { user } = useAuth();
  const { hasPermission } = usePermission();

  const [search, setSearch] = useState('');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [page, setPage] = useState(1);

  // Fetch full system catalog to map details for granted permissions
  const {
    data: allPermissions = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['permissions-list'],
    queryFn: () => permissionService.listPermissions(),
  });

  const isSuperAdmin =
    user?.permissions?.includes('*') ||
    user?.roles?.some((r) => r.toUpperCase().includes('SUPER_ADMIN'));

  // Filter only granted permissions
  const grantedPermissions = useMemo(() => {
    if (isSuperAdmin) {
      return allPermissions;
    }
    return allPermissions.filter(
      (p: PermissionItem) =>
        hasPermission(p.permission_code) ||
        user?.permissions?.includes(p.permission_code)
    );
  }, [allPermissions, isSuperAdmin, hasPermission, user?.permissions]);

  // Extract unique modules present in granted permissions
  const grantedModules = useMemo(() => {
    const set = new Set<string>();
    grantedPermissions.forEach((p: PermissionItem) => {
      const mod = p.module_name || p.module;
      if (mod) set.add(mod.toUpperCase());
    });
    return Array.from(set).sort();
  }, [grantedPermissions]);

  // Options for custom floating dropdown
  const moduleOptions = useMemo(() => {
    const list = [
      {
        label: 'All Modules',
        value: 'ALL',
        count: grantedPermissions.length,
      },
    ];
    grantedModules.forEach((m) => {
      const count = grantedPermissions.filter(
        (p) => (p.module_name || p.module || 'SYSTEM').toUpperCase() === m
      ).length;
      list.push({
        label: m,
        value: m,
        count,
      });
    });
    return list;
  }, [grantedModules, grantedPermissions]);

  // Filter by search and module
  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grantedPermissions.filter((p: PermissionItem) => {
      const code = p.permission_code.toLowerCase();
      const name = (p.permission_name || '').toLowerCase();
      const mod = (p.module_name || p.module || '').toLowerCase();
      const desc = (p.description || '').toLowerCase();

      const matchSearch =
        !q || code.includes(q) || name.includes(q) || mod.includes(q) || desc.includes(q);

      const currentMod = (p.module_name || p.module || 'SYSTEM').toUpperCase();
      const matchModule = selectedModule === 'ALL' || currentMod === selectedModule;

      return matchSearch && matchModule;
    });
  }, [grantedPermissions, search, selectedModule]);

  // Pagination calculations
  const totalElements = filteredPermissions.length;
  const totalPages = Math.max(Math.ceil(totalElements / PAGE_SIZE), 1);
  const safePage = Math.min(page, totalPages);
  const displayPermissions = filteredPermissions.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const primaryRole = user?.roles?.[0] || (isSuperAdmin ? 'SUPER_ADMIN' : 'USER');

  return (
    <AppLayout>
      {/* Page Header (CPIP Style) */}
      <PageHeader
      className='border-none mb-0'
        title="Granted Permissions"
        description="Security permissions and authorized module capabilities currently active on your account."
        actions={
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${isFetching ? 'animate-spin text-emerald-500' : ''}`}
            />
            <span>Refresh</span>
          </button>
        }
      />

      {/* KPI Metric Cards (CPIP Style) */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          title="Granted Permissions"
          value={isLoading ? '-' : grantedPermissions.length}
          icon={KeyRound}
          iconColor="text-emerald-600 dark:text-emerald-400"
          description={
            isSuperAdmin
              ? 'Full unrestricted system privileges'
              : `Active permissions for ${user?.username || 'user'}`
          }
        />
        <MetricCard
          title="Authorized Modules"
          value={isLoading ? '-' : grantedModules.length}
          icon={Layers}
          iconColor="text-sky-600 dark:text-sky-400"
          description="Service domains with granted access"
        />
        <MetricCard
          title="Assigned Role Authority"
          value={isLoading ? '-' : primaryRole}
          icon={ShieldCheck}
          iconColor="text-indigo-600 dark:text-indigo-400"
          description={
            user?.roles && user.roles.length > 1
              ? `+${user.roles.length - 1} additional role(s)`
              : 'Primary security profile'
          }
        />
      </div>

      {/* Search & Filter Toolbar (CPIP Style) */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <SearchBar
            placeholder="Search granted permissions by code, name, or module..."
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            className="max-w-md"
          />

          <div className="flex flex-wrap items-center gap-2">
            <CustomSelect
              value={selectedModule}
              onChange={(val) => {
                setSelectedModule(val);
                setPage(1);
              }}
              options={moduleOptions}
              icon={<Filter className="h-3.5 w-3.5" />}
              placeholder="Filter by Module"
              showSearch={true}
              align="right"
            />

            {selectedModule !== 'ALL' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedModule('ALL');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-emerald-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-emerald-400 transition cursor-pointer"
                title="Reset module filter"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Permissions Table (Granted Permissions Only) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="border-b border-slate-200 bg-slate-50/80 font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3.5">Permission Code</th>
                <th className="px-6 py-3.5">Permission Name</th>
                <th className="px-6 py-3.5">Module</th>
                <th className="px-6 py-3.5">Description</th>
                <th className="px-6 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                      <span>Loading granted permissions...</span>
                    </div>
                  </td>
                </tr>
              ) : displayPermissions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Shield className="h-8 w-8 text-slate-400" />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">
                        No granted permissions found
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {search || selectedModule !== 'ALL'
                          ? 'Try adjusting your search query or module filter.'
                          : 'No active permissions are granted to your account.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                displayPermissions.map((p: PermissionItem) => (
                  <tr
                    key={p.id}
                    className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  >
                    {/* Permission Code */}
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 font-bold">
                          <KeyRound className="h-3.5 w-3.5" />
                        </div>
                        <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                          {p.permission_code}
                        </span>
                      </div>
                    </td>

                    {/* Permission Name */}
                    <td className="px-6 py-3.5">
                      <span className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                        {p.permission_name || p.permission_code}
                      </span>
                    </td>

                    {/* Module */}
                    <td className="px-6 py-3.5">
                      <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/40 dark:border-emerald-800/40 dark:text-emerald-400">
                        {p.module_name || p.module || 'SYSTEM'}
                      </span>
                    </td>

                    {/* Description */}
                    <td className="px-6 py-3.5 text-slate-600 dark:text-slate-400 max-w-sm truncate">
                      {p.description || 'Authorized system capability'}
                    </td>

                    {/* Status: GRANTED */}
                    <td className="px-6 py-3.5 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        GRANTED
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar (CPIP Style) */}
        {totalElements > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-6 py-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row">
            <div>
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(safePage - 1) * PAGE_SIZE + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(safePage * PAGE_SIZE, totalElements)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {totalElements}
              </span>{' '}
              granted permissions
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={safePage <= 1}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <span className="px-2 font-medium">
                Page {safePage} of {totalPages}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={safePage >= totalPages}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
