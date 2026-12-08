'use client';

import React, { useState, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../../components/layout/AppLayout';
import { PageHeader } from '../../../components/common/PageHeader';
import { MachineIcon } from '../../../components/common/MachineIcon';
import { roleService } from '../../../services/role.service';
import { userService } from '../../../services/user.service';
import { permissionService } from '../../../services/permission.service';
import { useAuth } from '../../../providers/AuthProvider';
import { usePermission } from '../../../hooks/usePermission';
import {
  ArrowLeft,
  Shield,
  ShieldCheck,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Lock,
  UserCheck,
  KeyRound,
  Search,
  Users,
  CreditCard,
  Receipt,
  Package,
  FileText,
  Network,
  Layers,
} from 'lucide-react';
import { RoleItem } from '../../../types/role';
import { PermissionItem } from '../../../types/permission';
import { parseApiError } from '../../../lib/error-parser';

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

export default function CreateRolePage() {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent"></div>
          </div>
        }
      >
        <CreateRoleContent />
      </Suspense>
    </AppLayout>
  );
}

function CreateRoleContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';

  const parentIdParam = searchParams.get('parentId');
  const parentId = parentIdParam ? parseInt(parentIdParam, 10) : undefined;

  const { data: parentUser } = useQuery({
    queryKey: ['user-parent', parentId],
    queryFn: () => userService.getUserById(parentId!),
    enabled: !!parentId && !isNaN(parentId),
  });

  // Effective OEM creator/owner (parentUser if specified, or currentUser if non-superadmin)
  const targetOwnerUser = parentUser || (!isSuperAdmin ? currentUser : null);

  // Form states
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermIds, setSelectedPermIds] = useState<number[]>([]);
  const [permSearch, setPermSearch] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (fieldName: string) => {
    if (fieldErrors[fieldName]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
  };

  // Fetch Existing Roles for Live Uniqueness Validation
  const { data: roles = [], isLoading: isRolesLoading } = useQuery<RoleItem[]>({
    queryKey: ['roles'],
    queryFn: () => roleService.listRoles(),
  });

  const operationalRoles = useMemo(() => {
    return roles.filter(
      (r) =>
        r.role_name !== 'SUPER_ADMIN' &&
        (r as unknown as { role_code?: string })?.role_code !== 'SUPER_ADMIN'
    );
  }, [roles]);

  // Format code
  const sanitizedRoleCode = roleCode.trim().toUpperCase().replace(/\s+/g, '_');

  // Inline Validation: Role Code Uniqueness
  const isRoleCodeTaken = useMemo(() => {
    if (!sanitizedRoleCode) return false;
    return operationalRoles.some(
      (r) =>
        r.role_name.toUpperCase() === sanitizedRoleCode ||
        (r as unknown as { role_code?: string })?.role_code?.toUpperCase() === sanitizedRoleCode
    );
  }, [sanitizedRoleCode, operationalRoles]);

  const isRoleCodeTooShort = sanitizedRoleCode.length > 0 && sanitizedRoleCode.length < 3;

  // Fetch All Available Permissions from catalog
  const { data: allPermissions = [], isLoading: isPermsLoading } = useQuery<PermissionItem[]>({
    queryKey: ['permissions'],
    queryFn: () => permissionService.listPermissions(),
  });

  // Extract OEM Owned Permissions
  const targetOwnerPermCodes = useMemo(() => {
    if (!targetOwnerUser) return null; // Super Admin platform role has access to all permissions
    const list = (targetOwnerUser.permissions as unknown[]) || [];
    const codes = new Set<string>();
    list.forEach((item) => {
      if (typeof item === 'string') codes.add(item.trim().toUpperCase());
      else if (item && typeof item === 'object') {
        const obj = item as { permission_code?: string; code?: string };
        const c = obj.permission_code || obj.code;
        if (c) codes.add(c.trim().toUpperCase());
      }
    });
    return codes;
  }, [targetOwnerUser]);

  // Strictly enforce OEM delegation: show ONLY permissions owned by this OEM
  const availablePermissions = useMemo(() => {
    if (!targetOwnerPermCodes) {
      return allPermissions;
    }
    return allPermissions.filter((p) => targetOwnerPermCodes.has(p.permission_code.toUpperCase()));
  }, [allPermissions, targetOwnerPermCodes]);

  // Group filtered available permissions by module
  const moduleGroups: ModuleGroup[] = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    const filtered = availablePermissions.filter((p) => {
      if (!q) return true;
      return (
        p.permission_name.toLowerCase().includes(q) ||
        p.permission_code.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    });

    const map: Record<string, PermissionItem[]> = {};
    filtered.forEach((p) => {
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
  }, [availablePermissions, permSearch]);

  const togglePermission = (id: number) => {
    const numId = Number(id);
    setSelectedPermIds((prev) =>
      prev.includes(numId) ? prev.filter((p) => p !== numId) : [...prev, numId]
    );
  };

  const toggleModulePermissions = (modulePerms: PermissionItem[]) => {
    const permIds = modulePerms.map((p) => Number(p.id));
    const allSelected = permIds.every((id) => selectedPermIds.includes(id));
    if (allSelected) {
      const toRemove = new Set(permIds);
      setSelectedPermIds((prev) => prev.filter((id) => !toRemove.has(id)));
    } else {
      setSelectedPermIds((prev) => Array.from(new Set([...prev, ...permIds])));
    }
  };

  const handleSelectAll = () => {
    setSelectedPermIds(availablePermissions.map((p) => Number(p.id)));
  };

  const handleClearAll = () => {
    setSelectedPermIds([]);
  };

  const createRoleMutation = useMutation({
    mutationFn: (payload: {
      role_name: string;
      role_code: string;
      description?: string;
      permission_ids?: number[];
      created_by?: number;
    }) => roleService.createRole(payload),
    onSuccess: (newRole) => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['roles-for-user-create'] });
      if (parentId) {
        router.push(`/users/create?parentId=${parentId}`);
      } else if (newRole && newRole.id) {
        router.push(`/roles/${newRole.id}`);
      } else {
        router.push('/roles');
      }
    },
    onError: (err: unknown) => {
      const parsed = parseApiError(err, 'Failed to create role.');
      setFormError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRoleCodeTaken || isRoleCodeTooShort || !sanitizedRoleCode) return;
    setFormError('');
    setFieldErrors({});

    const finalRoleName = roleName.trim() || sanitizedRoleCode.replace(/_/g, ' ');

    createRoleMutation.mutate({
      role_name: finalRoleName,
      role_code: sanitizedRoleCode,
      description: description.trim() || undefined,
      permission_ids: selectedPermIds,
      created_by: parentId || (!isSuperAdmin ? currentUser?.id : undefined),
    });
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Navigation & Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            if (parentId) {
              router.push(`/users/create?parentId=${parentId}`);
            } else {
              router.push('/roles');
            }
          }}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{parentId ? 'Back to Create User' : 'Back to Roles'}</span>
        </button>
      </div>

      <PageHeader
        className="border-none mb-0 pb-0"
        title="Create Role"
        description={
          parentUser
            ? `Define a custom role with permissions under ${parentUser.full_name || parentUser.username}.`
            : "Define a new role and configure its permissions to control user access."
        }
      />

      {parentUser && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-indigo-600 p-1.5 text-white">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="font-semibold">
                Creating Custom Role under: {parentUser.full_name || parentUser.username}
              </p>
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                Employee ID: {parentUser.customer_id || parentUser.employee_id || `#${parentUser.id}`} &bull; This role will belong to this user and be assignable to their sub-users.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push('/roles/create')}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Clear Scope
          </button>
        </div>
      )}

      {formError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <span>{formError}</span>
          </div>
          {Object.keys(fieldErrors).length > 0 && (
            <ul className="mt-2 list-disc list-inside space-y-0.5 pl-5 font-normal text-red-600 dark:text-red-400">
              {Object.entries(fieldErrors).map(([field, msg]) => (
                <li key={field}>
                  <span className="font-semibold capitalize">{field.replace('_', ' ')}</span>: {msg}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Form Section */}
          <div className="lg:col-span-2 space-y-6">
            {/* 1. Basic Metadata Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5">
              <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Role Information &amp; Identifier</span>
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Provide unique identification codes and labels for this role.
                </p>
              </div>

              {/* Role Code & Role Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Role Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., STORE_OPERATOR"
                    value={roleCode}
                    onChange={(e) => {
                      setRoleCode(e.target.value.toUpperCase().replace(/\s+/g, '_'));
                      clearFieldError('role_code');
                      clearFieldError('roleCode');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm font-mono dark:bg-slate-800 dark:text-white ${
                      isRoleCodeTaken || isRoleCodeTooShort || fieldErrors.role_code || fieldErrors.roleCode
                        ? 'border-rose-500 focus:ring-rose-500'
                        : sanitizedRoleCode.length >= 3
                        ? 'border-emerald-500 focus:ring-emerald-500'
                        : 'border-slate-200 bg-white dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.role_code || fieldErrors.roleCode ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.role_code || fieldErrors.roleCode}</span>
                    </p>
                  ) : isRoleCodeTooShort ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>Role code must be at least 3 characters</span>
                    </p>
                  ) : sanitizedRoleCode ? (
                    isRoleCodeTaken ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>Role code &apos;{sanitizedRoleCode}&apos; already exists</span>
                      </p>
                    ) : (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>Role code is available</span>
                      </p>
                    )
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Role Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Store Machine Operator"
                    value={roleName}
                    onChange={(e) => {
                      setRoleName(e.target.value);
                      clearFieldError('role_name');
                      clearFieldError('roleName');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm bg-white dark:bg-slate-800 dark:text-white ${
                      fieldErrors.role_name || fieldErrors.roleName
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {(fieldErrors.role_name || fieldErrors.roleName) && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.role_name || fieldErrors.roleName}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Role Description */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Description &amp; Operational Purpose
                </label>
                <textarea
                  rows={2}
                  placeholder="Describe operational responsibilities and scope of this role..."
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    clearFieldError('description');
                  }}
                  className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm bg-white dark:bg-slate-800 dark:text-white ${
                    fieldErrors.description
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
              </div>
            </div>

            {/* 2. Permission Assignment Section */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="border-b border-slate-100 pb-3 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Attach Permissions</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Select permissions to delegate to this role.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    disabled={availablePermissions.length === 0}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 disabled:opacity-50 cursor-pointer"
                  >
                    Select All ({availablePermissions.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    disabled={selectedPermIds.length === 0}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 disabled:opacity-50 cursor-pointer"
                  >
                    Clear
                  </button>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300">
                    {selectedPermIds.length} Selected
                  </span>
                </div>
              </div>

              {/* Informative OEM Delegation Banner */}
              {targetOwnerUser && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                    <span>
                      <strong>OEM Delegation Scope Enforced:</strong> Showing only the <strong>{availablePermissions.length}</strong> permissions owned by <strong>{targetOwnerUser.full_name || targetOwnerUser.username}</strong>. Custom roles under an OEM cannot exceed the OEM&apos;s owned permissions.
                    </span>
                  </div>
                </div>
              )}

              {/* Permission Search */}
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter permissions by code, name, or description..."
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>

              {/* Module Groups & Checkboxes */}
              {isPermsLoading ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <div className="flex items-center justify-center gap-2">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                    <span>Loading available permissions...</span>
                  </div>
                </div>
              ) : availablePermissions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                  <AlertCircle className="mx-auto h-6 w-6 text-slate-400 mb-1" />
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    No Permissions Available
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {targetOwnerUser
                      ? `${targetOwnerUser.full_name || targetOwnerUser.username} does not own any assignable permissions.`
                      : 'No permissions found in the system catalog.'}
                  </p>
                </div>
              ) : moduleGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                  <p>No permissions match &apos;{permSearch}&apos;.</p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                  {moduleGroups.map((group) => {
                    const allInGroupSelected = group.permissions.every((p) =>
                      selectedPermIds.includes(Number(p.id))
                    );
                    const someInGroupSelected =
                      !allInGroupSelected &&
                      group.permissions.some((p) => selectedPermIds.includes(Number(p.id)));

                    return (
                      <div
                        key={group.moduleKey}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200/70 pb-2 mb-2.5 dark:border-slate-700/60">
                          <div className="flex items-center gap-2">
                            <div className="text-emerald-600 dark:text-emerald-400">
                              {getModuleIcon(group.moduleKey)}
                            </div>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {group.moduleTitle}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              ({group.permissions.length})
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleModulePermissions(group.permissions)}
                            className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                          >
                            {allInGroupSelected
                              ? 'Deselect Module'
                              : someInGroupSelected
                              ? 'Select All in Module'
                              : 'Select Module'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {group.permissions.map((p) => {
                            const isChecked = selectedPermIds.includes(Number(p.id));

                            return (
                              <label
                                key={p.id}
                                className={`flex items-start gap-2.5 rounded-lg border p-2 transition cursor-pointer select-none ${
                                  isChecked
                                    ? 'border-emerald-300 bg-emerald-50/70 text-slate-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-white'
                                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => togglePermission(Number(p.id))}
                                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-1">
                                    <p className="text-xs font-bold truncate">
                                      {p.permission_name}
                                    </p>
                                  </div>
                                  <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                    {p.permission_code}
                                  </p>
                                  {p.description && (
                                    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                      {p.description}
                                    </p>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (parentId) {
                    router.push(`/users/create?parentId=${parentId}`);
                  } else {
                    router.push('/roles');
                  }
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  createRoleMutation.isPending ||
                  isRoleCodeTaken ||
                  isRoleCodeTooShort ||
                  !sanitizedRoleCode
                }
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {createRoleMutation.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Creating Role &amp; Permissions...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Create Role ({selectedPermIds.length} Permissions)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live Preview Sidebar */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Live Role Card Preview</span>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 dark:bg-emerald-950/50 dark:border-emerald-800/40 dark:text-emerald-400 px-2 py-0.5 rounded-lg">
                    {sanitizedRoleCode || 'ROLE_CODE'}
                  </span>
                  {targetOwnerUser && (
                    <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-200/60 dark:bg-indigo-950/50 dark:border-indigo-800/40 dark:text-indigo-400">
                      OEM: {targetOwnerUser.username}
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">
                  {roleName || sanitizedRoleCode.replace(/_/g, ' ') || 'New Custom Role'}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                  {description || 'Operational permissions and access privileges for this role.'}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-3 text-xs dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Permissions Selected:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {selectedPermIds.length} / {availablePermissions.length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Role Scope:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {targetOwnerUser ? `OEM (${targetOwnerUser.username})` : 'Global Platform'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
