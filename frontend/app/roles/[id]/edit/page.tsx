'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../../../components/layout/AppLayout';
import { PageHeader } from '../../../../components/common/PageHeader';
import { roleService } from '../../../../services/role.service';
import { usePermission } from '../../../../hooks/usePermission';
import { PERMISSIONS } from '../../../../lib/constants';
import {
  ArrowLeft,
  Shield,
  ShieldCheck,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Lock,
  Layers,
  KeyRound,
  ChevronRight,
} from 'lucide-react';
import { RoleItem } from '../../../../types/role';
import { parseApiError } from '../../../../lib/error-parser';

export default function EditRolePage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();
  const roleId = params?.id as string;

  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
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

  const {
    data: role,
    isLoading,
    isError,
  } = useQuery<RoleItem>({
    queryKey: ['role-edit-details', roleId],
    queryFn: () => roleService.getRoleById(roleId),
    enabled: Boolean(roleId) && !isNaN(Number(roleId)),
  });

  useEffect(() => {
    if (role) {
      setRoleName(role.role_name.replace(/_/g, ' '));
      setDescription(role.description || '');
    }
  }, [role]);

  const isSuperAdmin =
    role?.role_name === 'SUPER_ADMIN' ||
    (role as unknown as { role_code?: string })?.role_code === 'SUPER_ADMIN';

  const updateRoleMutation = useMutation({
    mutationFn: (payload: {
      role_name?: string;
      description?: string;
    }) => roleService.updateRole(roleId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['role-edit-details', roleId] });
      queryClient.invalidateQueries({ queryKey: ['role-details', roleId] });
      setSuccessNotice(true);
      setTimeout(() => {
        router.push('/roles');
      }, 1000);
    },
    onError: (err: unknown) => {
      const parsed = parseApiError(err, 'Failed to update role.');
      setFormError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;
    setFormError('');
    setFieldErrors({});

    updateRoleMutation.mutate({
      role_name: roleName.trim().toUpperCase().replace(/\s+/g, '_'),
      description: description.trim() || undefined,
    });
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex h-72 items-center justify-center">
          <div className="flex items-center gap-3 text-slate-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
            <span className="text-sm font-medium">Loading role details...</span>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (isError || !role || isSuperAdmin) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <button
            onClick={() => router.push('/roles')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Roles</span>
          </button>

          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/40 dark:bg-red-950/20">
            <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-2" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Role Inaccessible</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              The requested role record does not exist or cannot be modified.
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

  const roleCodeStr = (role as unknown as { role_code?: string })?.role_code || role.role_name;

  return (
    <AppLayout>
      <div className="space-y-4 pb-6">
        {/* Navigation & Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/roles')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Roles</span>
          </button>
        </div>

        <PageHeader
          className="border-none mb-0 pb-0"
          title={`Edit Role: ${role.role_name.replace(/_/g, ' ')}`}
          description="Update display name, operational description, and status settings for this security role."
        />

        {successNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Role details updated successfully! Redirecting...</span>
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Edit Form */}
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <span>General Role Configuration</span>
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Role code remains permanent to maintain audit and permission integrity.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {/* Locked Role Code */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                    <span>Role Code / Identifier (Locked)</span>
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={roleCodeStr}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs sm:text-sm font-mono font-bold text-slate-600 cursor-not-allowed select-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />
                  <p className="text-[11px] text-slate-400">
                    Immutable security code referenced across system policies.
                  </p>
                </div>

                {/* Display Title */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Display Title / Friendly Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kiosk Technician"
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
                  {(fieldErrors.role_name || fieldErrors.roleName) ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.role_name || fieldErrors.roleName}</span>
                    </p>
                  ) : roleName.trim() ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>Display title is valid</span>
                    </p>
                  ) : (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>Role title cannot be empty</span>
                    </p>
                  )}
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Description & Operational Purpose
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Describe role responsibilities..."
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
                  {fieldErrors.description && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{fieldErrors.description}</span>
                    </p>
                  )}
                </div>



                {/* Form Actions */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => router.push('/roles')}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateRoleMutation.isPending || !roleName.trim()}
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    {updateRoleMutation.isPending ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>Save Role Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Sidebar & Permissions Matrix Shortcut */}
          <div className="space-y-6">
            {/* Live Role Preview Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Live Role Card Preview</span>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 dark:bg-emerald-950/50 dark:border-emerald-800/40 dark:text-emerald-400 px-2 py-0.5 rounded-lg">
                    {roleCodeStr}
                  </span>
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">
                  {roleName || role.role_name}
                </h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                  {description || 'No description provided.'}
                </p>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Permissions Assigned:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {role.permissions?.length || 0} Assigned
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Users Assigned:</span>
                  <span className="font-bold text-sky-600 dark:text-sky-400">
                    {role._count?.user_roles || 0} Users
                  </span>
                </div>

              </div>
            </div>

            {/* Configure Permissions Quick Action Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/50 text-xs space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Configure Permissions</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px]">
                To assign or revoke specific module capabilities (Payments, Kiosks, Inventory, Telemetry) for this role, navigate to the dedicated matrix page.
              </p>
              <button
                type="button"
                onClick={() => router.push(`/roles/${role.id}`)}
                className="flex items-center justify-between w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer"
              >
                <span>Open Permission Matrix</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
