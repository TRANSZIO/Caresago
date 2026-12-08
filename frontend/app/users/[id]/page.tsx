'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../../components/layout/AppLayout';
import { PageHeader } from '../../../components/common/PageHeader';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { ConfirmModal } from '../../../components/common/ConfirmModal';
import { Drawer } from '../../../components/common/Drawer';
import { useAuth } from '../../../providers/AuthProvider';
import { userService } from '../../../services/user.service';
import { roleService } from '../../../services/role.service';
import { permissionService } from '../../../services/permission.service';
import { sessionService } from '../../../services/session.service';
import { historyService } from '../../../services/history.service';
import { usePermission } from '../../../hooks/usePermission';
import { PERMISSIONS } from '../../../lib/constants';
import { RoleItem } from '../../../types/role';
import { PermissionItem } from '../../../types/permission';
import {
  ArrowLeft,
  User,
  Shield,
  KeyRound,
  History,
  Laptop,
  Mail,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Search,
  Lock,
  RefreshCw,
  Trash2,
  Plus,
  Phone,
  Clock,
  LogOut,
  MapPin,
  Edit,
  UserCheck,
  UserX,
  Network,
  X,
  ShieldCheck,
  UserPlus,
  AlertTriangle,
  Info,
} from 'lucide-react';

export default function UserDetailPage() {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent"></div>
          </div>
        }
      >
        <UserDetailContent />
      </Suspense>
    </AppLayout>
  );
}

// Permissions helper utilities (hoisted to module scope to avoid TDZ issues)
function getPermCode(p: unknown): string {
  if (!p) return '';
  if (typeof p === 'string') return p;
  const obj = p as { permission_code?: string; name?: string; code?: string };
  return obj.permission_code || obj.name || obj.code || '';
}

function getPermModule(p: unknown): string {
  if (!p) return 'GENERAL';
  if (typeof p === 'string') {
    const parts = p.split('.');
    return parts.length > 1 ? parts[0].toUpperCase() : 'GENERAL';
  }
  const obj = p as { module_name?: string; module?: string; permission_code?: string };
  if (obj.module_name) return obj.module_name.toUpperCase();
  if (obj.module) return obj.module.toUpperCase();
  const code = getPermCode(p);
  const parts = code.split('.');
  return parts.length > 1 ? parts[0].toUpperCase() : 'GENERAL';
}

function UserDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const userId = Number(params?.id);
  const canUpdateUser = hasPermission(PERMISSIONS.USER_UPDATE);
  const canCreateUser = hasPermission(PERMISSIONS.USER_CREATE);
  const canCreateRole = hasPermission(PERMISSIONS.ROLE_CREATE);
  const canUpdateRole = hasPermission(PERMISSIONS.ROLE_ASSIGN);
  const canChangeStatus = hasPermission(PERMISSIONS.USER_STATUS);
  const canRevokeSession = hasPermission(PERMISSIONS.SESSION_REVOKE);
  const canAssignPermission =
    hasPermission(PERMISSIONS.PERMISSION_ASSIGN) ||
    hasPermission('permission.assign') ||
    hasPermission(PERMISSIONS.ROLE_ASSIGN);

  // Determine current logged-in user admin tier
  const isCurrentAdminSuperAdmin =
    currentUser?.username?.toLowerCase() === 'superadmin' ||
    currentUser?.roles?.some((r) => r.toUpperCase().includes('SUPER_ADMIN'));

  const currentAdminPermsSet = useMemo(() => {
    return new Set((currentUser?.permissions || []).map((p) => p.toUpperCase()));
  }, [currentUser]);

  // Tabs: identical to Profile page without payments
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'overview' | 'roles' | 'history' | 'security'>(
    tabParam === 'roles'
      ? 'roles'
      : tabParam === 'history'
      ? 'history'
      : tabParam === 'security'
      ? 'security'
      : 'overview'
  );

  useEffect(() => {
    if (tabParam === 'roles') setActiveTab('roles');
    else if (tabParam === 'history') setActiveTab('history');
    else if (tabParam === 'security') setActiveTab('security');
    else if (tabParam === 'overview') setActiveTab('overview');
  }, [tabParam]);

  const handleTabChange = (tab: 'overview' | 'roles' | 'history' | 'security') => {
    setActiveTab(tab);
    router.replace(`/users/${userId}?tab=${tab}`);
  };

  // State
  const [permSearch, setPermSearch] = useState('');
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Drawers state
  const [isAssignRoleOpen, setIsAssignRoleOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<number | undefined>(undefined);
  const [assignError, setAssignError] = useState('');
  const [roleSearchFilter, setRoleSearchFilter] = useState('');

  const [isAddDirectPermOpen, setIsAddDirectPermOpen] = useState(false);
  const [selectedPermId, setSelectedPermId] = useState<number | undefined>(undefined);
  const [directPermError, setDirectPermError] = useState('');
  const [drawerPermSearch, setDrawerPermSearch] = useState('');

  // Confirm modals state
  const [unassignConfirm, setUnassignConfirm] = useState<{
    isOpen: boolean;
    roleId: number | null;
    roleName: string;
  }>({
    isOpen: false,
    roleId: null,
    roleName: '',
  });

  const [revokePermConfirm, setRevokePermConfirm] = useState<{
    isOpen: boolean;
    permissionId: number | null;
    permissionCode: string;
  }>({
    isOpen: false,
    permissionId: null,
    permissionCode: '',
  });

  const [sessionConfirmModal, setSessionConfirmModal] = useState<{
    isOpen: boolean;
    sessionId: string;
    browserName: string;
  }>({
    isOpen: false,
    sessionId: '',
    browserName: '',
  });
  const [revokingSessionId, setRevokingSessionId] = useState<string | number | null>(null);

  // Queries
  const {
    data: user,
    isLoading: isUserLoading,
    refetch: refetchUser,
  } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => userService.getUserById(userId),
    enabled: !isNaN(userId),
  });

  // Fetch only assignable roles strictly created by the user's creator
  const { data: allRoles = [] } = useQuery<RoleItem[]>({
    queryKey: ['roles-for-assignment', userId, user?.created_by, currentUser?.id],
    queryFn: () =>
      roleService.listRoles({
        scope: 'assignable',
        parent_id: user?.created_by || undefined,
      }),
    enabled: Boolean(user),
  });

  const { data: permsData = [] } = useQuery<PermissionItem[]>({
    queryKey: ['all-permissions'],
    queryFn: () => permissionService.listPermissions(),
  });

  const {
    data: sessionsData,
    isLoading: isSessionsLoading,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ['user-sessions', userId],
    queryFn: () => sessionService.listSessions(userId ? { userId } : undefined),
    enabled: Boolean(userId),
  });

  const {
    data: historyData,
    isLoading: isHistoryLoading,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['user-login-history', userId],
    queryFn: () => historyService.listLoginHistory(userId ? { userId } : undefined),
    enabled: Boolean(userId),
  });

  // Mutations
  const assignRoleMutation = useMutation({
    mutationFn: (roleIdToAssign: number) =>
      roleService.assignRole({ user_id: userId, role_id: roleIdToAssign }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', userId] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setIsAssignRoleOpen(false);
      setSelectedRoleId(undefined);
      setActionNotice({ type: 'success', message: 'Role assigned successfully to user!' });
      setTimeout(() => setActionNotice(null), 3000);
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to assign role.'
          : 'Failed to assign role.';
      setAssignError(msg);
    },
  });

  const unassignRoleMutation = useMutation({
    mutationFn: (roleIdToUnassign: number) =>
      roleService.unassignRole({ user_id: userId, role_id: roleIdToUnassign }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', userId] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setUnassignConfirm({ isOpen: false, roleId: null, roleName: '' });
      setActionNotice({ type: 'success', message: 'Role removed from user successfully!' });
      setTimeout(() => setActionNotice(null), 3000);
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to remove role.'
          : 'Failed to remove role.';
      setActionNotice({ type: 'error', message: msg });
      setTimeout(() => setActionNotice(null), 3500);
    },
  });

  const assignDirectPermissionMutation = useMutation({
    mutationFn: (permissionId: number) =>
      permissionService.assignDirectPermission({
        user_id: userId,
        permission_id: permissionId,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', userId] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setIsAddDirectPermOpen(false);
      setSelectedPermId(undefined);
      setActionNotice({ type: 'success', message: 'Direct permission assigned successfully!' });
      setTimeout(() => setActionNotice(null), 3000);
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to assign direct permission.'
          : 'Failed to assign direct permission.';
      setDirectPermError(msg);
    },
  });

  const revokeDirectPermissionMutation = useMutation({
    mutationFn: (permissionId: number) =>
      permissionService.revokeDirectPermission(userId, permissionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', userId] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setRevokePermConfirm({ isOpen: false, permissionId: null, permissionCode: '' });
      setActionNotice({ type: 'success', message: 'Direct permission removed successfully!' });
      setTimeout(() => setActionNotice(null), 3000);
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to revoke direct permission.'
          : 'Failed to revoke direct permission.';
      setActionNotice({ type: 'error', message: msg });
      setTimeout(() => setActionNotice(null), 3500);
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (nextStatus: string) => userService.updateUserStatus(userId, nextStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', userId] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setActionNotice({ type: 'success', message: 'Account status updated successfully!' });
      setTimeout(() => setActionNotice(null), 3000);
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to update status.'
          : 'Failed to update status.';
      setActionNotice({ type: 'error', message: msg });
      setTimeout(() => setActionNotice(null), 3500);
    },
  });

  const handleRevokeSingleSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    try {
      await sessionService.revokeSession(sessionId);
      refetchSessions();
      setActionNotice({ type: 'success', message: 'User web session terminated successfully.' });
      setTimeout(() => setActionNotice(null), 3000);
    } catch {
      setActionNotice({ type: 'error', message: 'Failed to terminate session.' });
      setTimeout(() => setActionNotice(null), 3500);
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRefreshAll = async () => {
    try {
      await Promise.all([refetchUser(), refetchSessions(), refetchHistory()]);
      setActionNotice({ type: 'success', message: 'User profile refreshed!' });
      setTimeout(() => setActionNotice(null), 2500);
    } catch {
      setActionNotice({ type: 'error', message: 'Failed to refresh data.' });
    }
  };

  // Process data for UI
  const userRolesList = useMemo(() => {
    if (!user) return [];
    if (user.user_roles && Array.isArray(user.user_roles)) {
      return user.user_roles.map(
        (ur: { role?: { role_name?: string; role_code?: string } }) =>
          ur.role?.role_name?.replace(/_/g, ' ') || ur.role?.role_code || 'User'
      );
    }
    return user.roles || [];
  }, [user]);

  const isTargetUserSuperAdmin =
    user?.username?.toLowerCase() === 'superadmin' ||
    user?.user_roles?.some(
      (ur: { role?: { role_code?: string; role_name?: string } }) =>
        ur.role?.role_code === 'SUPER_ADMIN' || ur.role?.role_name === 'SUPER_ADMIN'
    ) ||
    (user?.roles || []).some((r: string) => (r || '').toUpperCase().includes('SUPER_ADMIN'));

  const userGrantedPermissions = useMemo(() => {
    if (!user) return [];
    return (user.permissions as string[]) || [];
  }, [user]);

  const rawSessions = sessionsData?.items || (sessionsData as unknown as unknown[]) || [];
  const sessions = Array.isArray(rawSessions) ? rawSessions : [];
  const activeSessions = sessions.filter((s: unknown) => {
    const status = (s as { status?: string })?.status;
    return !status || status.toUpperCase() === 'ACTIVE';
  });

  const rawHistory = historyData?.items || (historyData as unknown as unknown[]) || [];
  const loginHistory = Array.isArray(rawHistory) ? rawHistory : [];

  // 1. FILTER POSSIBLE ROLES:
  // - Roles are already scoped to assignable roles authored by creator tier (`scope=assignable`)
  // - Exclude root SUPER_ADMIN
  // - Exclude roles already assigned to target user
  const assignableRoles = useMemo(() => {
    if (!user || !allRoles) return [];
    const assignedRoleIds = new Set(
      (user.user_roles || []).map((ur: { role_id: number; role?: { id: number } }) => ur.role?.id || ur.role_id)
    );

    return allRoles.filter((r) => {
      const isSuperAdminRole =
        r.role_code === 'SUPER_ADMIN' || r.role_name === 'SUPER_ADMIN';
      if (isSuperAdminRole) return false;
      return !assignedRoleIds.has(r.id);
    });
  }, [user, allRoles]);

  const filteredDrawerRoles = useMemo(() => {
    if (!roleSearchFilter.trim()) return assignableRoles;
    const q = roleSearchFilter.toLowerCase();
    return assignableRoles.filter(
      (r) =>
        r.role_name.toLowerCase().includes(q) ||
        (r.role_code || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
    );
  }, [assignableRoles, roleSearchFilter]);

  // 2. FILTER POSSIBLE PERMISSIONS:
  // - Exclude permissions already owned by target user (neither via roles nor direct assignments)
  // - If Super Admin: all platform permissions not yet owned by target user
  // - If OEM / Admin: ONLY permissions personally owned/possessed by logged-in admin AND not yet owned by target user!
  const targetUserOwnedPermCodes = useMemo(() => {
    if (!user) return new Set<string>();
    if (isTargetUserSuperAdmin) {
      return new Set((permsData || []).map((p) => p.permission_code.trim().toUpperCase()));
    }
    const codes = new Set<string>();

    // 1. From aggregated user.permissions (strings or objects)
    const list = (user.permissions as unknown[]) || [];
    list.forEach((item) => {
      const c = getPermCode(item);
      if (c) codes.add(c.trim().toUpperCase());
    });

    // 2. From assigned user_roles -> role.permissions
    if (Array.isArray(user.user_roles)) {
      user.user_roles.forEach((ur: { role?: { permissions?: Array<{ permission?: { permission_code?: string }; permission_code?: string }> } }) => {
        const rPerms = ur.role?.permissions || [];
        rPerms.forEach((rp) => {
          const c = rp.permission?.permission_code || rp.permission_code;
          if (c) codes.add(c.trim().toUpperCase());
        });
      });
    }

    // 3. From direct_permissions / user_permissions
    const directs = (user.direct_permissions || (user as unknown as { user_permissions?: unknown[] }).user_permissions || []) as Array<{
      permission?: { permission_code?: string };
      permission_code?: string;
    }>;
    directs.forEach((dp) => {
      const c = dp.permission?.permission_code || dp.permission_code;
      if (c) codes.add(c.trim().toUpperCase());
    });

    return codes;
  }, [user, isTargetUserSuperAdmin, permsData]);

  const targetUserOwnedPermIds = useMemo(() => {
    if (!user) return new Set<number>();
    const ids = new Set<number>();

    // From direct_permissions / user_permissions
    const directs = (user.direct_permissions || (user as unknown as { user_permissions?: unknown[] }).user_permissions || []) as Array<{
      permission_id?: number;
      permission?: { id?: number };
    }>;
    directs.forEach((dp) => {
      const id = dp.permission?.id || dp.permission_id;
      if (id) ids.add(id);
    });

    // From user_roles
    if (Array.isArray(user.user_roles)) {
      user.user_roles.forEach((ur: { role?: { permissions?: Array<{ permission_id?: number; permission?: { id?: number } }> } }) => {
        const rPerms = ur.role?.permissions || [];
        rPerms.forEach((rp) => {
          const id = rp.permission?.id || rp.permission_id;
          if (id) ids.add(id);
        });
      });
    }

    return ids;
  }, [user]);

  const assignablePermissions = useMemo(() => {
    if (!permsData) return [];
    return permsData.filter((p) => {
      const codeUpper = (p.permission_code || '').trim().toUpperCase();

      // Must not already be owned by target user (via assigned roles or direct permissions)
      if (targetUserOwnedPermCodes.has(codeUpper)) return false;
      if (targetUserOwnedPermIds.has(p.id)) return false;

      // Must be possessed by the logged-in admin (unless Super Admin)
      if (isCurrentAdminSuperAdmin) return true;
      return currentAdminPermsSet.has(codeUpper);
    });
  }, [permsData, targetUserOwnedPermCodes, targetUserOwnedPermIds, isCurrentAdminSuperAdmin, currentAdminPermsSet]);

  const filteredDrawerPermissions = useMemo(() => {
    if (!drawerPermSearch.trim()) return assignablePermissions;
    const q = drawerPermSearch.toLowerCase();
    return assignablePermissions.filter(
      (p) =>
        p.permission_code.toLowerCase().includes(q) ||
        (p.permission_name || '').toLowerCase().includes(q) ||
        (p.module_name || '').toLowerCase().includes(q)
    );
  }, [assignablePermissions, drawerPermSearch]);



  // ONLY GRANTED MODULES & PERMISSIONS: Filter platform permissions down to only those granted to this user
  const grantedModulesMap = useMemo(() => {
    const map: Record<string, unknown[]> = {};
    permsData.forEach((p: unknown) => {
      const code = getPermCode(p);
      const isGranted = isTargetUserSuperAdmin || userGrantedPermissions.includes(code);
      if (isGranted) {
        const mod = getPermModule(p);
        if (!map[mod]) map[mod] = [];
        map[mod].push(p);
      }
    });
    return map;
  }, [permsData, userGrantedPermissions, isTargetUserSuperAdmin]);

  const totalGrantedCount = useMemo(() => {
    return Object.values(grantedModulesMap).reduce((sum, arr) => sum + arr.length, 0);
  }, [grantedModulesMap]);

  const formatDate = (dateVal?: string | Date | null) => {
    if (!dateVal) return 'Never / None';
    try {
      return new Date(dateVal).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return String(dateVal);
    }
  };

  const formatIpAddress = (ip?: string): string => {
    if (!ip || ip === '0:0:0:0:0:0:0:1' || ip === '::1' || ip === 'unknown') return '127.0.0.1';
    return ip;
  };

  const displayName = user?.full_name || user?.username || 'User';
  const displayEmail = user?.email || '-';
  const displayMobile =
    (user as unknown as { mobile_number?: string; phone?: string })?.mobile_number ||
    (user as unknown as { mobile_number?: string; phone?: string })?.phone ||
    '';
  const displayAddress = (user as unknown as { address?: string })?.address || '';
  const userInitials = (user?.full_name || user?.username || 'U').charAt(0).toUpperCase();

  const selectedRoleObj = useMemo(() => {
    return allRoles.find((r) => r.id === selectedRoleId);
  }, [allRoles, selectedRoleId]);

  const selectedPermObj = useMemo(() => {
    return permsData.find((p) => p.id === selectedPermId);
  }, [permsData, selectedPermId]);

  return (
    <div className="space-y-4">
      {/* Top Header Actions Navigation */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <button
          onClick={() => router.push('/users')}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Users</span>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition cursor-pointer shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5 text-emerald-500" />
            <span>Refresh</span>
          </button>

          {user && !isTargetUserSuperAdmin && canCreateRole && Boolean(user.can_create_roles || user.can_create_users) && (
            <Link
              href={`/roles/create?parentId=${user.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/40 dark:bg-indigo-950/30 dark:text-indigo-300 transition cursor-pointer shadow-sm"
              title={`Create custom role under ${displayName}`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Create Role</span>
            </Link>
          )}

          {user && !isTargetUserSuperAdmin && canCreateUser && Boolean(user.can_create_users) && (
            <Link
              href={`/users/create?parentId=${user.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer shadow-sm"
              title={`Create sub-user under ${displayName}`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Create Sub-User</span>
            </Link>
          )}

          {user && !isTargetUserSuperAdmin && canChangeStatus && (
            <button
              onClick={() =>
                toggleStatusMutation.mutate(user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
              }
              disabled={toggleStatusMutation.isPending}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold shadow-sm transition cursor-pointer ${
                user.status === 'ACTIVE'
                  ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-400'
                  : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-400'
              }`}
            >
              {user.status === 'ACTIVE' ? (
                <>
                  <UserX className="h-3.5 w-3.5" />
                  <span>Suspend Account</span>
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Activate Account</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <PageHeader
        className="border-none mb-0 pb-0"
        title={user ? `${displayName} Profile` : 'User Profile'}
        description="View account profile, RBAC role assignment, granular permissions, login history, and active web sessions."
      />

      {actionNotice && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-xs font-semibold ${
            actionNotice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {actionNotice.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span>{actionNotice.message}</span>
        </div>
      )}

      {isUserLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="flex items-center gap-2 text-slate-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
            <span className="text-sm font-medium">Loading user profile...</span>
          </div>
        </div>
      ) : !user ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/20">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-2" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">User Record Inaccessible</h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            User record not found or restricted under your current administrative scope.
          </p>
          <button
            onClick={() => router.push('/users')}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
          >
            Back to Users List
          </button>
        </div>
      ) : (
        <>
          {/* Header Profile Card Banner */}
          <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-white to-emerald-500/5 p-6 shadow-sm dark:border-slate-800 dark:from-[#0c121e] dark:via-[#0c121e] dark:to-emerald-500/10">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-2xl border-2 border-emerald-500/20 shadow-sm shrink-0">
                  {userInitials}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white truncate">{displayName}</h2>
                    <span className="font-mono text-xs text-slate-400 font-semibold">@{user.username}</span>
                    <StatusBadge status={user.status || 'ACTIVE'} />
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-emerald-500" /> {displayEmail}
                    </span>
                    {displayMobile && (
                      <span className="flex items-center gap-1.5 font-mono">
                        <Phone className="h-3.5 w-3.5 text-emerald-500" /> +91 {displayMobile}
                      </span>
                    )}
                    {displayAddress && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-emerald-500" /> {displayAddress}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    {userRolesList.length > 0 ? (
                      userRolesList.map((r: string) => (
                        <span
                          key={r}
                          className="inline-flex items-center text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"
                        >
                          <Shield className="h-3 w-3 mr-1 text-emerald-500" />
                          {r}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">No roles assigned</span>
                    )}
                    {(user.employee_id || user.customer_id) && (
                      <span className="text-[11px] text-slate-400 font-mono font-semibold">
                        EMP ID: {user.employee_id || user.customer_id}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {canUpdateUser && !isTargetUserSuperAdmin && (
                <Link
                  href={`/users/${userId}/edit`}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-emerald-700 transition cursor-pointer shrink-0"
                >
                  <Edit className="h-3.5 w-3.5" />
                  <span>Edit Profile</span>
                </Link>
              )}
            </div>
          </div>

          {/* Exact Profile Summary Metric Cards (4 Cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                <Shield className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Assigned Roles</span>
                <div className="font-bold text-sm text-slate-900 dark:text-white">
                  {userRolesList.length} {userRolesList.length === 1 ? 'Role' : 'Roles'}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center font-bold shrink-0">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Granted Permissions</span>
                <div className="font-bold text-sm text-slate-900 dark:text-white">
                  {isTargetUserSuperAdmin ? 'Full Wildcard' : `${userGrantedPermissions.length} Granted`}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-teal-500/10 text-teal-500 flex items-center justify-center font-bold shrink-0">
                <History className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Login History</span>
                <div className="font-bold text-sm text-slate-900 dark:text-white">{loginHistory.length} Events</div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center font-bold shrink-0">
                <Laptop className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Active Sessions</span>
                <div className="font-bold text-sm text-slate-900 dark:text-white">
                  {activeSessions.length} Active
                </div>
              </div>
            </div>
          </div>

          {/* Main Tabs Navigation Bar (4 Exact Profile Tabs) */}
          <div className="flex border-b border-slate-200 dark:border-slate-800 gap-1 overflow-x-auto [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => handleTabChange('overview')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <User className="h-4 w-4" />
              <span>Overview</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('roles')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'roles'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              <span>Roles &amp; Permissions</span>
              {userRolesList.length > 0 && (
                <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {userRolesList.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('history')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'history'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <History className="h-4 w-4" />
              <span>Login History</span>
              {loginHistory.length > 0 && (
                <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {loginHistory.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('security')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'security'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Lock className="h-4 w-4" />
              <span>Sessions &amp; Security</span>
              {activeSessions.length > 0 && (
                <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                  {activeSessions.length}
                </span>
              )}
            </button>
          </div>

          {/* TAB 1: OVERVIEW & PERSONAL DETAILS + HIERARCHY */}
          {activeTab === 'overview' && (
            <div className="space-y-6 animate-in fade-in-50 duration-200">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <User className="h-4 w-4 text-emerald-500" /> Account Profile Details
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Account credentials and organizational contact information.
                  </p>
                </div>

                <div className="space-y-4 max-w-2xl">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Username
                      </label>
                      <input
                        value={user.username}
                        disabled
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-not-allowed"
                      />
                      <p className="text-[10px] text-slate-400">Username is locked to this account.</p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Employee ID
                      </label>
                      <input
                        value={user.employee_id || user.customer_id || '—'}
                        disabled
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono font-semibold text-emerald-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-emerald-400 cursor-not-allowed"
                      />
                      <p className="text-[10px] text-slate-400">Unique organization employee identifier.</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Full Display Name
                    </label>
                    <input
                      value={displayName}
                      disabled
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 cursor-not-allowed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        Email Address
                      </label>
                      <input
                        value={displayEmail}
                        disabled
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 cursor-not-allowed"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        Mobile Number
                      </label>
                      <input
                        value={displayMobile ? `+91 ${displayMobile}` : '—'}
                        disabled
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      Address / Location
                    </label>
                    <input
                      value={displayAddress || 'No physical location registered'}
                      disabled
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 cursor-not-allowed"
                    />
                  </div>

                  {/* Account Metadata Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400 block font-medium">Account Status</span>
                      <div>
                        <StatusBadge status={user.status || 'ACTIVE'} />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400 block font-medium">Registration</span>
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {formatDate(user.created_at)}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400 block font-medium">Last Login</span>
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {formatDate(user.last_login_at)}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400 block font-medium">Last Updated</span>
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <RefreshCw className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {formatDate(user.updated_at)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ROLES & PERMISSIONS */}
          {activeTab === 'roles' && (
            <div className="space-y-6 animate-in fade-in-50 duration-200">
              {/* Assigned Roles Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Shield className="h-4 w-4 text-emerald-500" /> Assigned Roles
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Roles granted to this user providing system access and workflow privileges.
                    </p>
                  </div>

                  {canUpdateRole && !isTargetUserSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setAssignError('');
                        setSelectedRoleId(undefined);
                        setRoleSearchFilter('');
                        setIsAssignRoleOpen(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Assign Role</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {user.user_roles?.length ? (
                    user.user_roles.map(
                      (ur: {
                        id: number;
                        role_id: number;
                        role: { id: number; role_name: string; role_code?: string; description?: string };
                      }) => {
                        const rId = ur.role?.id || ur.role_id;
                        return (
                          <div
                            key={ur.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60 hover:border-slate-300 transition"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <Shield className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                <span className="truncate">{ur.role.role_name.replace(/_/g, ' ')}</span>
                              </div>
                              {ur.role.role_code && (
                                <span className="font-mono text-[10px] text-slate-500 block mt-0.5">
                                  {ur.role.role_code}
                                </span>
                              )}
                            </div>

                            {canUpdateRole && !isTargetUserSuperAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  setUnassignConfirm({
                                    isOpen: true,
                                    roleId: rId,
                                    roleName: ur.role.role_name.replace(/_/g, ' '),
                                  })
                                }
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition cursor-pointer shrink-0"
                                title="Remove Role from User"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      }
                    )
                  ) : (
                    <div className="col-span-full rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 dark:border-slate-800">
                      No active roles assigned yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Direct User Permissions Section (With Add Drawer & Remove) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-emerald-500" /> Direct User Permissions
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Assign granular permissions directly to this account independently of assigned roles.
                    </p>
                  </div>

                  {canAssignPermission && !isTargetUserSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setDirectPermError('');
                        setSelectedPermId(undefined);
                        setDrawerPermSearch('');
                        setIsAddDirectPermOpen(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Direct Permission</span>
                    </button>
                  )}
                </div>

                {user.direct_permissions && user.direct_permissions.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {user.direct_permissions.map(
                      (dp: {
                        id: number;
                        permission_id: number;
                        effect?: string;
                        permission: {
                          id: number;
                          permission_code: string;
                          permission_name?: string;
                          module_name?: string;
                        };
                      }) => {
                        const pId = dp.permission?.id || dp.permission_id;
                        return (
                          <div
                            key={dp.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60 hover:border-slate-300 transition"
                          >
                            <div className="min-w-0 pr-2">
                              <span className="font-mono text-xs font-bold text-slate-900 dark:text-white block truncate">
                                {dp.permission.permission_code}
                              </span>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                                  {dp.effect || 'ALLOW'}
                                </span>
                                {dp.permission.module_name && (
                                  <span className="text-[10px] text-slate-500 truncate">
                                    {dp.permission.module_name}
                                  </span>
                                )}
                              </div>
                            </div>

                            {canAssignPermission && !isTargetUserSuperAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevokePermConfirm({
                                    isOpen: true,
                                    permissionId: pId,
                                    permissionCode: dp.permission.permission_code,
                                  })
                                }
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition cursor-pointer shrink-0"
                                title="Remove Direct Permission"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-800">
                    No direct permissions assigned. All user permissions are currently inherited from assigned roles.
                  </div>
                )}
              </div>

              {/* Granted Permissions Matrix: ONLY GRANTED PERMISSIONS */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-emerald-500" /> Active Granted Permissions ({isTargetUserSuperAdmin ? 'All' : totalGrantedCount})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Permissions active on this account via assigned roles and direct privileges.
                    </p>
                  </div>

                  {!isTargetUserSuperAdmin && totalGrantedCount > 0 && (
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        placeholder="Search granted permissions..."
                        value={permSearch}
                        onChange={(e) => setPermSearch(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  )}
                </div>

                {isTargetUserSuperAdmin ? (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs flex items-center gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">Super Administrator Privileges</span>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                        This user account possesses full wildcard access across all CareSago platform modules.
                      </p>
                    </div>
                  </div>
                ) : totalGrantedCount === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    No active permissions granted to this user. Assign a role or direct permission above.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Object.entries(grantedModulesMap).map(([moduleName, perms]) => {
                      const filtered = perms.filter((p) => {
                        const code = getPermCode(p).toLowerCase();
                        return code.includes(permSearch.toLowerCase());
                      });

                      if (filtered.length === 0) return null;

                      return (
                        <div key={moduleName} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                          <div className="py-2 px-3 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              Module: {moduleName}
                            </span>
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                              {filtered.length} Granted
                            </span>
                          </div>
                          <div className="p-3 divide-y divide-slate-100 dark:divide-slate-800/60 max-h-64 overflow-y-auto">
                            {filtered.map((p, idx) => {
                              const code = getPermCode(p);
                              return (
                                <div key={idx} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                    {code}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                    GRANTED
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LOGIN HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4 animate-in fade-in-50 duration-200">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <History className="h-4 w-4 text-emerald-500" /> Login Activity History
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Recent authentication events and sign-in activity recorded for this user account.
                  </p>
                </div>

                {isHistoryLoading ? (
                  <div className="flex h-32 items-center justify-center">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent"></div>
                  </div>
                ) : loginHistory.length === 0 ? (
                  <div className="p-12 flex flex-col items-center justify-center text-center space-y-2 border border-slate-200 rounded-xl bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="h-12 w-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-1">
                      <History className="h-6 w-6" />
                    </div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white">No Login History</h4>
                    <p className="text-xs text-slate-500">No previous authentication events recorded yet for this account.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {loginHistory.map((h: unknown, idx: number) => {
                      const item = h as {
                        id?: number;
                        login_status?: string;
                        logout_reason?: string;
                        login_time?: string;
                        logout_time?: string;
                        ip_address?: string;
                        browser?: string;
                        device?: string;
                        operating_system?: string;
                      };

                      const isLoggedOut = item.login_status === 'LOGOUT' || !!item.logout_time;
                      const isSuccess = (item.login_status || 'SUCCESS').toUpperCase() === 'SUCCESS' && !isLoggedOut;

                      let reasonLabel = 'Active Session';
                      if (item.logout_reason === 'MANUAL') reasonLabel = 'Manual Logout';
                      else if (item.logout_reason === 'FORCE_LOGOUT') reasonLabel = 'New Login on Browser';
                      else if (item.logout_reason === 'ADMIN_LOGOUT') reasonLabel = 'Admin Revocation';
                      else if (item.logout_reason === 'TOKEN_EXPIRED') reasonLabel = 'Session Expired';
                      else if (isLoggedOut) reasonLabel = 'Session Ended';

                      return (
                        <div
                          key={item.id || idx}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 transition gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isSuccess
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : isLoggedOut
                                  ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isSuccess ? (
                                <CheckCircle2 className="h-4 w-4" />
                              ) : isLoggedOut ? (
                                <LogOut className="h-4 w-4" />
                              ) : (
                                <AlertCircle className="h-4 w-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {isSuccess ? 'Login Successful' : isLoggedOut ? 'Session Logged Out' : 'Failed Sign-in'}
                                </p>
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.2 rounded font-mono ${
                                    isSuccess
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
                                      : 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                                  }`}
                                >
                                  {reasonLabel}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                                IP: {formatIpAddress(item.ip_address)} • {item.browser || item.device || item.operating_system || 'Web Console'}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium block">
                              {formatDate(item.login_time)}
                            </span>
                            {item.logout_time && (
                              <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">
                                Logout: {formatDate(item.logout_time)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SESSIONS & SECURITY */}
          {activeTab === 'security' && (
            <div className="space-y-6 animate-in fade-in-50 duration-200">
              {/* Active Sessions Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Laptop className="h-4 w-4 text-emerald-500" /> Active Web Sessions
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Devices and browser sessions currently logged into this account.
                    </p>
                  </div>
                </div>

                {isSessionsLoading ? (
                  <div className="flex h-24 items-center justify-center">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent"></div>
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="p-8 flex flex-col items-center justify-center text-center space-y-2 border border-slate-200 rounded-xl bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                      <Laptop className="h-5 w-5" />
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">No Active Sessions</h4>
                    <p className="text-[11px] text-slate-500">This user is not currently logged in on any device.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sessions.map((sess: unknown, idx: number) => {
                      const s = sess as {
                        id?: string | number;
                        jwt_id?: string;
                        status?: string;
                        browser?: string;
                        device?: string;
                        operating_system?: string;
                        ip_address?: string;
                        login_time?: string;
                        last_access_time?: string;
                        logout_time?: string;
                      };

                      const isActive = (s.status || 'ACTIVE').toUpperCase() === 'ACTIVE';

                      return (
                        <div
                          key={s.id || idx}
                          className={`p-4 rounded-xl border flex items-center justify-between transition ${
                            isActive
                              ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                              : 'border-slate-200/60 bg-slate-50/70 dark:border-slate-800/60 dark:bg-slate-900/30 opacity-75'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                              }`}
                            >
                              <Laptop className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                                <span>{s.browser || s.device || 'Web Browser Session'}</span>
                                {isActive ? (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300 px-2 py-0.2 rounded border border-emerald-200 dark:border-emerald-900">
                                    Active
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 dark:text-slate-400 px-2 py-0.2 rounded border border-slate-200 dark:border-slate-700">
                                    {s.status === 'LOGGED_OUT' ? 'Logged Out' : 'Revoked'}
                                  </span>
                                )}
                              </h4>
                              <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                                IP: {formatIpAddress(s.ip_address)} • {isActive ? `Last Active: ${formatDate(s.last_access_time || s.login_time)}` : `Ended: ${formatDate(s.logout_time || s.last_access_time)}`}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0">
                            {isActive && s.id && canRevokeSession ? (
                              <button
                                type="button"
                                disabled={revokingSessionId === s.id}
                                onClick={() =>
                                  setSessionConfirmModal({
                                    isOpen: true,
                                    sessionId: String(s.id),
                                    browserName: s.browser || s.device || 'Web Session',
                                  })
                                }
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-400 cursor-pointer"
                              >
                                {revokingSessionId === s.id ? 'Terminating...' : 'Terminate Session'}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-400 px-2 py-1">
                                {isActive ? 'Active' : 'Terminated'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Account Security & Lock Status Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
                <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" /> Account Security &amp; Protection
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Security status, login restrictions, and authentication defense status.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40 space-y-1">
                    <span className="text-slate-500 text-[11px] font-medium block">Account Status</span>
                    <div>
                      <StatusBadge status={user.status || 'ACTIVE'} />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40 space-y-1">
                    <span className="text-slate-500 text-[11px] font-medium block">Account Locked</span>
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {(user as unknown as { account_locked?: boolean })?.account_locked ? (
                        <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" /> Locked
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Normal / Unlocked
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40 space-y-1">
                    <span className="text-slate-500 text-[11px] font-medium block">Failed Login Attempts</span>
                    <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                      {(user as unknown as { failed_login_attempts?: number })?.failed_login_attempts || 0} Attempts
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* ASSIGN ROLE SLIDE-OVER DRAWER (UPGRADED FROM DIALOG)          */}
          {/* ============================================================ */}
          <Drawer
            isOpen={isAssignRoleOpen}
            onClose={() => setIsAssignRoleOpen(false)}
            title="Assign Role"
            subtitle={`Select an organization role for ${displayName}`}
            icon={<Shield className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
            maxWidth="max-w-md sm:max-w-lg"
            footer={
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAssignRoleOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedRoleId || assignRoleMutation.isPending}
                  onClick={() => {
                    if (selectedRoleId) {
                      assignRoleMutation.mutate(selectedRoleId);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {assignRoleMutation.isPending ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Assigning Role...</span>
                    </>
                  ) : (
                    <span>Assign Role</span>
                  )}
                </button>
              </div>
            }
          >
            {/* Target User Mini Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-sm border border-emerald-500/20 shrink-0">
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  @{user.username} • {user.employee_id || user.customer_id}
                </p>
              </div>
            </div>

            {/* Scope Information Badge */}
            <div className="flex items-start gap-2 p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 text-[11px] text-sky-800 dark:text-sky-300">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
              <span>
                {isCurrentAdminSuperAdmin
                  ? 'Showing roles authored by Super Administrators available for operational assignment.'
                  : 'Showing roles authored within your administrative tier and organization hierarchy.'}
              </span>
            </div>

            {assignError && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{assignError}</span>
              </div>
            )}

            {/* Role Search & List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 dark:text-white">
                  Available Roles ({assignableRoles.length})
                </label>
                {selectedRoleId && (
                  <button
                    type="button"
                    onClick={() => setSelectedRoleId(undefined)}
                    className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              {assignableRoles.length > 5 && (
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    placeholder="Filter available roles..."
                    value={roleSearchFilter}
                    onChange={(e) => setRoleSearchFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              )}

              {filteredDrawerRoles.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  {roleSearchFilter
                    ? `No roles matching "${roleSearchFilter}"`
                    : 'No additional roles available for assignment to this user.'}
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto [scrollbar-width:thin] pr-1">
                  {filteredDrawerRoles.map((r) => {
                    const isSelected = selectedRoleId === r.id;
                    const permCount = r.permissions?.length || 0;

                    return (
                      <div
                        key={r.id}
                        onClick={() => setSelectedRoleId(r.id)}
                        className={`p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50/50 dark:border-emerald-500 dark:bg-emerald-950/30 ring-1 ring-emerald-500/20'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">
                              {r.role_name.replace(/_/g, ' ')}
                            </span>
                            {r.role_code && (
                              <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded font-semibold">
                                {r.role_code}
                              </span>
                            )}
                          </div>
                          {r.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {r.description}
                            </p>
                          )}
                          <div className="flex items-center gap-3 mt-1.5 text-[10px] text-slate-400 font-medium">
                            <span>{permCount} Permissions</span>
                            {r.creator?.username && (
                              <span>Created by: @{r.creator.username}</span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          <div
                            className={`h-5 w-5 rounded-full border flex items-center justify-center transition ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                            }`}
                          >
                            {isSelected && <CheckCircle2 className="h-4 w-4" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Role Summary Preview */}
            {selectedRoleObj && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20 space-y-2">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 tracking-wider block">
                  Selected Role Overview
                </span>
                <p className="font-bold text-xs text-slate-900 dark:text-white">
                  {selectedRoleObj.role_name.replace(/_/g, ' ')} ({selectedRoleObj.role_code})
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Assigning this role will instantly grant the user all {selectedRoleObj.permissions?.length || 0} configured role permissions.
                </p>
              </div>
            )}
          </Drawer>

          {/* ============================================================ */}
          {/* ADD DIRECT PERMISSION SLIDE-OVER DRAWER (UPGRADED)            */}
          {/* ============================================================ */}
          <Drawer
            isOpen={isAddDirectPermOpen}
            onClose={() => setIsAddDirectPermOpen(false)}
            title="Add Direct Permission"
            subtitle={`Grant explicit privilege to ${displayName}`}
            icon={<KeyRound className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
            maxWidth="max-w-md sm:max-w-lg"
            footer={
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddDirectPermOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedPermId || assignDirectPermissionMutation.isPending}
                  onClick={() => {
                    if (selectedPermId) {
                      assignDirectPermissionMutation.mutate(selectedPermId);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {assignDirectPermissionMutation.isPending ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Assigning Permission...</span>
                    </>
                  ) : (
                    <span>Assign Permission</span>
                  )}
                </button>
              </div>
            }
          >
            {/* Target User Mini Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-sm border border-emerald-500/20 shrink-0">
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  @{user.username} • {user.employee_id || user.customer_id}
                </p>
              </div>
            </div>

            {/* Scope / Delegation Notice Badge */}
            <div className="flex items-start gap-2 p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 text-[11px] text-sky-800 dark:text-sky-300">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
              <span>
                {isCurrentAdminSuperAdmin
                  ? 'Super Administrator: Showing platform permissions not already owned by this user.'
                  : 'Delegation Guard: Showing permissions you personally possess that are not already owned by this user (via roles or direct grants).'}
              </span>
            </div>

            {directPermError && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{directPermError}</span>
              </div>
            )}

            {/* Permission Search & List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 dark:text-white">
                  Assignable Permissions ({assignablePermissions.length})
                </label>
                {selectedPermId && (
                  <button
                    type="button"
                    onClick={() => setSelectedPermId(undefined)}
                    className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  placeholder="Search by code or module (e.g. USER, MACHINE)..."
                  value={drawerPermSearch}
                  onChange={(e) => setDrawerPermSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {filteredDrawerPermissions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  {drawerPermSearch
                    ? `No permissions matching "${drawerPermSearch}"`
                    : 'This user already owns all permissions available for you to delegate.'}
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto [scrollbar-width:thin] pr-1">
                  {filteredDrawerPermissions.map((p) => {
                    const isSelected = selectedPermId === p.id;

                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPermId(p.id)}
                        className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50/50 dark:border-emerald-500 dark:bg-emerald-950/30 ring-1 ring-emerald-500/20'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                              {p.permission_code}
                            </span>
                            {p.module_name && (
                              <span className="text-[9px] uppercase font-bold text-slate-500 bg-slate-100 dark:bg-slate-700 px-1.5 py-0.2 rounded">
                                {p.module_name}
                              </span>
                            )}
                          </div>
                          {p.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                              {p.description}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          <div
                            className={`h-5 w-5 rounded-full border flex items-center justify-center transition ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                            }`}
                          >
                            {isSelected && <CheckCircle2 className="h-4 w-4" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Permission Preview */}
            {selectedPermObj && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20 space-y-2">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 tracking-wider block">
                  Direct Grant Summary
                </span>
                <p className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                  {selectedPermObj.permission_code}
                </p>
                {selectedPermObj.description && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {selectedPermObj.description}
                  </p>
                )}
              </div>
            )}
          </Drawer>

          {/* Confirm Role Unassign Modal */}
          <ConfirmModal
            isOpen={unassignConfirm.isOpen}
            title="Remove Assigned Role"
            message={`Are you sure you want to remove the role "${unassignConfirm.roleName}" from ${displayName}? Associated access permissions will be revoked immediately.`}
            confirmText="Remove Role"
            cancelText="Cancel"
            variant="danger"
            isLoading={unassignRoleMutation.isPending}
            onConfirm={() => {
              if (unassignConfirm.roleId) {
                unassignRoleMutation.mutate(unassignConfirm.roleId);
              }
            }}
            onCancel={() => setUnassignConfirm({ isOpen: false, roleId: null, roleName: '' })}
          />

          {/* Confirm Revoke Direct Permission Modal */}
          <ConfirmModal
            isOpen={revokePermConfirm.isOpen}
            title="Revoke Direct Permission"
            message={`Are you sure you want to revoke the direct permission "${revokePermConfirm.permissionCode}" from ${displayName}?`}
            confirmText="Revoke Permission"
            cancelText="Cancel"
            variant="danger"
            isLoading={revokeDirectPermissionMutation.isPending}
            onConfirm={() => {
              if (revokePermConfirm.permissionId) {
                revokeDirectPermissionMutation.mutate(revokePermConfirm.permissionId);
              }
            }}
            onCancel={() => setRevokePermConfirm({ isOpen: false, permissionId: null, permissionCode: '' })}
          />

          {/* Confirm Terminate Session Modal */}
          <ConfirmModal
            isOpen={sessionConfirmModal.isOpen}
            title="Terminate Web Session"
            message={`Are you sure you want to forcibly terminate the session (${sessionConfirmModal.browserName}) for ${displayName}? The user will be immediately logged out on that browser.`}
            confirmText="Terminate Session"
            cancelText="Keep Session"
            variant="danger"
            isLoading={Boolean(revokingSessionId)}
            onConfirm={() => {
              const sid = sessionConfirmModal.sessionId;
              setSessionConfirmModal({ isOpen: false, sessionId: '', browserName: '' });
              if (sid) {
                handleRevokeSingleSession(sid);
              }
            }}
            onCancel={() =>
              setSessionConfirmModal({ isOpen: false, sessionId: '', browserName: '' })
            }
          />
        </>
      )}
    </div>
  );
}
