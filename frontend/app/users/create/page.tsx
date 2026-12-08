'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../../components/layout/AppLayout';
import { PageHeader } from '../../../components/common/PageHeader';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { userService } from '../../../services/user.service';
import { roleService } from '../../../services/role.service';
import { useAuth } from '../../../providers/AuthProvider';
import { usePermission } from '../../../hooks/usePermission';
import { PERMISSIONS } from '../../../lib/constants';
import {
  ArrowLeft,
  User,
  Mail,
  Lock,
  Phone,
  Hash,
  Eye,
  EyeOff,
  RefreshCw,
  UserPlus,
  UserCheck,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Shield,
  MapPin,
  Plus,
} from 'lucide-react';
import { RoleItem } from '../../../types/role';
import { UserItem } from '../../../types/user';
import { parseApiError } from '../../../lib/error-parser';

/**
 * Auto-generates a 12-character Employee ID matching backend customer_id format:
 * Format: TZ + YYYY (4 digits) + MM (2 digits) + 4 random digits (e.g. TZ2026104821)
 */
const generateEmployeeId = (): string => {
  const prefix = 'TZ';
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const randomDigits = String(Math.floor(1 + Math.random() * 9999)).padStart(4, '0');
  return `${prefix}${year}${month}${randomDigits}`;
};

export default function CreateUserPage() {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent"></div>
          </div>
        }
      >
        <CreateUserContent />
      </Suspense>
    </AppLayout>
  );
}

function CreateUserContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();

  const parentIdParam = searchParams.get('parentId');
  const parentId = parentIdParam ? parseInt(parentIdParam, 10) : undefined;

  const { data: parentUser } = useQuery({
    queryKey: ['user-parent', parentId],
    queryFn: () => userService.getUserById(parentId!),
    enabled: !!parentId && !isNaN(parentId),
  });

  // Form states
  const [employeeId, setEmployeeId] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [address, setAddress] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<number | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingId, setIsGeneratingId] = useState(false);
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

  // Fetch Existing Users for Live Uniqueness Validation
  const { data: usersData } = useQuery({
    queryKey: ['users-list-for-validation'],
    queryFn: () => userService.listUsers({ limit: 500 }),
  });

  // Fetch Available Operational Roles for Initial Assignment (Hierarchically Scoped to Super Admin / OEM / Manager)
  const { data: roles = [], isLoading: isLoadingRoles } = useQuery<RoleItem[]>({
    queryKey: ['roles-for-user-create', parentId],
    queryFn: () => roleService.listRoles({ scope: 'assignable', parent_id: parentId }),
  });

  const { user: currentAuthUser } = useAuth();
  const isCurrentSuperAdmin = Boolean(
    currentAuthUser?.roles?.some((r) => r.toUpperCase() === 'SUPER_ADMIN') ||
    currentAuthUser?.username === 'superadmin'
  );

  const isParentSuperAdmin = Boolean(
    parentUser?.roles?.some((r: string) => r.toUpperCase() === 'SUPER_ADMIN') ||
    parentUser?.username === 'superadmin'
  );

  // Direct user creation from Super Admin ONLY occurs when Super Admin creates directly without parentId, or parent is Super Admin
  const isDirectSuperAdminCreate = (isCurrentSuperAdmin && !parentId) || Boolean(parentId && isParentSuperAdmin);
  const isSubUserCreate = !isDirectSuperAdminCreate;

  const isTargetRoleCreator = useMemo(() => {
    if (parentId && parentUser) {
      const perms = ((parentUser.permissions as unknown[]) || []) as (string | { permission_code?: string })[];
      return perms.some((p) => {
        const code = typeof p === 'string' ? p : p?.permission_code;
        return code?.toUpperCase() === 'ROLE_CREATE' || code?.toUpperCase() === 'ROLE.CREATE';
      });
    }
    return hasPermission(PERMISSIONS.ROLE_CREATE);
  }, [parentId, parentUser, hasPermission]);

  const targetCreatorId = parentId || currentAuthUser?.id;

  const operationalRoles = useMemo(() => {
    return roles.filter((r) => {
      // Exclude root SUPER_ADMIN role itself (never assignable to regular users)
      if (r.role_code === 'SUPER_ADMIN' || r.role_name === 'SUPER_ADMIN') {
        return false;
      }
      // If creating a sub-user, ONLY show roles created by the target creator (never parent/Super Admin preview roles)
      if (isSubUserCreate) {
        if (r.is_super_admin_created || r.is_system_role) return false;
        if (targetCreatorId && r.created_by !== targetCreatorId) return false;
      }
      return true;
    });
  }, [roles, isSubUserCreate, targetCreatorId]);

  const existingUsers: UserItem[] = useMemo(() => {
    return usersData?.items || [];
  }, [usersData]);

  // Validation checks
  const trimmedUsername = username.trim();
  const isUsernameTooShort = trimmedUsername.length > 0 && trimmedUsername.length < 3;
  const isUsernameInvalidChar = trimmedUsername.length > 0 && !/^[a-zA-Z0-9_.-]+$/.test(trimmedUsername);
  const isUsernameTaken =
    trimmedUsername.length >= 3 &&
    existingUsers.some(
      (u) => (u.username || '').toLowerCase() === trimmedUsername.toLowerCase()
    );

  const isValidEmailFormat = (emailStr: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr);
  const isEmailFormatInvalid =
    email.trim().length > 0 && !isValidEmailFormat(email.trim());
  const isEmailTaken =
    email.trim().length > 0 &&
    existingUsers.some(
      (u) => (u.email || '').toLowerCase() === email.trim().toLowerCase()
    );

  const isEmployeeIdTaken =
    employeeId.trim().length > 0 &&
    existingUsers.some(
      (u) =>
        (u.employee_id || '').toLowerCase() === employeeId.trim().toLowerCase() ||
        (u.customer_id || '').toLowerCase() === employeeId.trim().toLowerCase()
    );

  const isMobileInvalid =
    mobileNumber.trim().length > 0 && mobileNumber.trim().length !== 10;
  const isMobileTaken =
    mobileNumber.trim().length > 0 &&
    existingUsers.some(
      (u) => (u.phone || '').replace(/\D/g, '') === mobileNumber.trim()
    );

  // Fetch unique Employee ID verified against database
  const fetchVerifiedEmployeeId = async () => {
    setIsGeneratingId(true);
    try {
      const res = await userService.generateEmployeeId();
      if (res?.employee_id) {
        setEmployeeId(res.employee_id);
      } else {
        setEmployeeId(generateEmployeeId());
      }
    } catch {
      // Fallback local generator if backend not reachable
      setEmployeeId(generateEmployeeId());
    } finally {
      setIsGeneratingId(false);
    }
  };

  // Initialize DB-verified Employee ID on mount
  useEffect(() => {
    fetchVerifiedEmployeeId();
  }, []);

  const handleRegenerateId = () => {
    fetchVerifiedEmployeeId();
  };

  // Password strength checker
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: 'Empty', color: 'bg-slate-200' };
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 10) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 2) return { score: 25, label: 'Weak', color: 'bg-rose-500' };
    if (score <= 4) return { score: 70, label: 'Good', color: 'bg-amber-500' };
    return { score: 100, label: 'Strong', color: 'bg-emerald-500' };
  };

  const pwdStrength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      isEmployeeIdTaken ||
      isUsernameTaken ||
      isUsernameTooShort ||
      isUsernameInvalidChar ||
      isEmailTaken ||
      isEmailFormatInvalid ||
      isMobileTaken ||
      isMobileInvalid
    ) {
      return;
    }

    if (trimmedUsername.length < 3) {
      setFormError('Username must be at least 3 characters.');
      setFieldErrors((prev) => ({ ...prev, username: 'Username must be at least 3 characters' }));
      return;
    }

    if (isUsernameInvalidChar) {
      setFormError('Username can only contain alphanumeric characters, underscores, dashes, and periods.');
      setFieldErrors((prev) => ({ ...prev, username: 'Username contains invalid characters' }));
      return;
    }

    if (isTargetRoleCreator && operationalRoles.length === 0) {
      setFormError(
        parentUser
          ? `A role created by ${parentUser.full_name || parentUser.username} is required for sub-users. Please create a role under this user first.`
          : 'You must create a role before onboarding users.'
      );
      return;
    }

    if (!selectedRoleId) {
      setFormError('Please select an assignable role for this user.');
      setFieldErrors((prev) => ({ ...prev, selectedRoleId: 'Role selection is required' }));
      return;
    }

    setIsLoading(true);
    setFormError('');
    setFieldErrors({});

    try {
      await userService.createUser({
        employee_id: employeeId.trim(),
        customer_id: employeeId.trim(),
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        password: password,
        mobile_number: mobileNumber.trim() ? mobileNumber.trim() : undefined,
        phone: mobileNumber.trim() ? `+91 ${mobileNumber.trim()}` : undefined,
        address: address.trim() || undefined,
        role_ids: selectedRoleId ? [selectedRoleId] : undefined,
        parent_id: parentId && !isNaN(parentId) ? parentId : undefined,
      });

      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['users-list-for-validation'] });
      router.push('/users');
    } catch (err: unknown) {
      const parsed = parseApiError(err, 'Failed to create user account.');
      setFormError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedRoleObj = operationalRoles.find((r) => r.id === selectedRoleId);

  return (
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
        title="Create & Onboard User"
        description="Provision operator, technician, franchise partner, or administrative accounts."
      />

      {parentUser && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-indigo-600 p-1.5 text-white">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="font-semibold">
                Creating Sub-User under {parentUser.full_name || parentUser.username}
              </p>
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                Customer ID: {parentUser.customer_id || parentUser.employee_id || `#${parentUser.id}`} &bull; Role: {parentUser.roles?.[0] || 'User'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push('/users/create')}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Clear Parent
          </button>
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
          {/* Main Form Section */}
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Account Credentials & Identity</span>
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Please fill in the required fields below. Mandatory fields are marked with an asterisk (*).
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {/* Auto Generated Employee ID Field (CPIP Style) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Hash className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Employee ID (Auto-Generated) *</span>
                    </span>
                    <span className="text-[11px] font-normal text-slate-400">
                      Format: TZ + YYYY + MM + 4 Digits (e.g. TZ2026100001)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={employeeId}
                      className={`flex-1 rounded-xl border p-2.5 font-mono text-xs sm:text-sm font-bold cursor-not-allowed select-none transition ${
                        isEmployeeIdTaken
                          ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400'
                          : 'border-slate-200 bg-slate-50 text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={isGeneratingId}
                      onClick={handleRegenerateId}
                      className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-500 transition cursor-pointer disabled:opacity-50"
                      title="Generate a new verified Employee ID from database"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isGeneratingId ? 'animate-spin text-emerald-600' : ''}`} />
                      <span>{isGeneratingId ? 'Verifying...' : 'Generate New ID'}</span>
                    </button>
                  </div>
                  {isEmployeeIdTaken || fieldErrors.employeeId || fieldErrors.employee_id || fieldErrors.customer_id ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.employeeId || fieldErrors.employee_id || fieldErrors.customer_id || 'Employee ID already exists in the database. Please generate a new one.'}</span>
                    </p>
                  ) : employeeId && !isGeneratingId ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>Unique ID verified with database</span>
                    </p>
                  ) : null}
                </div>

                {/* Full Name & Username */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span>Full Name *</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rahul Sharma"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        clearFieldError('fullName');
                        clearFieldError('full_name');
                      }}
                      className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                        fieldErrors.fullName || fieldErrors.full_name
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-200 bg-white dark:border-slate-700'
                      }`}
                    />
                    {(fieldErrors.fullName || fieldErrors.full_name) && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{fieldErrors.fullName || fieldErrors.full_name}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span className="font-mono text-slate-400">@</span>
                      <span>Username *</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. rahul_sharma"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value.toLowerCase().replace(/\s+/g, '_'));
                        clearFieldError('username');
                      }}
                      className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm font-mono dark:bg-slate-800 dark:text-white ${
                        isUsernameTaken || isUsernameTooShort || isUsernameInvalidChar || fieldErrors.username
                          ? 'border-rose-500 focus:ring-rose-500'
                          : trimmedUsername.length >= 3
                          ? 'border-emerald-500 focus:ring-emerald-500'
                          : 'border-slate-200 bg-white dark:border-slate-700'
                      }`}
                    />
                    {fieldErrors.username ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{fieldErrors.username}</span>
                      </p>
                    ) : isUsernameTooShort ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>Username must be at least 3 characters (currently {trimmedUsername.length})</span>
                      </p>
                    ) : isUsernameInvalidChar ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>Only letters, numbers, underscores, dots, and hyphens allowed</span>
                      </p>
                    ) : trimmedUsername.length >= 3 ? (
                      isUsernameTaken ? (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Username &apos;{trimmedUsername}&apos; is already taken</span>
                        </p>
                      ) : (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Username is available</span>
                        </p>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Email Address & Mobile Number */}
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
                          : 'border-slate-200 bg-white dark:border-slate-700'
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
                          <span>Email address is already registered</span>
                        </p>
                      ) : (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Email address is valid &amp; available</span>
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
                          : 'border-slate-200 bg-white dark:border-slate-700'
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
                          <span>Mobile number is already registered</span>
                        </p>
                      ) : (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>10-digit mobile number is available</span>
                        </p>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Initial Role Assignment (Scoped to Logged-in Super Admin / OEM / Manager) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Assign Initial Role *</span>
                    </label>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {isSubUserCreate ? '(Created Sub-Roles)' : '(Platform Roles)'}
                      </span>
                      {(hasPermission(PERMISSIONS.ROLE_CREATE) || isTargetRoleCreator) && (
                        <Link
                          href={parentId ? `/roles/create?parentId=${parentId}` : `/roles/create`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Create New Role</span>
                        </Link>
                      )}
                    </div>
                  </div>

                  {isSubUserCreate && operationalRoles.length === 0 && !isLoadingRoles ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            No Created Roles Found
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {parentUser
                              ? `Sub-users under ${parentUser.full_name || parentUser.username} must be assigned roles created by ${parentUser.full_name || parentUser.username}. No roles have been created yet.`
                              : 'Sub-users must be assigned roles created by you. No roles have been created yet.'}
                          </p>
                        </div>
                      </div>
                      {(hasPermission(PERMISSIONS.ROLE_CREATE) || isTargetRoleCreator) && (
                        <div className="pl-6">
                          <Link
                            href={parentId ? `/roles/create?parentId=${parentId}` : `/roles/create`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Create Role First</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  ) : null}

                  <select
                    value={selectedRoleId || ''}
                    disabled={operationalRoles.length === 0}
                    onChange={(e) => {
                      setSelectedRoleId(e.target.value ? Number(e.target.value) : undefined);
                      clearFieldError('selectedRoleId');
                      clearFieldError('role_ids');
                      clearFieldError('role');
                    }}
                    className={`w-full rounded-xl border p-2.5 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                      operationalRoles.length === 0
                        ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900'
                        : fieldErrors.selectedRoleId || fieldErrors.role_ids || fieldErrors.role
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-200 bg-white dark:border-slate-700'
                    }`}
                    required
                  >
                    <option value="">
                      {operationalRoles.length === 0
                        ? isSubUserCreate
                          ? 'No created role available — please create a role first'
                          : 'No assignable roles found'
                        : isSubUserCreate
                        ? 'Select a created role...'
                        : 'Select a platform role...'}
                    </option>
                    {operationalRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.role_name.replace(/_/g, ' ')} {r.role_code ? `(${r.role_code})` : ''}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.selectedRoleId || fieldErrors.role_ids || fieldErrors.role ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.selectedRoleId || fieldErrors.role_ids || fieldErrors.role}</span>
                    </p>
                  ) : null}
                </div>

                {/* Physical Address Field */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>Address / Location</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bangalore Central Franchise Hub, Indiranagar"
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

                {/* Password & Security (CPIP Style) */}
                <div className="space-y-2 dark:border-slate-800">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                    <span>Initial Password *</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Enter secure initial password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError('password');
                      }}
                      className={`w-full rounded-xl border p-2.5 pr-10 text-xs sm:text-sm dark:bg-slate-800 dark:text-white ${
                        fieldErrors.password
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-200 bg-white dark:border-slate-700'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.password}</span>
                    </p>
                  )}

                  {/* Password Strength Indicator */}
                  {password && (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          Password Strength:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {pwdStrength.label}
                          </strong>
                        </span>
                        <span>{password.length} characters</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden dark:bg-slate-800">
                        <div
                          className={`h-full ${pwdStrength.color} transition-all duration-300`}
                          style={{ width: `${pwdStrength.score}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Form Actions */}
                <div className="flex items-center justify-end gap-3 dark:border-slate-800">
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
                      isLoading ||
                      isGeneratingId ||
                      isEmployeeIdTaken ||
                      isUsernameTaken ||
                      isEmailTaken ||
                      isEmailFormatInvalid ||
                      isMobileTaken ||
                      isMobileInvalid ||
                      !selectedRoleId
                    }
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        <span>Create User Account</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Live Preview & RBAC Architecture Sidebar (CPIP Style) */}
          <div className="space-y-6">
            {/* Live Profile Card Preview */}
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-emerald-50/40 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:to-emerald-950/20">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Live Profile Card Preview</span>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 font-bold text-lg dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40">
                  {fullName?.charAt(0)?.toUpperCase() ||
                    username?.charAt(0)?.toUpperCase() ||
                    'U'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-sm text-slate-900 dark:text-white">
                    {fullName || 'New User'}
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    @{username || 'username'}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Employee ID:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {employeeId || 'TZ2026100001'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Email:</span>
                  <span className="truncate max-w-[170px] text-slate-800 dark:text-slate-200">
                    {email || 'user@caresago.com'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Assigned Role:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedRoleObj ? selectedRoleObj.role_name.replace(/_/g, ' ') : 'None'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Account Status:</span>
                  <StatusBadge status="ACTIVE" />
                </div>
              </div>
            </div>

            {/* RBAC Guide Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/50 text-xs space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>RBAC Security Standards</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                Upon account creation, the user will inherit permissions from their assigned role. Passwords are encrypted with standard Bcrypt rounds and can be revoked or updated at any time.
              </p>
              <div className="rounded-xl bg-white p-3 border border-slate-200 dark:border-slate-800 dark:bg-slate-800/50 space-y-1.5 text-[11px]">
                <div className="font-semibold text-slate-700 dark:text-slate-300">Security Guidelines:</div>
                <ul className="list-disc pl-4 text-slate-500 space-y-1">
                  <li>Employee ID follows the standard TZ + Year + Month + 4-digit sequence (e.g. TZ2026100001).</li>
                  <li>Initial credentials should be provided directly to the account owner.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
  );
}
