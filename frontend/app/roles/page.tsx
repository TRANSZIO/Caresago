'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { MetricCard } from '../../components/common/MetricCard';
import { SearchBar } from '../../components/common/SearchBar';
import { CustomSelect } from '../../components/common/CustomSelect';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { roleService } from '../../services/role.service';
import { permissionService } from '../../services/permission.service';
import { usePermission } from '../../hooks/usePermission';
import { useAuth } from '../../providers/AuthProvider';
import { PERMISSIONS } from '../../lib/constants';
import {
  Shield,
  ShieldCheck,
  Plus,
  X,
  Trash2,
  KeyRound,
  Edit,
  Users,
  Lock,
  RefreshCw,
  Filter,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { RoleItem } from '../../types/role';
import { PermissionItem } from '../../types/permission';
import { parseApiError } from '../../lib/error-parser';

export default function RolesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';

  const [activeTab, setActiveTab] = useState<'platform' | 'sub_roles'>('platform');
  const [selectedSubCreator, setSelectedSubCreator] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Create Role State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermIds, setSelectedPermIds] = useState<number[]>([]);
  const [formError, setFormError] = useState('');
  const [createFieldErrors, setCreateFieldErrors] = useState<Record<string, string>>({});

  const clearCreateFieldError = (fieldName: string) => {
    if (createFieldErrors[fieldName]) {
      setCreateFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
  };

  // Edit Role State
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPermIds, setEditPermIds] = useState<number[]>([]);
  const [editError, setEditError] = useState('');
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});

  const clearEditFieldError = (fieldName: string) => {
    if (editFieldErrors[fieldName]) {
      setEditFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
  };

  const [deleteRoleConfirm, setDeleteRoleConfirm] = useState<{
    isOpen: boolean;
    roleId: number | null;
    roleName: string;
  }>({
    isOpen: false,
    roleId: null,
    roleName: '',
  });

  const {
    data: roles,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['roles'],
    queryFn: () => roleService.listRoles(),
  });

  const { data: permissions } = useQuery({
    queryKey: ['permissions'],
    queryFn: () => permissionService.listPermissions(),
  });

  const createRoleMutation = useMutation({
    mutationFn: (payload: {
      role_name: string;
      role_code?: string;
      description?: string;
      permission_ids?: number[];
    }) => roleService.createRole(payload),
    onSuccess: (newRole) => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      setIsCreateOpen(false);
      resetCreateForm();
      if (newRole && newRole.id) {
        router.push(`/roles/${newRole.id}`);
      }
    },
    onError: (err: unknown) => {
      const parsed = parseApiError(err, 'Failed to create role.');
      setFormError(parsed.message);
      setCreateFieldErrors(parsed.fieldErrors);
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: {
        role_name?: string;
        description?: string;
        permission_ids?: number[];
      };
    }) => roleService.updateRole(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      setEditingRole(null);
    },
    onError: (err: unknown) => {
      const parsed = parseApiError(err, 'Failed to update role.');
      setEditError(parsed.message);
      setEditFieldErrors(parsed.fieldErrors);
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: (id: number) => roleService.deleteRole(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
    },
  });

  const resetCreateForm = () => {
    setRoleCode('');
    setRoleName('');
    setDescription('');
    setSelectedPermIds([]);
    setFormError('');
    setCreateFieldErrors({});
  };

  const openEditModal = (role: RoleItem) => {
    setEditingRole(role);
    setEditRoleName(role.role_name);
    setEditDescription(role.description || '');
    setEditPermIds(role.permissions?.map((p) => p.permission_id) || []);
    setEditError('');
    setEditFieldErrors({});
  };

  const handleToggleCreatePerm = (id: number) => {
    setSelectedPermIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleToggleEditPerm = (id: number) => {
    setEditPermIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setCreateFieldErrors({});
    const code = roleCode.trim().toUpperCase().replace(/\s+/g, '_');
    const name = roleName.trim() || code;
    createRoleMutation.mutate({
      role_code: code,
      role_name: name,
      description: description.trim() || undefined,
      permission_ids: selectedPermIds,
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole) return;
    setEditError('');
    setEditFieldErrors({});
    updateRoleMutation.mutate({
      id: editingRole.id,
      payload: {
        role_name: editRoleName.trim(),
        description: editDescription.trim() || undefined,
        permission_ids: editPermIds,
      },
    });
  };

  // Operational roles (hide SUPER_ADMIN system role completely from view)
  const operationalRoles = useMemo(() => {
    if (!roles) return [];
    return roles.filter(
      (r: RoleItem) =>
        r.role_name !== 'SUPER_ADMIN' &&
        (r as unknown as { role_code?: string }).role_code !== 'SUPER_ADMIN'
    );
  }, [roles]);

  const isPlatformRole = (r: RoleItem) => {
    return Boolean(r.is_super_admin_created || r.is_system_role || !r.created_by);
  };

  const platformRoles = useMemo(() => {
    return operationalRoles.filter(isPlatformRole);
  }, [operationalRoles]);

  const subRoles = useMemo(() => {
    return operationalRoles.filter((r) => !isPlatformRole(r));
  }, [operationalRoles]);

  const subCreators = useMemo(() => {
    const map = new Map<string, string>();
    subRoles.forEach((r) => {
      if (r.creator?.username) {
        map.set(r.creator.username, r.creator.username);
      }
    });
    return Array.from(map.keys());
  }, [subRoles]);

  // Non-superadmin users strictly see ONLY roles they created themselves; Super Admin splits Platform vs Sub Roles
  const visibleRoles = useMemo(() => {
    if (!isSuperAdmin) {
      return operationalRoles.filter(
        (r) => !isPlatformRole(r) && r.created_by === currentUser?.id
      );
    }
    if (activeTab === 'platform') {
      return platformRoles;
    }
    if (selectedSubCreator === 'all') {
      return subRoles;
    }
    return subRoles.filter((r) => r.creator?.username === selectedSubCreator);
  }, [isSuperAdmin, currentUser?.id, activeTab, platformRoles, subRoles, selectedSubCreator, operationalRoles]);

  const isRoleCodeTaken = useMemo(() => {
    const code = roleCode.trim().toUpperCase().replace(/\s+/g, '_');
    return Boolean(
      code &&
        operationalRoles.some(
          (r: RoleItem) =>
            r.role_name.toUpperCase() === code ||
            (r as unknown as { role_code?: string })?.role_code?.toUpperCase() === code
        )
    );
  }, [roleCode, operationalRoles]);

  // Filtered roles matching search query
  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleRoles.filter((r: RoleItem) => {
      const matchSearch =
        !q ||
        r.role_name.toLowerCase().includes(q) ||
        ((r as unknown as { role_code?: string })?.role_code?.toLowerCase().includes(q)) ||
        (r.description && r.description.toLowerCase().includes(q));

      return matchSearch;
    });
  }, [visibleRoles, search]);

  // Aggregate Metrics
  const totalRolesCount = isSuperAdmin
    ? (activeTab === 'platform' ? platformRoles.length : subRoles.length)
    : visibleRoles.length;
  const totalUserAssignments = useMemo(() => {
    return visibleRoles.reduce((sum, r) => sum + (r._count?.user_roles || 0), 0);
  }, [visibleRoles]);
  const totalPermissionsCount = permissions?.length || 0;

  return (
    <AppLayout>
      <PageHeader
      className='border-none mb-0'
        title="Roles"
        description="Manage system roles and assign permissions to control user access."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${isFetching ? 'animate-spin text-emerald-500' : ''}`}
              />
              <span>Refresh</span>
            </button>
            {hasPermission(PERMISSIONS.ROLE_CREATE) && (
              <Link
                href="/roles/create"
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Create Role</span>
              </Link>
            )}
          </div>
        }
      />

      {/* Summary KPI Cards (CPIP style) */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          title="Total Roles"
          value={isLoading ? '-' : totalRolesCount}
          icon={ShieldCheck}
          iconColor="text-emerald-600 dark:text-emerald-400"
          description="System and custom operational roles"
        />
        <MetricCard
          title="User Assignments"
          value={isLoading ? '-' : totalUserAssignments}
          icon={Users}
          iconColor="text-sky-600 dark:text-sky-400"
          description="Total users assigned across all roles"
        />
        <MetricCard
          title="Total Permissions"
          value={isLoading ? '-' : totalPermissionsCount}
          icon={KeyRound}
          iconColor="text-indigo-600 dark:text-indigo-400"
          description="Available system permission catalog"
        />
      </div>

      {/* Segmented View Tabs for Super Admin */}
      {isSuperAdmin && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('platform')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'platform'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Platform &amp; System Roles</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeTab === 'platform'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {platformRoles.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sub_roles')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'sub_roles'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Sub Roles</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeTab === 'sub_roles'
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {subRoles.length}
            </span>
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <SearchBar
            placeholder={
              isSuperAdmin && activeTab === 'sub_roles'
                ? 'Search sub roles by name, code, description...'
                : 'Search roles by name, code, description...'
            }
            value={search}
            onChange={setSearch}
            className="max-w-md w-full"
          />

          {isSuperAdmin && activeTab === 'sub_roles' && subCreators.length > 0 && (
            <div className="flex items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={selectedSubCreator}
                onChange={(e) => setSelectedSubCreator(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">All Creators ({subRoles.length} roles)</option>
                {subCreators.map((creator) => (
                  <option key={creator} value={creator}>
                    Creator: {creator}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Roles Grid (CPIP style Cards) */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          <div className="col-span-full py-16 text-center text-slate-500">
            <div className="flex items-center justify-center gap-2">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
              <span>Loading roles...</span>
            </div>
          </div>
        ) : filteredRoles.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-500">
            <div className="flex flex-col items-center justify-center gap-2">
              <Shield className="h-8 w-8 text-slate-400" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                No roles found
              </p>
              <p className="text-[11px] text-slate-400">
                {search
                  ? 'Try adjusting your search criteria.'
                  : 'Get started by creating your first system role.'}
              </p>
            </div>
          </div>
        ) : (
          filteredRoles.map((role: RoleItem) => {
            const isSuperAdmin = role.role_name === 'SUPER_ADMIN';
            const permCount = role.permissions?.length || 0;
            const userCount = role._count?.user_roles || 0;

            return (
              <div
                key={role.id}
                onClick={() => router.push(`/roles/${role.id}`)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-200 hover:border-emerald-500/40 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-500/30 cursor-pointer"
              >
                <div>
                  {/* Card Header: Role Code Badge + Title + Action Icons */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 dark:bg-emerald-950/50 dark:border-emerald-800/40 dark:text-emerald-400 px-2 py-0.5 rounded-lg">
                          {(role as unknown as { role_code?: string }).role_code || role.role_name}
                        </span>
                        {role.is_system_role && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200/60 dark:bg-amber-950/50 dark:border-amber-800/40 dark:text-amber-400">
                            <Lock className="h-2.5 w-2.5 text-amber-500" />
                            System
                          </span>
                        )}
                        {isSuperAdmin && role.creator && !role.is_super_admin_created && (
                          <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-200/60 dark:bg-indigo-950/50 dark:border-indigo-800/40 dark:text-indigo-400">
                            <Users className="h-2.5 w-2.5 text-indigo-500" />
                            By: {role.creator.username}
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-base text-slate-900 transition-colors group-hover:text-emerald-600 dark:text-white dark:group-hover:text-emerald-400 truncate">
                        {role.role_name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isSuperAdmin && hasPermission(PERMISSIONS.ROLE_UPDATE) && (
                        <Link
                          href={`/roles/${role.id}/edit`}
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
                          title="Edit Role Info"
                        >
                          <Edit className="h-4 w-4" />
                        </Link>
                      )}
                      {!isSuperAdmin && hasPermission(PERMISSIONS.ROLE_DELETE) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteRoleConfirm({
                              isOpen: true,
                              roleId: role.id,
                              roleName: role.role_name,
                            });
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition cursor-pointer"
                          title="Delete Role"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {role.description || 'No description provided.'}
                  </p>
                </div>

                {/* Card Footer: Metadata badges and Quick Assign */}
                <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1.5 font-medium">
                      <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      Permissions
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      {permCount} Assigned
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Users className="h-3.5 w-3.5 text-sky-500" />
                      Users Assigned
                    </span>
                    <span className="rounded-lg bg-sky-50 px-2 py-0.5 font-bold text-[11px] text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                      {userCount} Users
                    </span>
                  </div>



                  {/* Direct Permissions Configuration Navigation */}
                  <Link
                    href={`/roles/${role.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between w-full rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 transition mt-2 cursor-pointer"
                  >
                    <span>Assign Permissions</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Role Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Create New Role</h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-300">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                  <span>{formError}</span>
                </div>
                {Object.keys(createFieldErrors).length > 0 && (
                  <ul className="mt-2 list-disc list-inside space-y-0.5 pl-5 font-normal text-red-600 dark:text-red-400">
                    {Object.entries(createFieldErrors).map(([field, msg]) => (
                      <li key={field}>
                        <span className="font-semibold capitalize">{field.replace('_', ' ')}</span>: {msg}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Role Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., SUB_ADMIN"
                    value={roleCode}
                    onChange={(e) => {
                      setRoleCode(e.target.value.toUpperCase().replace(/\s+/g, '_'));
                      clearCreateFieldError('role_code');
                      clearCreateFieldError('roleCode');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm font-mono dark:bg-slate-800 dark:text-white ${
                      isRoleCodeTaken || createFieldErrors.role_code || createFieldErrors.roleCode
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {(createFieldErrors.role_code || createFieldErrors.roleCode) ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{createFieldErrors.role_code || createFieldErrors.roleCode}</span>
                    </p>
                  ) : roleCode.trim() ? (
                    isRoleCodeTaken ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>Role code already exists</span>
                      </p>
                    ) : (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>Role code is available</span>
                      </p>
                    )
                  ) : null}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Role Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Store Administrator"
                    value={roleName}
                    onChange={(e) => {
                      setRoleName(e.target.value);
                      clearCreateFieldError('role_name');
                      clearCreateFieldError('roleName');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm bg-white dark:bg-slate-800 dark:text-white ${
                      createFieldErrors.role_name || createFieldErrors.roleName
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {(createFieldErrors.role_name || createFieldErrors.roleName) && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{createFieldErrors.role_name || createFieldErrors.roleName}</span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Role responsibilities and operational boundaries"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    clearCreateFieldError('description');
                  }}
                  className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm bg-white dark:bg-slate-800 dark:text-white ${
                    createFieldErrors.description
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {createFieldErrors.description && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{createFieldErrors.description}</span>
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Attach Permissions ({selectedPermIds.length} selected)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (permissions) {
                        if (selectedPermIds.length === permissions.length) {
                          setSelectedPermIds([]);
                        } else {
                          setSelectedPermIds(permissions.map((p) => p.id));
                        }
                      }
                    }}
                    className="text-[11px] text-emerald-600 hover:underline font-semibold"
                  >
                    {selectedPermIds.length === permissions?.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-700 space-y-2">
                  {permissions?.map((p: PermissionItem) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 p-1 rounded">
                      <input
                        type="checkbox"
                        checked={selectedPermIds.includes(p.id)}
                        onChange={() => handleToggleCreatePerm(p.id)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {p.permission_code}
                      </span>
                      <span className="text-[11px] text-slate-400">({p.module})</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createRoleMutation.isPending || isRoleCodeTaken}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {createRoleMutation.isPending ? 'Creating...' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Role Modal */}
      {editingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit Role: {editingRole.role_name}
              </h3>
              <button
                onClick={() => setEditingRole(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-300">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                  <span>{editError}</span>
                </div>
                {Object.keys(editFieldErrors).length > 0 && (
                  <ul className="mt-2 list-disc list-inside space-y-0.5 pl-5 font-normal text-red-600 dark:text-red-400">
                    {Object.entries(editFieldErrors).map(([field, msg]) => (
                      <li key={field}>
                        <span className="font-semibold capitalize">{field.replace('_', ' ')}</span>: {msg}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Role Name *
                </label>
                <input
                  type="text"
                  required
                  value={editRoleName}
                  onChange={(e) => {
                    setEditRoleName(e.target.value);
                    clearEditFieldError('role_name');
                    clearEditFieldError('roleName');
                  }}
                  className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm font-mono bg-white dark:bg-slate-800 dark:text-white ${
                    editFieldErrors.role_name || editFieldErrors.roleName
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {(editFieldErrors.role_name || editFieldErrors.roleName) && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{editFieldErrors.role_name || editFieldErrors.roleName}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => {
                    setEditDescription(e.target.value);
                    clearEditFieldError('description');
                  }}
                  className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm bg-white dark:bg-slate-800 dark:text-white ${
                    editFieldErrors.description
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {editFieldErrors.description && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{editFieldErrors.description}</span>
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Permissions ({editPermIds.length} attached)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (permissions) {
                        if (editPermIds.length === permissions.length) {
                          setEditPermIds([]);
                        } else {
                          setEditPermIds(permissions.map((p) => p.id));
                        }
                      }
                    }}
                    className="text-[11px] text-emerald-600 hover:underline font-semibold"
                  >
                    {editPermIds.length === permissions?.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-700 space-y-2">
                  {permissions?.map((p: PermissionItem) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 p-1 rounded">
                      <input
                        type="checkbox"
                        checked={editPermIds.includes(p.id)}
                        onChange={() => handleToggleEditPerm(p.id)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {p.permission_code}
                      </span>
                      <span className="text-[11px] text-slate-400">({p.module})</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateRoleMutation.isPending}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {updateRoleMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Role Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteRoleConfirm.isOpen}
        title="Delete Security Role"
        message={`Are you sure you want to permanently delete role "${deleteRoleConfirm.roleName}"? All assigned permissions and user bindings will be detached.`}
        confirmText="Delete Role"
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteRoleMutation.isPending}
        onConfirm={() => {
          if (deleteRoleConfirm.roleId) {
            deleteRoleMutation.mutate(deleteRoleConfirm.roleId, {
              onSettled: () => {
                setDeleteRoleConfirm({ isOpen: false, roleId: null, roleName: '' });
              },
            });
          }
        }}
        onCancel={() => setDeleteRoleConfirm({ isOpen: false, roleId: null, roleName: '' })}
      />
    </AppLayout>
  );
}
