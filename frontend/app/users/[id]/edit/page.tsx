'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../../../components/layout/AppLayout';
import { PageHeader } from '../../../../components/common/PageHeader';
import { StatusBadge } from '../../../../components/common/StatusBadge';
import { userService } from '../../../../services/user.service';
import { roleService } from '../../../../services/role.service';
import { usePermission } from '../../../../hooks/usePermission';
import { PERMISSIONS } from '../../../../lib/constants';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Hash,
  RefreshCw,
  Save,
  Shield,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  MapPin,
  Network,
} from 'lucide-react';
import { RoleItem } from '../../../../types/role';
import { UserItem } from '../../../../types/user';
import { parseApiError } from '../../../../lib/error-parser';

export default function EditUserPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();
  const userId = Number(params?.id);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [address, setAddress] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE' | 'SUSPENDED'>('ACTIVE');
  const [selectedRoleId, setSelectedRoleId] = useState<number | undefined>(undefined);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successNotice, setSuccessNotice] = useState(false);

  const clearFieldError = (fieldName: string) => {
    if (fieldErrors[fieldName]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
  };

  // Fetch User Details
  const {
    data: user,
    isLoading: isUserLoading,
    isError: isUserError,
  } = useQuery({
    queryKey: ['user-edit', userId],
    queryFn: () => userService.getUserById(userId),
    enabled: !isNaN(userId),
  });

  // Fetch Existing Users for Live Duplicate Validation (Excluding current user)
  const { data: usersData } = useQuery({
    queryKey: ['users-list-for-validation'],
    queryFn: () => userService.listUsers({ limit: 500 }),
  });

  // Fetch Available Operational Roles scoped strictly to the target user's creator
  const { data: roles = [] } = useQuery<RoleItem[]>({
    queryKey: ['roles-for-user-edit', userId, user?.created_by],
    queryFn: () =>
      roleService.listRoles({
        scope: 'assignable',
        parent_id: user?.created_by || undefined,
      }),
    enabled: Boolean(user),
  });

  const operationalRoles = useMemo(() => {
    return roles.filter(
      (r) =>
        r.role_name !== 'SUPER_ADMIN' &&
        (r as unknown as { role_code?: string })?.role_code !== 'SUPER_ADMIN'
    );
  }, [roles]);

  const otherUsers: UserItem[] = useMemo(() => {
    return (usersData?.items || []).filter((u) => u.id !== userId);
  }, [usersData, userId]);

  // Pre-fill form when user loads
  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setEmail(user.email || '');
      const rawPhone = ((user as unknown as { mobile_number?: string }).mobile_number || user.phone || '').replace(/\D/g, '');
      setMobileNumber(rawPhone.length > 10 ? rawPhone.slice(-10) : rawPhone);
      setAddress((user as unknown as { address?: string }).address || '');
      setStatus(user.status === 'LOCKED' ? 'SUSPENDED' : (user.status as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'));

      if (user.user_roles && user.user_roles.length > 0) {
        setSelectedRoleId(user.user_roles[0].role_id || user.user_roles[0].role?.id);
      }
    }
  }, [user]);

  // Live Validations
  const isValidEmailFormat = (emailStr: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr);
  const isEmailFormatInvalid =
    email.trim().length > 0 && !isValidEmailFormat(email.trim());
  const isEmailTaken =
    email.trim().length > 0 &&
    otherUsers.some(
      (u) => (u.email || '').toLowerCase() === email.trim().toLowerCase()
    );

  const isMobileInvalid =
    mobileNumber.trim().length > 0 && mobileNumber.trim().length !== 10;
  const isMobileTaken =
    mobileNumber.trim().length > 0 &&
    otherUsers.some(
      (u) => ((u as unknown as { mobile_number?: string }).mobile_number || u.phone || '').replace(/\D/g, '') === mobileNumber.trim()
    );

  const updateUserMutation = useMutation({
    mutationFn: (payload: {
      full_name?: string;
      email?: string;
      mobile_number?: string;
      phone?: string;
      address?: string;
      status?: 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'SUSPENDED';
      role_ids?: number[];
    }) => userService.updateUser(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['user', userId] });
      queryClient.invalidateQueries({ queryKey: ['user-edit', userId] });
      setSuccessNotice(true);
      setTimeout(() => {
        router.push('/users');
      }, 1000);
    },
    onError: (err: unknown) => {
      const parsed = parseApiError(err, 'Failed to update user profile.');
      setFormError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmailTaken || isEmailFormatInvalid || isMobileTaken || isMobileInvalid) return;
    setFormError('');
    setFieldErrors({});

    updateUserMutation.mutate({
      full_name: fullName.trim() || undefined,
      email: email.trim(),
      mobile_number: mobileNumber.trim() ? mobileNumber.trim() : undefined,
      phone: mobileNumber.trim() ? `+91 ${mobileNumber.trim()}` : undefined,
      address: address.trim() || undefined,
      status: status,
      role_ids: selectedRoleId ? [selectedRoleId] : undefined,
    });
  };

  const isSuperAdminUser =
    user?.username?.toLowerCase() === 'superadmin' ||
    user?.user_roles?.some(
      (ur: { role?: { role_code?: string; role_name?: string } }) =>
        ur.role?.role_code === 'SUPER_ADMIN' || ur.role?.role_name === 'SUPER_ADMIN'
    );

  if (isUserLoading) {
    return (
      <AppLayout>
        <div className="flex h-72 items-center justify-center">
          <div className="flex items-center gap-3 text-slate-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
            <span className="text-sm font-medium">Loading user profile...</span>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (isUserError || !user || isSuperAdminUser) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <button
            onClick={() => router.push('/users')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Users</span>
          </button>

          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/40 dark:bg-red-950/20">
            <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-2" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">User Record Inaccessible</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              User record not found or cannot be modified under your current administrative scope.
            </p>
            <button
              onClick={() => router.push('/users')}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              Return to Users Directory
            </button>
          </div>
        </div>
      </AppLayout>
    );
  }

  const selectedRoleObj = operationalRoles.find((r) => r.id === selectedRoleId);

  return (
    <AppLayout>
      <div className="space-y-4 pb-6">
        {/* Navigation & Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/users')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Users</span>
          </button>
        </div>

        <PageHeader
          className="border-none mb-0 pb-0"
          title={`Edit User: ${user.username}`}
          description={`Update contact info, assigned security role, and account status for ${user.employee_id || user.customer_id}.`}
        />

        {successNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>User profile updated successfully! Redirecting...</span>
          </div>
        )}

        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500 mt-0.5" />
            <div className="space-y-1">
              <span>{formError}</span>
              {Object.keys(fieldErrors).length > 0 && (
                <ul className="list-disc pl-4 text-[11px] font-normal text-red-600 dark:text-red-400 space-y-0.5">
                  {Object.entries(fieldErrors).map(([field, msg]) => (
                    <li key={field}>
                      <strong className="capitalize">{field.replace(/_/g, ' ')}:</strong> {msg}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Edit Form */}
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Account Credentials & Profile</span>
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Employee ID and username remain permanently assigned to safeguard transaction logs.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {/* Immutable Identifiers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Hash className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Employee ID (Locked)</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={user.employee_id || user.customer_id}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs sm:text-sm font-mono font-bold text-emerald-700 cursor-not-allowed select-none dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span className="font-mono text-slate-400">@</span>
                      <span>Username (Locked)</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={user.username}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs sm:text-sm font-mono font-bold text-slate-700 cursor-not-allowed select-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    />
                  </div>
                </div>

                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    <span>Full Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sudhakar Maheshwaran"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError('full_name');
                      clearFieldError('fullName');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                      fieldErrors.full_name || fieldErrors.fullName
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {(fieldErrors.full_name || fieldErrors.fullName) && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.full_name || fieldErrors.fullName}</span>
                    </p>
                  )}
                </div>

                {/* Email Address & Mobile Number with Inline Validations */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      <span>Email Address *</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="user@caresago.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError('email');
                      }}
                      className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                        isEmailTaken || isEmailFormatInvalid || fieldErrors.email
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    />
                    {fieldErrors.email ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{fieldErrors.email}</span>
                      </p>
                    ) : email.trim() ? (
                      isEmailFormatInvalid ? (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Invalid email format (e.g. user@caresago.com)</span>
                        </p>
                      ) : isEmailTaken ? (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Email address is taken by another account</span>
                        </p>
                      ) : (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Email address is valid</span>
                        </p>
                      )
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span>Mobile Number (10 Digits)</span>
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      placeholder="e.g. 9876543210"
                      value={mobileNumber}
                      onChange={(e) => {
                        setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                        clearFieldError('mobileNumber');
                        clearFieldError('phone');
                      }}
                      className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm font-mono dark:bg-slate-800 dark:text-white ${
                        isMobileTaken || isMobileInvalid || fieldErrors.mobileNumber || fieldErrors.phone
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    />
                    {fieldErrors.mobileNumber || fieldErrors.phone ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{fieldErrors.mobileNumber || fieldErrors.phone}</span>
                      </p>
                    ) : mobileNumber.trim() ? (
                      isMobileInvalid ? (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Mobile number must be exactly 10 digits</span>
                        </p>
                      ) : isMobileTaken ? (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Mobile number is taken by another user</span>
                        </p>
                      ) : (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Mobile number is valid</span>
                        </p>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Assigned Primary Role & Account Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Assigned Role</span>
                    </label>
                    <select
                      value={selectedRoleId || ''}
                      onChange={(e) => {
                        setSelectedRoleId(e.target.value ? Number(e.target.value) : undefined);
                        clearFieldError('selectedRoleId');
                        clearFieldError('role_ids');
                      }}
                      className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                        fieldErrors.selectedRoleId || fieldErrors.role_ids
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-200 bg-white dark:border-slate-700'
                      }`}
                    >
                      <option value="">No Role Assigned</option>
                      {operationalRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.role_name.replace(/_/g, ' ')} {r.role_code ? `(${r.role_code})` : ''}
                        </option>
                      ))}
                    </select>
                    {(fieldErrors.selectedRoleId || fieldErrors.role_ids) && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{fieldErrors.selectedRoleId || fieldErrors.role_ids}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Account Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED');
                        clearFieldError('status');
                      }}
                      className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                        fieldErrors.status
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-200 bg-white dark:border-slate-700'
                      }`}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED (Login Restricted)</option>
                    </select>
                    {fieldErrors.status && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{fieldErrors.status}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Physical Address */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>Address / Location</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bangalore Central Franchise Hub"
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      clearFieldError('address');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                      fieldErrors.address
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-200 bg-white dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.address && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.address}</span>
                    </p>
                  )}
                </div>



                {/* Form Actions */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => router.push('/users')}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      updateUserMutation.isPending ||
                      isEmailTaken ||
                      isEmailFormatInvalid ||
                      isMobileTaken ||
                      isMobileInvalid
                    }
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    {updateUserMutation.isPending ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>Save User Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Live Preview Sidebar */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-emerald-50/40 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:to-emerald-950/20">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Live Profile Preview</span>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 font-bold text-lg dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40">
                  {(fullName || user.full_name || user.username)?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-sm text-slate-900 dark:text-white">
                    {fullName || user.full_name || user.username}
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {user.employee_id || user.customer_id} • @{user.username}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Email:</span>
                  <span className="truncate max-w-[170px] text-slate-800 dark:text-slate-200">
                    {email || user.email}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Mobile:</span>
                  <span className="truncate max-w-[170px] text-slate-800 dark:text-slate-200">
                    {mobileNumber ? `+91 ${mobileNumber}` : 'Not provided'}
                  </span>
                </div>
                {address && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Address:</span>
                    <span className="truncate max-w-[170px] text-slate-800 dark:text-slate-200">
                      {address}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Assigned Role:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedRoleObj ? selectedRoleObj.role_name.replace(/_/g, ' ') : 'No Role'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Account Status:</span>
                  <StatusBadge status={status} />
                </div>
              </div>
            </div>

            {/* Quick Link to User Details */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/50 text-xs space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Permissions &amp; Security Profile</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                To view granted roles, login sessions, or manage granular direct permission overrides for this account, visit the details page.
              </p>
              <button
                type="button"
                onClick={() => router.push(`/users/${userId}`)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition"
              >
                View Complete User Profile
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
