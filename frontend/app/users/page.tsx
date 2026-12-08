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
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { userService } from '../../services/user.service';
import { roleService } from '../../services/role.service';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../lib/constants';
import { formatDate } from '../../lib/utils';
import { UserItem } from '../../types/user';
import { RoleItem } from '../../types/role';
import {
  UserPlus,
  Users,
  UserCheck,
  UserX,
  CheckCircle,
  Ban,
  Trash2,
  ExternalLink,
  Edit,
  Eye,
  Plus,
  ShieldCheck,
  Shield,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Filter,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';

const PAGE_SIZE = 10;

interface UserTableRowProps {
  user: UserItem;
  level?: number;
  canUpdate: boolean;
  canDelete: boolean;
  canStatus: boolean;
  canCreate: boolean;
  onAddSubUser: (parentUser: UserItem) => void;
  onDelete: (user: UserItem) => void;
  onToggleStatus: (id: number, currentStatus: string) => void;
}

function UserTableRow({
  user,
  level = 0,
  canUpdate,
  canDelete,
  canStatus,
  canCreate,
  onAddSubUser,
  onDelete,
  onToggleStatus,
}: UserTableRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { hasPermission } = usePermission();
  const canCreateRole = hasPermission(PERMISSIONS.ROLE_CREATE);

  const { data: subData, isLoading: isSubLoading } = useQuery({
    queryKey: ['sub-users', user.id],
    queryFn: () => userService.listUsers({ parent_id: user.id, limit: 100 }),
    enabled: isExpanded,
  });

  const initial = user.username ? user.username.charAt(0).toUpperCase() : 'U';
  const hasSubordinates =
    (user.subordinates_count !== undefined && user.subordinates_count > 0) ||
    Boolean(user.can_create_users);

  return (
    <React.Fragment>
      <tr className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
        {/* Dropdown Arrow Mark for Next Level Users */}
        <td className="w-10 px-3 py-3.5 text-center">
          {hasSubordinates ? (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className={`inline-flex items-center justify-center h-6 w-6 rounded-lg transition cursor-pointer ${
                isExpanded
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
              title={
                isExpanded
                  ? 'Collapse next level users'
                  : `Expand to view next level users (${user.subordinates_count || 0})`
              }
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span className="inline-block w-4 text-center text-slate-300 dark:text-slate-700 font-bold">
              •
            </span>
          )}
        </td>

        {/* User Details */}
        <td className="px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
              {initial}
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Link
                  href={`/users/${user.id}`}
                  className="font-semibold text-slate-900 transition-colors hover:text-emerald-600 dark:text-slate-100 dark:hover:text-emerald-400 truncate"
                >
                  {user.username}
                </Link>
                {user.subordinates_count !== undefined && user.subordinates_count > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.2 text-[10px] font-bold text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/50 dark:border-emerald-800/40 dark:text-emerald-300">
                    <Users className="h-2.5 w-2.5" />
                    <span>{user.subordinates_count}</span>
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-400 truncate">
                {user.email}
              </span>
            </div>
          </div>
        </td>

        {/* Employee ID */}
        <td className="px-6 py-3.5">
          <span className="font-mono text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200/60 dark:bg-emerald-950/40 dark:border-emerald-800/40 dark:text-emerald-400 inline-block">
            {user.employee_id || user.customer_id}
          </span>
        </td>

        {/* Assigned Roles */}
        <td className="px-6 py-3.5">
          <div className="flex flex-wrap gap-1">
            {user.roles && user.roles.length > 0 ? (
              user.roles.map((r, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200/60 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
                >
                  <Shield className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                  {r}
                </span>
              ))
            ) : (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-400 dark:bg-slate-800">
                NO ROLE
              </span>
            )}
          </div>
        </td>

        {/* Status */}
        <td className="px-6 py-3.5">
          <StatusBadge status={user.status} />
        </td>

        {/* Actions */}
        <td className="px-6 py-3.5 text-right">
          <div className="flex items-center justify-end gap-1">
            {/* Quick Create Role inside user if target user has role/user creation permissions */}
            {Boolean(user.can_create_roles || user.can_create_users) && canCreateRole && (
              <Link
                href={`/roles/create?parentId=${user.id}`}
                className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/40 dark:text-indigo-400 transition cursor-pointer"
                title={`Create role under ${user.username}`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
              </Link>
            )}

            {/* Quick Add Sub-User if user can create users */}
            {user.can_create_users && canCreate && (
              <button
                onClick={() => onAddSubUser(user)}
                className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40 dark:text-emerald-400 transition cursor-pointer"
                title={`Create next level user under ${user.username}`}
              >
                <UserPlus className="h-3.5 w-3.5" />
              </button>
            )}

            {/* View Details Link */}
            <Link
              href={`/users/${user.id}`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
              title="View User Details"
            >
              <Eye className="h-3.5 w-3.5" />
            </Link>

            {/* Edit User */}
            {canUpdate && (
              <Link
                href={`/users/${user.id}/edit`}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                title="Edit User"
              >
                <Edit className="h-3.5 w-3.5 text-blue-500" />
              </Link>
            )}

            {/* Toggle Status */}
            {canStatus && (
              <button
                onClick={() => onToggleStatus(user.id, user.status)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title={user.status === 'ACTIVE' ? 'Deactivate User' : 'Activate User'}
              >
                {user.status === 'ACTIVE' ? (
                  <UserX className="h-3.5 w-3.5 text-rose-500 hover:text-rose-600" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 text-emerald-500 hover:text-emerald-600" />
                )}
              </button>
            )}

            {/* Delete User */}
            {canDelete && (
              <button
                onClick={() => onDelete(user)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition cursor-pointer"
                title="Delete User"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </td>
      </tr>

      {/* Expanded Sub-Table for Next Level Users */}
      {isExpanded && (
        <tr className="bg-slate-50/50 dark:bg-slate-950/40">
          <td colSpan={6} className="p-0 border-y border-slate-200 dark:border-slate-800">
            <div className="py-3 px-4 pl-8 sm:pl-12 border-l-4 border-emerald-500 bg-slate-50/50 dark:bg-slate-950/30">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Next Level Users under {user.full_name || user.username}
                  </span>
                  <span className="font-mono text-[10px] rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 font-bold">
                   ({subData?.items?.length ?? user.subordinates_count ?? 0})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {Boolean(user.can_create_roles || user.can_create_users) && canCreateRole && (
                    <Link
                      href={`/roles/create?parentId=${user.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/40 dark:bg-indigo-950/40 dark:text-indigo-300 transition cursor-pointer"
                      title={`Create custom role under ${user.full_name || user.username}`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Create Role</span>
                    </Link>
                  )}
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => onAddSubUser(user)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                      title={`Add a sub-user under ${user.full_name || user.username}`}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Add Sub-User</span>
                    </button>
                  )}
                </div>
              </div>

              {isSubLoading ? (
                <div className="py-6 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                  <span>Loading next level users...</span>
                </div>
              ) : (subData?.items?.length ?? 0) === 0 ? (
                <div className="py-5 text-center text-slate-400 text-xs bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                  No next level users found under {user.username}.
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                    <thead className="border-b border-slate-200 bg-slate-50/80 font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 text-[10px]">
                      <tr>
                        <th className="w-10 px-2 py-2.5 text-center"></th>
                        <th className="px-6 py-2.5">User Details</th>
                        <th className="px-6 py-2.5">Employee ID</th>
                        <th className="px-6 py-2.5">Assigned Roles</th>
                        <th className="px-6 py-2.5">Status</th>
                        <th className="px-6 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {subData?.items.map((subUser) => (
                        <UserTableRow
                          key={subUser.id}
                          user={subUser}
                          level={level + 1}
                          canUpdate={canUpdate}
                          canDelete={canDelete}
                          canStatus={canStatus}
                          canCreate={canCreate}
                          onAddSubUser={onAddSubUser}
                          onDelete={onDelete}
                          onToggleStatus={onToggleStatus}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </React.Fragment>
  );
}

export default function UsersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    userId: number | null;
    username: string;
  }>({
    isOpen: false,
    userId: null,
    username: '',
  });

  const {
    data: usersData,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['users', { page, pageSize, search: debouncedSearch, statusFilter, roleFilter }],
    queryFn: () =>
      userService.listUsers({
        page,
        limit: pageSize,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        role: roleFilter !== 'ALL' ? roleFilter : undefined,
        parent_id: debouncedSearch.trim() ? undefined : 0,
      }),
  });

  const handleAddSubUser = (parentUser?: UserItem) => {
    if (parentUser) {
      router.push(`/users/create?parentId=${parentUser.id}`);
    } else {
      router.push('/users/create');
    }
  };

  const { data: roles } = useQuery({
    queryKey: ['roles'],
    queryFn: () => roleService.listRoles({ scope: 'assignable' }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      userService.updateUserStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['sub-users'] });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: number) => userService.deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['sub-users'] });
    },
  });

  // Operational users (exclude super_admin users completely from the user list)
  const operationalUsers = useMemo(() => {
    const items = usersData?.items || [];
    return items.filter((u: UserItem) => {
      const isSuperAdminUser =
        u.roles?.some((r) => r.toUpperCase() === 'SUPER_ADMIN') ||
        u.username.toLowerCase() === 'superadmin';
      return !isSuperAdminUser;
    });
  }, [usersData?.items]);

  // Operational roles (scoped to assignable roles for the logged-in user's hierarchy)
  const operationalRoles = useMemo(() => {
    return (roles || []).filter((r: RoleItem) => {
      if (r.role_code === 'SUPER_ADMIN' || r.role_name === 'SUPER_ADMIN') return false;
      return true;
    });
  }, [roles]);

  const displayedUsers = operationalUsers;

  // Aggregate Metrics from backend totals scoped to the logged-in user's direct hierarchy
  const totalUsersCount = usersData?.pagination?.total ?? usersData?.summary?.total ?? operationalUsers.length;
  const activeUsersCount =
    usersData?.summary?.active ?? operationalUsers.filter((u) => u.status === 'ACTIVE').length;
  const suspendedUsersCount =
    usersData?.summary?.inactive ?? operationalUsers.filter((u) => u.status !== 'ACTIVE').length;
  const rolesCount = operationalRoles.length;

  const totalPages = Math.max(
    usersData?.pagination?.totalPages || Math.ceil(totalUsersCount / pageSize),
    1
  );

  return (
    <AppLayout>
      <PageHeader
        className='border-none mb-0'
        title="Users"
        description="Manage VendSago staff, franchise partners, operators, and technician accounts."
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
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Create Role</span>
              </Link>
            )}
            {hasPermission(PERMISSIONS.USER_CREATE) && (
              <Link
                href="/users/create"
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add User</span>
              </Link>
            )}
          </div>
        }
      />

      {/* KPI Metric Cards (CPIP style) */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Users"
          value={isLoading ? '-' : totalUsersCount}
          icon={Users}
          iconColor="text-emerald-600 dark:text-emerald-400"
          description="Registered user accounts"
        />
        <MetricCard
          title="Active Accounts"
          value={isLoading ? '-' : activeUsersCount}
          icon={UserCheck}
          iconColor="text-sky-600 dark:text-sky-400"
          description="Currently active and operational"
        />
        <MetricCard
          title="Inactive / Suspended"
          value={isLoading ? '-' : suspendedUsersCount}
          icon={UserX}
          iconColor="text-amber-600 dark:text-amber-400"
          description="Accounts restricted from login"
        />
        <MetricCard
          title="Configured Roles"
          value={isLoading ? '-' : rolesCount}
          icon={ShieldCheck}
          iconColor="text-indigo-600 dark:text-indigo-400"
          description="Assigned role definitions"
        />
      </div>

      {/* Search & Filters Toolbar */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <SearchBar
            placeholder="Search by Employee ID, username, email..."
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            className="max-w-md"
          />

          <div className="flex flex-wrap items-center gap-3">
            {/* Status Filter */}
            <CustomSelect
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'All Statuses', value: 'ALL' },
                { label: 'ACTIVE', value: 'ACTIVE' },
                { label: 'INACTIVE', value: 'INACTIVE' },
                { label: 'SUSPENDED', value: 'SUSPENDED' },
              ]}
              icon={<Filter className="h-3.5 w-3.5" />}
              placeholder="Status"
              className="min-w-[140px]"
            />

            {/* Role Filter */}
            <CustomSelect
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'All Roles', value: 'ALL' },
                ...operationalRoles.map((r: RoleItem) => ({
                  label: r.role_name,
                  value: r.role_code || r.role_name,
                })),
              ]}
              icon={<Shield className="h-3.5 w-3.5" />}
              placeholder="Role"
              showSearch={true}
              className="min-w-[150px]"
              align="right"
            />

            {(statusFilter !== 'ALL' || roleFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setRoleFilter('ALL');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-emerald-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-emerald-400 transition cursor-pointer"
                title="Reset filters"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Users Table (CPIP Style) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="border-b border-slate-200 bg-slate-50/80 font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="w-10 px-3 py-3.5 text-center"></th>
                <th className="px-6 py-3.5">User Details</th>
                <th className="px-6 py-3.5">Employee ID</th>
                <th className="px-6 py-3.5">Assigned Roles</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                      <span>Loading user directory...</span>
                    </div>
                  </td>
                </tr>
              ) : displayedUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Users className="h-8 w-8 text-slate-400" />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">
                        No users found
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {search || statusFilter !== 'ALL' || roleFilter !== 'ALL'
                          ? 'Try adjusting your search query or filters.'
                          : 'No user accounts available in this tenant.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedUsers.map((u: UserItem) => (
                  <UserTableRow
                    key={u.id}
                    user={u}
                    level={0}
                    canUpdate={hasPermission(PERMISSIONS.USER_UPDATE)}
                    canDelete={hasPermission(PERMISSIONS.USER_DELETE)}
                    canStatus={hasPermission(PERMISSIONS.USER_STATUS)}
                    canCreate={hasPermission(PERMISSIONS.USER_CREATE)}
                    onAddSubUser={handleAddSubUser}
                    onDelete={(user) => {
                      setDeleteConfirmModal({
                        isOpen: true,
                        userId: user.id,
                        username: user.username,
                      });
                    }}
                    onToggleStatus={(id, currentStatus) => {
                      toggleStatusMutation.mutate({
                        id,
                        status: currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                      });
                    }}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalUsersCount > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-6 py-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row">
            <div>
              Showing{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {(page - 1) * pageSize + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {Math.min(page * pageSize, totalUsersCount)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {totalUsersCount}
              </span>{' '}
              users
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <option value={5}>5 / page</option>
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
              <button
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <span className="px-2 font-medium">
                Page {page} of {totalPages}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={page >= totalPages}
                className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete User Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteConfirmModal.isOpen}
        title="Delete User Account"
        message={`Are you sure you want to permanently delete user "${deleteConfirmModal.username}"? This action cannot be undone.`}
        confirmText="Delete User"
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteUserMutation.isPending}
        onConfirm={() => {
          if (deleteConfirmModal.userId) {
            deleteUserMutation.mutate(deleteConfirmModal.userId, {
              onSettled: () => {
                setDeleteConfirmModal({ isOpen: false, userId: null, username: '' });
              },
            });
          }
        }}
        onCancel={() => setDeleteConfirmModal({ isOpen: false, userId: null, username: '' })}
      />
    </AppLayout>
  );
}
