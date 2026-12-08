'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../../components/layout/AppLayout';
import { PageHeader } from '../../../components/common/PageHeader';
import { MachineIcon } from '../../../components/common/MachineIcon';
import { roleService } from '../../../services/role.service';
import { permissionService } from '../../../services/permission.service';
import { userService } from '../../../services/user.service';
import { useAuth } from '../../../providers/AuthProvider';
import { usePermission } from '../../../hooks/usePermission';
import { PERMISSIONS } from '../../../lib/constants';
import {
  ArrowLeft,
  Save,
  Search,
  CheckCircle2,
  AlertCircle,
  Users,
  Shield,
  CreditCard,
  Receipt,
  Package,
  FileText,
  Network,
  Layers,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import { PermissionItem } from '../../../types/permission';
import { RoleItem } from '../../../types/role';

function getModuleIcon(moduleName: string) {
  const norm = moduleName.toUpperCase();
  if (norm.includes('USER')) return <Users className="h-4 w-4" />;
  if (norm.includes('ROLE')) return <Shield className="h-4 w-4" />;
  if (norm.includes('KIOSK') || norm.includes('MACHINE')) return <MachineIcon className="h-4 w-4" />;
  if (norm.includes('PAYMENT')) return <CreditCard className="h-4 w-4" />;
  if (norm.includes('TRANSACTION')) return <Receipt className="h-4 w-4" />;
  if (norm.includes('INVENTORY') || norm.includes('PRODUCT')) return <Package className="h-4 w-4" />;
  if (norm.includes('LOG') || norm.includes('AUDIT') || norm.includes('HISTORY')) return <FileText className="h-4 w-4" />;
  if (norm.includes('HIERARCHY')) return <Network className="h-4 w-4" />;
  return <Layers className="h-4 w-4" />;
}

function formatModuleName(mod: string): string {
  const norm = mod.toUpperCase();
  if (norm === 'USER' || norm === 'USERS') return 'User Management';
  if (norm === 'ROLE' || norm === 'ROLES') return 'Role & Access Control';
  if (norm === 'KIOSK' || norm === 'KIOSKS' || norm === 'MACHINE' || norm === 'MACHINES') return 'Kiosk & Device Management';
  if (norm === 'PAYMENT' || norm === 'PAYMENTS') return 'Payment Configurations';
  if (norm === 'TRANSACTION' || norm === 'TRANSACTIONS') return 'Transactions & Billing';
  if (norm === 'INVENTORY' || norm === 'PRODUCT' || norm === 'PRODUCTS') return 'Inventory & Catalog';
  if (norm === 'LOG' || norm === 'LOGS' || norm === 'AUDIT') return 'Audit & Activity Logs';
  if (norm === 'HIERARCHY') return 'Hierarchy & Organization';
  if (norm === 'SESSION' || norm === 'SESSIONS') return 'Sessions & Security';
  return norm.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

interface ModuleGroup {
  moduleKey: string;
  moduleTitle: string;
  permissions: PermissionItem[];
}

function ModuleSelectAllCheckbox({
  allSelected,
  isPartial,
  disabled,
  onChange,
}: {
  allSelected: boolean;
  isPartial: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = isPartial;
    }
  }, [isPartial]);

  return (
    <label
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1 text-xs font-semibold select-none cursor-pointer transition ${
        allSelected
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
          : isPartial
          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <input
        ref={ref}
        type="checkbox"
        checked={allSelected}
        disabled={disabled}
        onChange={onChange}
        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer dark:border-slate-600 dark:bg-slate-800"
      />
      <span>Select All</span>
    </label>
  );
}

export default function RolePermissionsPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();
  const canUpdateRole = hasPermission(PERMISSIONS.ROLE_UPDATE);

  const roleId = params?.id as string;

  const [activePermIds, setActivePermIds] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch Role Details
  const {
    data: role,
    isLoading: isRoleLoading,
    isError: isRoleError,
  } = useQuery<RoleItem>({
    queryKey: ['role-details', roleId],
    queryFn: () => roleService.getRoleById(roleId),
    enabled: Boolean(roleId) && !isNaN(Number(roleId)),
  });

  // Fetch creator of this role to verify OEM ownership and delegation scope
  const { data: creatorUser } = useQuery({
    queryKey: ['user-creator', role?.created_by],
    queryFn: () => userService.getUserById(role!.created_by!),
    enabled: !!role?.created_by,
  });

  const isCreatorSuperAdmin = Boolean(
    creatorUser?.roles?.includes('SUPER_ADMIN') || creatorUser?.username === 'superadmin'
  );
  const isOemOwnedRole = Boolean(role?.created_by && !isCreatorSuperAdmin);

  // Fetch All Available Permissions
  const {
    data: allPermissions = [],
    isLoading: isPermsLoading,
  } = useQuery<PermissionItem[]>({
    queryKey: ['permissions'],
    queryFn: () => permissionService.listPermissions(),
  });

  // Restrict available permissions strictly to creator OEM's owned permissions
  const availablePermissions = useMemo(() => {
    if (!isOemOwnedRole || !creatorUser) {
      return allPermissions;
    }
    const creatorPermCodes = new Set(
      ((creatorUser.permissions as unknown[]) || [])
        .map((item) => {
          if (typeof item === 'string') return item.trim().toUpperCase();
          if (item && typeof item === 'object') {
            const obj = item as { permission_code?: string; code?: string };
            return (obj.permission_code || obj.code || '').trim().toUpperCase();
          }
          return '';
        })
        .filter(Boolean)
    );
    return allPermissions.filter((p) => creatorPermCodes.has(p.permission_code.toUpperCase()));
  }, [allPermissions, isOemOwnedRole, creatorUser]);

  // Sync initial assigned permissions from role
  useEffect(() => {
    if (role && Array.isArray(role.permissions)) {
      const initialIds = role.permissions
        .map((rp) => Number(rp.permission_id || rp.permission?.id))
        .filter((id) => !isNaN(id) && id > 0);
      setActivePermIds(initialIds);
    }
  }, [role]);

  // Group permissions by module
  const moduleGroups: ModuleGroup[] = useMemo(() => {
    const map: Record<string, PermissionItem[]> = {};
    availablePermissions.forEach((p) => {
      const mod = (p.module_name || p.module || 'GENERAL').toUpperCase();
      if (!map[mod]) map[mod] = [];
      map[mod].push(p);
    });

    return Object.keys(map)
      .sort()
      .map((key) => ({
        moduleKey: key,
        moduleTitle: formatModuleName(key),
        permissions: map[key].sort((a, b) => a.permission_code.localeCompare(b.permission_code)),
      }));
  }, [availablePermissions]);

  // Toggle single permission
  const togglePermission = (id: number) => {
    if (!canUpdateRole) return;
    const numId = Number(id);
    setActivePermIds((prev) => {
      const exists = prev.some((pId) => Number(pId) === numId);
      if (exists) {
        return prev.filter((pId) => Number(pId) !== numId);
      } else {
        return [...prev.map(Number), numId];
      }
    });
  };

  // Toggle all permissions for a specific module
  const toggleModulePermissions = (modulePerms: PermissionItem[]) => {
    if (!canUpdateRole) return;
    const permIds = modulePerms.map((p) => Number(p.id));
    const allSelected = permIds.every((id) =>
      activePermIds.some((pId) => Number(pId) === id)
    );
    if (allSelected) {
      const toRemove = new Set(permIds);
      setActivePermIds((prev) => prev.filter((id) => !toRemove.has(Number(id))));
    } else {
      setActivePermIds((prev) => Array.from(new Set([...prev.map(Number), ...permIds])));
    }
  };

  // Global select all / clear all
  const handleSelectAll = () => {
    if (!canUpdateRole) return;
    setActivePermIds(availablePermissions.map((p) => Number(p.id)));
  };

  const handleClearAll = () => {
    if (!canUpdateRole) return;
    setActivePermIds([]);
  };

  // Save permissions mutation
  const handleSavePermissions = async () => {
    if (!role || !canUpdateRole) return;
    setIsSaving(true);
    setStatusNotice(null);

    try {
      await roleService.assignPermissionsToRole(role.id, activePermIds);
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['role-details', roleId] });
      setStatusNotice({
        type: 'success',
        message: `Permissions updated successfully for ${role.role_name}!`,
      });
      setTimeout(() => {
        router.push('/roles');
      }, 1000);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to save permissions.'
          : 'Failed to update role permissions.';
      setStatusNotice({ type: 'error', message: msg });
    } finally {
      setIsSaving(false);
    }
  };

  if (isRoleLoading || isPermsLoading) {
    return (
      <AppLayout>
        <div className="flex h-72 items-center justify-center">
          <div className="flex items-center gap-3 text-slate-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
            <span className="text-sm font-medium">Loading permissions...</span>
          </div>
        </div>
      </AppLayout>
    );
  }

  const isSuperAdmin =
    role?.role_name === 'SUPER_ADMIN' ||
    (role as unknown as { role_code?: string })?.role_code === 'SUPER_ADMIN';

  if (isRoleError || !role || isSuperAdmin) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <button
            onClick={() => router.push('/roles')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Roles</span>
          </button>

          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/40 dark:bg-red-950/20">
            <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-2" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Role Not Found</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              The requested role record does not exist or has been removed.
            </p>
            <button
              onClick={() => router.push('/roles')}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              Return to Roles Directory
            </button>
          </div>
        </div>
      </AppLayout>
    );
  }

  const roleDisplayName = role.role_name.replace(/_/g, ' ');
  const assignedPermsCount = activePermIds.length;
  const totalPermsCount = availablePermissions.length;

  // Filter groups by search query
  const filteredGroups = moduleGroups
    .map((group) => {
      const q = searchQuery.trim().toLowerCase();
      const filtered = group.permissions.filter((p) => {
        if (!q) return true;
        const code = p.permission_code.toLowerCase();
        const name = (p.permission_name || '').toLowerCase();
        const desc = (p.description || '').toLowerCase();
        const mod = group.moduleKey.toLowerCase();
        const title = group.moduleTitle.toLowerCase();
        return (
          code.includes(q) ||
          name.includes(q) ||
          desc.includes(q) ||
          mod.includes(q) ||
          title.includes(q)
        );
      });
      return {
        ...group,
        permissions: filtered,
      };
    })
    .filter((g) => g.permissions.length > 0);

  return (
    <AppLayout>
      <div className="space-y-4 pb-12">
        {/* Navigation & Header */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.push('/roles')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Roles</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/roles')}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>

            {canUpdateRole && (
              <button
                type="button"
                onClick={handleSavePermissions}
                disabled={isSaving}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{isSaving ? 'Saving...' : 'Save Permissions'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Page Title & Status */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Role Permissions: {roleDisplayName}
              </h1>
              <span className="font-mono text-xs rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300">
                {role.role_code || role.role_name}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {role.description || 'Select modules and assign individual permissions to configure access.'}
            </p>
          </div>

          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Selected: <span className="font-bold text-emerald-600 dark:text-emerald-400">{assignedPermsCount}</span> / {totalPermsCount} permissions
          </div>
        </div>

        {/* OEM Scoped Delegation Notice Banner */}
        {isOemOwnedRole && creatorUser && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg bg-indigo-600 p-1.5 text-white">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <p className="font-semibold">
                  Creator Role Scope Enforced ({creatorUser.full_name || creatorUser.username})
                </p>
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  Showing only the {availablePermissions.length} permissions owned by this user. Role permissions cannot exceed delegation boundaries.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Status Notification Banner */}
        {statusNotice && (
          <div
            className={`rounded-xl p-3.5 text-xs font-semibold flex items-center gap-2 ${
              statusNotice.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40'
                : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/40'
            }`}
          >
            {statusNotice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            )}
            <span>{statusNotice.message}</span>
          </div>
        )}

        {/* Toolbar: Search & Module Bulk Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search permissions or modules..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs font-mono outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus:border-emerald-500 dark:text-white"
            />
          </div>

          {canUpdateRole && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-50 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400 transition cursor-pointer"
              >
                Select All Permissions
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-300 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 transition cursor-pointer"
              >
                Deselect All
              </button>
            </div>
          )}
        </div>

        {/* CPIP Module Cards */}
        {filteredGroups.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <AlertCircle className="mx-auto h-8 w-8 text-slate-400 mb-2" />
            <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
              No matching permissions found
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Try adjusting your search query.
            </p>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="mt-3 text-xs font-semibold text-emerald-600 hover:underline"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredGroups.map((group) => {
              const totalInGroup = group.permissions.length;
              const activeInGroup = group.permissions.filter((p) =>
                activePermIds.some((pId) => Number(pId) === Number(p.id))
              ).length;
              const allSelected = activeInGroup === totalInGroup && totalInGroup > 0;
              const isPartial = activeInGroup > 0 && !allSelected;

              return (
                <div
                  key={group.moduleKey}
                  className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden"
                >
                  {/* Module Header with Master Checkbox */}
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                        {getModuleIcon(group.moduleKey)}
                      </div>
                      <span className="font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                        {group.moduleTitle}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        ({group.moduleKey})
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          activeInGroup > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        • {activeInGroup} of {totalInGroup} selected
                      </span>
                    </div>

                    {canUpdateRole && (
                      <ModuleSelectAllCheckbox
                        allSelected={allSelected}
                        isPartial={isPartial}
                        disabled={!canUpdateRole}
                        onChange={() => toggleModulePermissions(group.permissions)}
                      />
                    )}
                  </div>

                  {/* Permissions List Grid */}
                  <div className="p-4">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {group.permissions.map((p) => {
                        const isChecked = activePermIds.some(
                          (pId) => Number(pId) === Number(p.id)
                        );

                        return (
                          <div
                            key={p.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => togglePermission(p.id)}
                            onKeyDown={(e) => {
                              if (e.key === ' ' || e.key === 'Enter') {
                                e.preventDefault();
                                togglePermission(p.id);
                              }
                            }}
                            className={`flex items-start gap-2.5 rounded-xl border p-3 transition select-none cursor-pointer ${
                              isChecked
                                ? 'border-emerald-500/60 bg-emerald-50/40 dark:border-emerald-700/60 dark:bg-emerald-950/20'
                                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/50'
                            } ${!canUpdateRole ? 'cursor-default opacity-75' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              readOnly
                              tabIndex={-1}
                              disabled={!canUpdateRole}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 pointer-events-none dark:border-slate-600 dark:bg-slate-800"
                            />
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-xs font-semibold ${
                                  isChecked
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {p.permission_name || p.permission_code}
                              </div>
                              <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                {p.permission_code}
                              </div>
                              {p.description && (
                                <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-400">
                                  {p.description}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Save Bar */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Total selected:{' '}
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              {assignedPermsCount}
            </span>{' '}
            of {totalPermsCount} permissions
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/roles')}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            {canUpdateRole && (
              <button
                type="button"
                onClick={handleSavePermissions}
                disabled={isSaving}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{isSaving ? 'Saving...' : 'Save Permissions'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
