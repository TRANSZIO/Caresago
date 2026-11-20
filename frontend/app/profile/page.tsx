'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { useAuth } from '../../providers/AuthProvider';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../lib/constants';
import { userService } from '../../services/user.service';
import { roleService } from '../../services/role.service';
import { permissionService } from '../../services/permission.service';
import { sessionService } from '../../services/session.service';
import { historyService } from '../../services/history.service';
import { paymentService } from '../../services/payment.service';
import { PaymentConfigItem } from '../../types/payment';
import {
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
  Edit3,
  RefreshCw,
  Trash2,
  Eye,
  EyeOff,
  CreditCard,
  Plus,
  ShieldAlert,
  Key,
  Edit,
  X,
  Copy,
  Check,
  Phone,
  Clock,
  ShieldCheck,
  LogOut,
  AlertTriangle,
} from 'lucide-react';

export default function ProfilePage() {
  return (
    <AppLayout>
      <Suspense fallback={
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent"></div>
        </div>
      }>
        <ProfileContent />
      </Suspense>
    </AppLayout>
  );
}

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user: currentUser, session, logout, refreshSession } = useAuth();
  const { hasPermission } = usePermission();

  const userId = currentUser?.id;
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState<'overview' | 'roles' | 'history' | 'security' | 'payments'>(
    tabParam === 'payments'
      ? 'payments'
      : tabParam === 'roles'
      ? 'roles'
      : tabParam === 'history'
      ? 'history'
      : tabParam === 'security'
      ? 'security'
      : 'overview'
  );

  useEffect(() => {
    if (tabParam === 'payments') setActiveTab('payments');
    else if (tabParam === 'roles') setActiveTab('roles');
    else if (tabParam === 'history') setActiveTab('history');
    else if (tabParam === 'security') setActiveTab('security');
    else if (tabParam === 'overview') setActiveTab('overview');
  }, [tabParam]);

  const handleTabChange = (tab: 'overview' | 'roles' | 'history' | 'security' | 'payments') => {
    setActiveTab(tab);
    router.replace(`/profile?tab=${tab}`);
  };

  // State
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(currentUser?.username || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [mobileNumber, setMobileNumber] = useState(
    (currentUser as unknown as { mobileNumber?: string; mobile_number?: string })?.mobileNumber ||
    (currentUser as unknown as { mobileNumber?: string; mobile_number?: string })?.mobile_number ||
    ''
  );
  const [permSearch, setPermSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | number | null>(null);
  const [isClearingAllSessions, setIsClearingAllSessions] = useState(false);
  const [sessionConfirmModal, setSessionConfirmModal] = useState<{
    isOpen: boolean;
    sessionId: string;
    isCurrent: boolean;
  }>({
    isOpen: false,
    sessionId: '',
    isCurrent: false,
  });
  const [deletePaymentConfirm, setDeletePaymentConfirm] = useState<{
    isOpen: boolean;
    configId: number | null;
    providerName: string;
  }>({
    isOpen: false,
    configId: null,
    providerName: '',
  });
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Password state
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Queries
  const { data: userData, refetch: refetchUser } = useQuery({
    queryKey: ['current-user-profile', userId],
    queryFn: () => (userId ? userService.getUserById(userId) : Promise.resolve(null)),
    enabled: Boolean(userId),
  });

  const { data: rolesData } = useQuery({
    queryKey: ['all-roles'],
    queryFn: () => roleService.listRoles(),
  });

  const { data: permsData } = useQuery({
    queryKey: ['all-permissions'],
    queryFn: () => permissionService.listPermissions(),
  });

  const { data: sessionsData, isLoading: isSessionsLoading, refetch: refetchSessions } = useQuery({
    queryKey: ['current-user-sessions', userId],
    queryFn: () => sessionService.listSessions(userId ? { userId } : undefined),
    enabled: Boolean(userId),
  });

  const { data: historyData, isLoading: isHistoryLoading, refetch: refetchHistory } = useQuery({
    queryKey: ['current-user-login-history', userId],
    queryFn: () => historyService.listLoginHistory(userId ? { userId } : undefined),
    enabled: Boolean(userId),
  });

  // Payment Config Queries & State (Coffee Vending Confidential Pattern)
  const { data: configs, isLoading: isConfigsLoading } = useQuery({
    queryKey: ['payment-configs'],
    queryFn: () => paymentService.listPaymentConfigs(),
  });

  const [isPaymentRevealed, setIsPaymentRevealed] = useState(false);
  const [revealedCredentials, setRevealedCredentials] = useState<Record<number, PaymentConfigItem>>({});
  const [revealModalOpen, setRevealModalOpen] = useState(false);
  const [revealTargetConfigId, setRevealTargetConfigId] = useState<number | null>(null);
  const [revealPassword, setRevealPassword] = useState('');
  const [revealShowPlainPassword, setRevealShowPlainPassword] = useState(false);
  const [revealLoading, setRevealLoading] = useState(false);
  const [revealError, setRevealError] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [provider, setProvider] = useState<'PhonePe' | 'Razorpay' | 'Cashfree' | 'Paytm'>('PhonePe');
  const [merchantId, setMerchantId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [terminalId, setTerminalId] = useState('');
  const [providerId, setProviderId] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [saltKey, setSaltKey] = useState('');
  const [saltIndex, setSaltIndex] = useState('1');
  const [environment, setEnvironment] = useState<'SANDBOX' | 'PRODUCTION'>('SANDBOX');
  const [formError, setFormError] = useState('');

  const [editingConfig, setEditingConfig] = useState<PaymentConfigItem | null>(null);
  const [editMerchantId, setEditMerchantId] = useState('');
  const [editStoreId, setEditStoreId] = useState('');
  const [editTerminalId, setEditTerminalId] = useState('');
  const [editProviderId, setEditProviderId] = useState('');
  const [editEnvironment, setEditEnvironment] = useState<'SANDBOX' | 'PRODUCTION'>('SANDBOX');
  const [editClientId, setEditClientId] = useState('');
  const [editClientSecret, setEditClientSecret] = useState('');
  const [editApiKey, setEditApiKey] = useState('');
  const [editApiSecret, setEditApiSecret] = useState('');
  const [editSaltKey, setEditSaltKey] = useState('');
  const [editSaltIndex, setEditSaltIndex] = useState('1');
  const [editError, setEditError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, keyName: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const createConfigMutation = useMutation({
    mutationFn: (payload: {
      provider: string;
      merchant_id: string;
      store_id?: string;
      terminal_id?: string;
      provider_id?: string;
      client_id?: string;
      client_secret?: string;
      api_key?: string;
      api_secret?: string;
      salt_key?: string;
      salt_index?: string;
      environment?: string;
    }) => paymentService.createPaymentConfig(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-configs'] });
      setIsCreateOpen(false);
      resetCreateForm();
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to create payment configuration.'
          : 'Failed to create payment configuration.';
      setFormError(msg);
    },
  });

  const updateConfigMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<PaymentConfigItem> }) =>
      paymentService.updatePaymentConfig(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-configs'] });
      setEditingConfig(null);
    },
    onError: (err: unknown) => {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Failed to update payment configuration.'
          : 'Failed to update payment configuration.';
      setEditError(msg);
    },
  });

  const deleteConfigMutation = useMutation({
    mutationFn: (id: number) => paymentService.deletePaymentConfig(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-configs'] });
    },
  });

  const handleToggleReveal = (configId: number) => {
    if (isPaymentRevealed) {
      setIsPaymentRevealed(false);
    } else {
      if (revealedCredentials[configId]) {
        setIsPaymentRevealed(true);
      } else {
        setRevealTargetConfigId(configId);
        setRevealPassword('');
        setRevealError('');
        setRevealModalOpen(true);
      }
    }
  };

  const handleVerifyRevealPassword = async () => {
    if (!revealPassword || !revealTargetConfigId) return;
    try {
      setRevealLoading(true);
      setRevealError('');
      const data = await paymentService.revealSecrets(revealTargetConfigId, revealPassword);
      setRevealedCredentials((prev) => ({ ...prev, [revealTargetConfigId]: data }));
      setIsPaymentRevealed(true);
      setRevealModalOpen(false);
      setRevealPassword('');
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Verification failed. Incorrect password.'
          : 'Verification failed. Incorrect password.';
      setRevealError(msg);
    } finally {
      setRevealLoading(false);
    }
  };

  const resetCreateForm = () => {
    setProvider('PhonePe');
    setMerchantId('');
    setStoreId('');
    setTerminalId('');
    setProviderId('');
    setClientId('');
    setClientSecret('');
    setApiKey('');
    setApiSecret('');
    setSaltKey('');
    setSaltIndex('1');
    setEnvironment('SANDBOX');
    setFormError('');
  };

  const openEditModal = (c: PaymentConfigItem) => {
    setEditingConfig(c);
    setEditMerchantId(c.merchant_id);
    setEditStoreId(c.store_id || '');
    setEditTerminalId(c.terminal_id || '');
    setEditProviderId(c.provider_id || '');
    setEditEnvironment(c.environment as 'SANDBOX' | 'PRODUCTION');
    setEditClientId('');
    setEditClientSecret('');
    setEditApiKey('');
    setEditApiSecret('');
    setEditSaltKey('');
    setEditSaltIndex(c.salt_index || '1');
    setEditError('');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    createConfigMutation.mutate({
      provider,
      merchant_id: merchantId,
      store_id: storeId.trim() || undefined,
      terminal_id: terminalId.trim() || undefined,
      provider_id: providerId.trim() || undefined,
      client_id: clientId || undefined,
      client_secret: clientSecret || undefined,
      api_key: apiKey || undefined,
      api_secret: apiSecret || undefined,
      salt_key: saltKey || undefined,
      salt_index: saltIndex || undefined,
      environment,
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConfig) return;
    setEditError('');
    updateConfigMutation.mutate({
      id: editingConfig.id,
      payload: {
        merchant_id: editMerchantId,
        store_id: editStoreId.trim() ? editStoreId.trim() : null,
        terminal_id: editTerminalId.trim() ? editTerminalId.trim() : null,
        provider_id: editProviderId.trim() ? editProviderId.trim() : null,
        environment: editEnvironment,
        client_id: editClientId || undefined,
        client_secret: editClientSecret || undefined,
        api_key: editApiKey || undefined,
        api_secret: editApiSecret || undefined,
        salt_key: editSaltKey || undefined,
        salt_index: editSaltIndex || undefined,
      },
    });
  };

  // Live user bindings
  const liveUser = userData || currentUser;
  const liveEmployeeId =
    userData?.employee_id ||
    currentUser?.employeeId ||
    userData?.customer_id ||
    currentUser?.customerId ||
    '';
  const liveRegistrationDate =
    userData?.created_at ||
    (currentUser as unknown as { created_at?: string; createdAt?: string })?.created_at ||
    (currentUser as unknown as { created_at?: string; createdAt?: string })?.createdAt;
  const userRolesList = liveUser?.roles || [];
  const userDirectPerms = liveUser?.permissions || [];
  const isSuperAdmin = userRolesList.some((r: string) => (r || '').toUpperCase().includes('SUPER_ADMIN'));

  const rawSessions = sessionsData?.items || (sessionsData as unknown as unknown[]) || [];
  const sessions = Array.isArray(rawSessions) ? rawSessions : [];
  const activeSessions = sessions.filter((s: unknown) => {
    const status = (s as { status?: string })?.status;
    return !status || status.toUpperCase() === 'ACTIVE';
  });
  const rawHistory = historyData?.items || (historyData as unknown as unknown[]) || [];
  const loginHistory = Array.isArray(rawHistory) ? rawHistory : [];

  const allRoles = Array.isArray(rolesData) ? rolesData : [];
  const permissionsList = Array.isArray(permsData) ? permsData : [];

  const displayName = liveUser?.username || 'Current User';
  const displayEmail = liveUser?.email || `${liveUser?.username || 'user'}@caresago.com`;
  const userInitials = displayName.charAt(0).toUpperCase();

  const formatDate = (dateVal?: string | Date) => {
    if (!dateVal) return 'Recently';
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

  const getPermCode = (p: unknown): string => {
    if (!p) return '';
    if (typeof p === 'string') return p;
    const obj = p as { permission_code?: string; name?: string; code?: string };
    return obj.permission_code || obj.name || obj.code || '';
  };

  const getPermModule = (p: unknown): string => {
    if (!p) return 'GENERAL';
    if (typeof p === 'string') {
      const parts = p.split('.');
      return parts.length > 1 ? parts[0].toUpperCase() : 'GENERAL';
    }
    const obj = p as { module?: string; moduleName?: string; permission_code?: string };
    if (obj.module) return obj.module.toUpperCase();
    if (obj.moduleName) return obj.moduleName.toUpperCase();
    const code = getPermCode(p);
    const parts = code.split('.');
    return parts.length > 1 ? parts[0].toUpperCase() : 'GENERAL';
  };

  // Group permissions by module
  const modulesMap = useMemo(() => {
    const map: Record<string, unknown[]> = {};
    permissionsList.forEach((p: unknown) => {
      const mod = getPermModule(p);
      if (!map[mod]) map[mod] = [];
      map[mod].push(p);
    });
    return map;
  }, [permissionsList]);

  // Handle Profile Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    setIsSaving(true);
    setProfileMessage(null);
    try {
      await userService.updateUser(userId, {
        full_name: fullName.trim(),
        email: email.trim(),
        mobile_number: mobileNumber.trim() || null,
      });
      setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
      setIsEditing(false);
      refetchUser();
      queryClient.invalidateQueries({ queryKey: ['current-user-profile'] });
      setTimeout(() => setProfileMessage(null), 3500);
    } catch (err: unknown) {
      let msg = 'Failed to update profile.';
      if (err && typeof err === 'object') {
        const anyErr = err as Record<string, any>;
        if (typeof anyErr.response?.data?.message === 'string') {
          msg = anyErr.response.data.message;
        } else if (typeof anyErr.message === 'string') {
          msg = anyErr.message;
        }
      }
      setProfileMessage({ type: 'error', text: msg });
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Refresh Profile Data
  const handleRefresh = async () => {
    try {
      await Promise.all([refetchUser(), refetchSessions(), refetchHistory(), refreshSession()]);
      setProfileMessage({ type: 'success', text: 'Profile data refreshed!' });
      setTimeout(() => setProfileMessage(null), 2500);
    } catch {
      setProfileMessage({ type: 'error', text: 'Failed to refresh profile.' });
    }
  };

  // Handle Password Update
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (!currentPassword) {
      setPasswordFeedback({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'error', text: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      if (userId) {
        await userService.updateUser(userId, { password: newPassword });
      }
      setPasswordFeedback({ type: 'success', text: 'Password updated successfully!' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsChangingPassword(false);
      setTimeout(() => setPasswordFeedback(null), 3500);
    } catch (err: unknown) {
      let msg = 'Failed to update password. Please check your current password.';
      if (err && typeof err === 'object') {
        const anyErr = err as Record<string, any>;
        if (typeof anyErr.response?.data?.message === 'string') {
          msg = anyErr.response.data.message;
        } else if (typeof anyErr.message === 'string') {
          msg = anyErr.message;
        }
      }
      setPasswordFeedback({ type: 'error', text: msg });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Handle Revoke Single Session
  const handleRevokeSingleSession = async (sessionId: string, isCurrentSession: boolean = false) => {
    setRevokingSessionId(sessionId);
    try {
      await sessionService.revokeSession(sessionId);
      if (isCurrentSession) {
        logout();
        router.replace('/login?reason=session_revoked');
        return;
      }
      refetchSessions();
    } catch {
      alert('Failed to revoke session.');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleConfirmSessionRevoke = async () => {
    const { sessionId, isCurrent } = sessionConfirmModal;
    setSessionConfirmModal({ isOpen: false, sessionId: '', isCurrent: false });
    if (!sessionId) return;
    await handleRevokeSingleSession(sessionId, isCurrent);
  };

  // Helper Provider Color
  const getProviderColor = (p: string) => {
    switch (p.toLowerCase()) {
      case 'phonepe':
        return 'from-violet-600 to-indigo-600';
      case 'razorpay':
        return 'from-blue-600 to-cyan-600';
      case 'cashfree':
        return 'from-emerald-600 to-teal-600';
      default:
        return 'from-amber-500 to-orange-500';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <PageHeader
          className="border-none mb-0 pb-0"
          title="My Profile"
          description="View and manage your account details, roles, login history, active sessions, and payment configurations."
        />
        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5 text-emerald-500" />
          <span>Refresh</span>
        </button>
      </div>

      {profileMessage && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-xs font-semibold ${
            profileMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {profileMessage.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span>{profileMessage.text}</span>
        </div>
      )}

      {/* CPIP Exact Header Profile Card Banner */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-white to-emerald-500/5 p-6 shadow-sm dark:border-slate-800 dark:from-[#0c121e] dark:via-[#0c121e] dark:to-emerald-500/10">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-2xl border-2 border-emerald-500/20 shadow-sm shrink-0">
              {userInitials}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white truncate">{displayName}</h2>
                <StatusBadge status={liveUser?.status || 'ACTIVE'} />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-emerald-500" /> {displayEmail}
              </p>
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                {userRolesList.map((r: string) => (
                  <span
                    key={r}
                    className="inline-flex items-center text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"
                  >
                    <Shield className="h-3 w-3 mr-1 text-emerald-500" />
                    {r}
                  </span>
                ))}
                {liveEmployeeId ? (
                  <span
                    className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono font-semibold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700"
                    title="Employee / Operator ID: Used for on-site shift reconciliation, machine restock logs, and contractor payroll auditing."
                  >
                    EMP ID: {liveEmployeeId}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isEditing) {
                setFullName((liveUser as unknown as { full_name?: string })?.full_name || liveUser?.username || '');
                setEmail(liveUser?.email || '');
                setMobileNumber(
                  (liveUser as unknown as { mobile_number?: string; mobileNumber?: string })?.mobile_number ||
                  (liveUser as unknown as { mobile_number?: string; mobileNumber?: string })?.mobileNumber ||
                  ''
                );
              }
              setIsEditing(!isEditing);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer shrink-0 ${
              isEditing
                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                : 'bg-emerald-600 text-white shadow-md hover:bg-emerald-700'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>{isEditing ? 'Cancel Editing' : 'Edit Profile'}</span>
          </button>
        </div>
      </div>

      {/* CPIP Exact Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
            <Shield className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Assigned Roles</span>
            <div className="font-bold text-sm text-slate-900 dark:text-white">{userRolesList.length} Roles</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center font-bold shrink-0">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Permissions</span>
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              {isSuperAdmin ? 'Full Wildcard' : `${userDirectPerms.length} Active`}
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

      {/* Main Tabs Navigation Bar (4 CPIP Tabs + 1 Additional Payment Tab) */}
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
          <span>Permissions</span>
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
          <span>Sessions & Security</span>
        </button>

        {/* The 1 Additional CareSago Tab: Payment Gateways */}
        <button
          type="button"
          onClick={() => handleTabChange('payments')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === 'payments'
              ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>Payment Gateways</span>
          {configs && configs.length > 0 && (
            <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {configs.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: OVERVIEW & PERSONAL DETAILS */}
      {activeTab === 'overview' && (
        <div className="space-y-4 animate-in fade-in-50 duration-200">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <User className="h-4 w-4 text-emerald-500" /> Personal Details
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Your account credentials and contact information.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="username" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Username
                  </label>
                  <input
                    id="username"
                    value={liveUser?.username || 'developer'}
                    disabled
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-not-allowed"
                  />
                  <p className="text-[10px] text-slate-400">Username is locked to this account.</p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="employee_id" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Employee ID (EMP ID)
                    </label>
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 font-bold">Why EMP ID?</span>
                  </div>
                  <input
                    id="employee_id"
                    value={liveEmployeeId || '—'}
                    disabled
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-not-allowed"
                  />
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                    Links web portal actions to physical route refillers and technicians for shift reconciliation, restock logs, and contractor payroll.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="fullName" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Display Name
                </label>
                <input
                  id="fullName"
                  value={isEditing ? fullName : (liveUser as unknown as { full_name?: string })?.full_name || liveUser?.username || ''}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!isEditing}
                  required
                  className={`w-full rounded-xl border px-3 py-2 text-xs transition ${
                    isEditing
                      ? 'border-emerald-500 bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20'
                      : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-not-allowed'
                  }`}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={isEditing ? email : liveUser?.email || ''}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={!isEditing}
                    required
                    className={`w-full rounded-xl border px-3 py-2 text-xs transition ${
                      isEditing
                        ? 'border-emerald-500 bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-not-allowed'
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="mobileNumber" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    Mobile Number
                  </label>
                  <input
                    id="mobileNumber"
                    type="tel"
                    placeholder="+91 9876543210"
                    value={
                      isEditing
                        ? mobileNumber
                        : (liveUser as unknown as { mobile_number?: string; mobileNumber?: string })?.mobile_number ||
                          (liveUser as unknown as { mobile_number?: string; mobileNumber?: string })?.mobileNumber ||
                          '—'
                    }
                    onChange={(e) => setMobileNumber(e.target.value)}
                    disabled={!isEditing}
                    className={`w-full rounded-xl border px-3 py-2 text-xs transition ${
                      isEditing
                        ? 'border-emerald-500 bg-white dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-not-allowed'
                    }`}
                  />
                </div>
              </div>

              {/* Account Metadata Grid: 4 items (Status, Registration, Last Login, Security Health) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400 block font-medium">Account Status</span>
                  <div>
                    <StatusBadge status={liveUser?.status || 'ACTIVE'} />
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400 block font-medium">Registration</span>
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {liveRegistrationDate ? formatDate(liveRegistrationDate) : 'Recently'}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400 block font-medium">Last Login</span>
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {(liveUser as unknown as { last_login_at?: string; lastLoginAt?: string })?.last_login_at ||
                    (liveUser as unknown as { last_login_at?: string; lastLoginAt?: string })?.lastLoginAt
                      ? formatDate(
                          (liveUser as unknown as { last_login_at?: string; lastLoginAt?: string })?.last_login_at ||
                          (liveUser as unknown as { last_login_at?: string; lastLoginAt?: string })?.lastLoginAt
                        )
                      : 'Current Session'}
                  </div>
                </div>
              </div>

              {isEditing && (
                <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: ROLES & PERMISSIONS */}
      {activeTab === 'roles' && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-500" /> Assigned Roles
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Roles configured and granted to your account.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {userRolesList.length === 0 ? (
                <p className="text-xs text-slate-400">No roles assigned.</p>
              ) : (
                userRolesList.map((r: string) => (
                  <span
                    key={r}
                    className="inline-flex items-center text-xs px-3 py-1 font-mono font-bold rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  >
                    <Shield className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
                    {r}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-emerald-500" /> Effective Permissions Matrix
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  All active authorities granted via assigned roles and direct permissions.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  placeholder="Search permissions..."
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            {isSuperAdmin ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">Super Administrator Access</span>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    Your account possesses full wildcard access across all CareSago platform modules.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(modulesMap).map(([moduleName, perms]) => {
                  const filtered = perms.filter((p) => {
                    const code = getPermCode(p).toLowerCase();
                    return code.includes(permSearch.toLowerCase());
                  });

                  if (permSearch && filtered.length === 0) return null;

                  return (
                    <div key={moduleName} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="py-2 px-3 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                        <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          Module: {moduleName}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">
                          {perms.length} Permissions
                        </span>
                      </div>
                      <div className="p-3 divide-y divide-slate-100 dark:divide-slate-800/60">
                        {(permSearch ? filtered : perms).map((p, idx) => {
                          const code = getPermCode(p);
                          const isDirect = userDirectPerms.includes(code);
                          const hasAccess = isSuperAdmin || isDirect || userRolesList.length > 0;

                          return (
                            <div key={idx} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                              <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                {code}
                              </span>
                              {hasAccess ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  GRANTED
                                </span>
                              ) : (
                                <span className="text-[9px] font-semibold text-slate-400 shrink-0 opacity-60">
                                  NOT GRANTED
                                </span>
                              )}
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
                Recent authentication logs and sign-in activity recorded for your account.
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
                <p className="text-xs text-slate-500">No previous authentication events recorded yet.</p>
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
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Laptop className="h-4 w-4 text-emerald-500" /> Active Web Sessions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Devices and browsers currently logged into this account.
                </p>
              </div>
            </div>

            {isSessionsLoading ? (
              <div className="flex h-24 items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent"></div>
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Laptop className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Current Browser Session
                    </h4>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Browser ID: {session?.browserId || 'active'} • Session ID: {session?.sessionId || 'active_token'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                  Current Session
                </span>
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
                  const isCurrent = s.jwt_id === session?.sessionId || (!s.jwt_id && idx === 0 && isActive);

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
                            {isCurrent && (
                              <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 dark:bg-sky-950/50 dark:text-sky-300 px-2 py-0.2 rounded border border-sky-200 dark:border-sky-900">
                                This Device
                              </span>
                            )}
                          </h4>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                            IP: {formatIpAddress(s.ip_address)} • {isActive ? `Last Active: ${formatDate(s.last_access_time || s.login_time)}` : `Ended: ${formatDate(s.logout_time || s.last_access_time)}`}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {isActive && s.id ? (
                          <button
                            type="button"
                            disabled={revokingSessionId === s.id}
                            onClick={() =>
                              setSessionConfirmModal({
                                isOpen: true,
                                sessionId: String(s.id),
                                isCurrent,
                              })
                            }
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-400 cursor-pointer"
                          >
                            {revokingSessionId === s.id ? 'Clearing...' : isCurrent ? 'Logout & Clear' : 'Terminate Session'}
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400 px-2 py-1">
                            Terminated
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Password Security Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-500" /> Password & Security
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Keep your authentication credentials safe and up to date.
              </p>
            </div>

            {passwordFeedback && (
              <div
                className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
                  passwordFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {passwordFeedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span>{passwordFeedback.text}</span>
              </div>
            )}

            {!isChangingPassword ? (
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Account Password</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Your password was configured during account initialization. Ensure high complexity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsChangingPassword(true)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Change Password
                </button>
              </div>
            ) : (
              <form onSubmit={handleUpdatePassword} className="p-4 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">Update Password</h4>
                    <p className="text-[11px] text-slate-500">Enter your current password and pick a new secure password.</p>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    SECURE UPDATE
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 max-w-md">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Current Password</label>
                    <div className="relative">
                      <input
                        type={showCurrentPassword ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••••••"
                        required
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        {showCurrentPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">New Password</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        required
                        minLength={6}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        {showNewPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Confirm New Password</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsChangingPassword(false);
                      setPasswordFeedback(null);
                    }}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingPassword}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isUpdatingPassword ? 'Saving...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PAYMENT GATEWAYS (Coffee Vending Confidential Pattern) */}
      {activeTab === 'payments' && (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="h-4 w-1 bg-emerald-500 rounded-full" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Payment Details
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Confidential payment gateway credentials. Strictly protected and visible only to your verified account.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {configs && configs.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleToggleReveal(configs[0].id)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition shadow-sm cursor-pointer ${
                    isPaymentRevealed
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {isPaymentRevealed ? <EyeOff className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <Eye className="h-4 w-4" />}
                  <span>{isPaymentRevealed ? 'Hide Secrets' : 'Show Secrets'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  resetCreateForm();
                  setIsCreateOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{configs && configs.length > 0 ? 'Add Gateway' : 'Configure Gateway'}</span>
              </button>
            </div>
          </div>

          {/* Payment Gateway Concept Explanation Card */}
          <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-500/10 via-white to-indigo-500/10 p-4 text-xs dark:border-teal-900/50 dark:from-teal-950/20 dark:via-slate-900 dark:to-indigo-950/20 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5">
                <CreditCard className="h-5 w-5" />
              </div>
              <div className="space-y-1.5 text-xs">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm m-0">
                  Payment Gateway Architecture: Dynamic UPI vs Static QR
                </h4>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed m-0 text-[11px]">
                  When a consumer requests a product at the vending machine, VendSago interfaces with your configured payment gateway (PhonePe, Razorpay, or Cashfree) to dynamically generate an encrypted UPI QR code tailored to that exact transaction amount and order ID.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                    <span className="font-bold text-teal-600 dark:text-teal-400 block mb-0.5">Dynamic UPI Mode (156 / 157):</span>
                    Real-time payment verification. Product dispense only triggers after gateway webhooks confirm bank settlement, eliminating failed-vend disputes.
                  </div>
                  <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 block mb-0.5">Static UPI QR (155):</span>
                    Displays a fixed merchant VPA on the machine face. Bypasses gateway per-transaction commissions for merchant-owned installations.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
            <div className="flex items-center gap-2 font-bold mb-1">
              <ShieldAlert className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Confidential Payment Data Isolation:</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Your gateway keys are encrypted at rest with AES-256-GCM. Unmasking sensitive credentials requires on-demand account password verification. No other user can view your payment credentials.
            </p>
          </div>

          {isConfigsLoading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="h-6 w-6 animate-spin text-emerald-500" />
              <span>Loading confidential payment credentials...</span>
            </div>
          ) : !configs || configs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900 flex flex-col items-center justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-4">
                <CreditCard className="h-7 w-7" />
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                Payment details are not configured yet.
              </h4>
              <p className="mt-1 text-xs text-slate-500 max-w-md">
                Configure Merchant ID, Provider ID, Salt Key, and Salt Index to accept vending payments securely through PhonePe, Razorpay, or Cashfree.
              </p>
              <button
                type="button"
                onClick={() => {
                  resetCreateForm();
                  setIsCreateOpen(true);
                }}
                className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition"
              >
                <Plus className="h-4 w-4" />
                <span>Configure Gateway Now</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {configs.map((c: PaymentConfigItem) => {
                const unmasked = isPaymentRevealed ? revealedCredentials[c.id] : null;

                return (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden dark:border-slate-800 dark:bg-slate-900 transition hover:shadow-md"
                  >
                    {/* Card Top Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/50 px-6 py-4 dark:border-slate-800/80 dark:bg-slate-800/40">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr ${
                            c.provider === 'PhonePe'
                              ? 'from-purple-600 to-indigo-600'
                              : c.provider === 'Razorpay'
                              ? 'from-blue-600 to-cyan-600'
                              : 'from-emerald-600 to-teal-600'
                          } text-white shadow-md`}
                        >
                          <CreditCard className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-slate-900 dark:text-white text-base">
                              {c.provider}
                            </h4>
                            <StatusBadge status={c.environment} />
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">Individual Vending Gateway Record</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleReveal(c.id)}
                          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                            isPaymentRevealed
                              ? 'border-emerald-500/50 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-slate-200 text-slate-600 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {isPaymentRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          <span>{isPaymentRevealed ? 'Hide' : 'Show'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:text-emerald-600 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300 dark:hover:text-emerald-400 dark:hover:border-emerald-500 transition"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDeletePaymentConfirm({
                              isOpen: true,
                              configId: c.id,
                              providerName: c.provider,
                            });
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:hover:text-red-400 transition cursor-pointer"
                          title="Delete Configuration"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Card Body - Grid of Fields */}
                    <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {/* Merchant ID */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          Merchant ID (MID)
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white break-all">
                            {isPaymentRevealed ? unmasked?.merchant_id || c.merchant_id : '••••••••••••••••'}
                          </span>
                          {isPaymentRevealed && (
                            <button
                              type="button"
                              onClick={() => copyToClipboard(unmasked?.merchant_id || c.merchant_id, 'mid')}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                              title="Copy Merchant ID"
                            >
                              {copiedKey === 'mid' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Provider ID (PhonePe / Gateway X-PROVIDER-ID) */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          Provider ID (PID)
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white break-all">
                            {(isPaymentRevealed ? unmasked?.provider_id : c.provider_id) || c.provider_id || 'N/A'}
                          </span>
                          {(c.provider_id || unmasked?.provider_id) && (
                            <button
                              type="button"
                              onClick={() => copyToClipboard((isPaymentRevealed ? unmasked?.provider_id : c.provider_id) || c.provider_id || '', `pid-${c.id}`)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                              title="Copy Provider ID"
                            >
                              {copiedKey === `pid-${c.id}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Store ID & Terminal ID */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          Store / Terminal ID
                        </span>
                        <div className="flex items-center justify-between gap-2 font-mono text-xs text-slate-700 dark:text-slate-300">
                          <span>{c.store_id || 'STORE: N/A'}</span>
                          <span className="text-slate-400">/</span>
                          <span>{c.terminal_id || 'TERM: N/A'}</span>
                        </div>
                      </div>

                      {/* User Ownership (Super Admin visibility) */}
                      {(isSuperAdmin || c.user) && (
                        <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                            Assigned User / Operator
                          </span>
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                            <User className="h-3.5 w-3.5 text-emerald-500" />
                            <span>
                              {c.user?.full_name || c.user?.username || (c.user_id ? `User #${c.user_id}` : 'Current Operator')}
                            </span>
                            {c.user?.employee_id && (
                              <span className="font-mono text-[10px] text-slate-400">({c.user.employee_id})</span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Salt Key / Client Secret / API Key */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          {c.provider === 'PhonePe' ? 'Salt Key' : c.provider === 'Razorpay' ? 'API Key' : 'Client ID'}
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white break-all">
                            {isPaymentRevealed
                              ? (c.provider === 'PhonePe' ? unmasked?.salt_key : c.provider === 'Razorpay' ? unmasked?.api_key : unmasked?.client_id) || 'N/A'
                              : '••••••••••••••••••••••••'}
                          </span>
                          {isPaymentRevealed && (
                            <button
                              type="button"
                              onClick={() =>
                                copyToClipboard(
                                  (c.provider === 'PhonePe' ? unmasked?.salt_key : c.provider === 'Razorpay' ? unmasked?.api_key : unmasked?.client_id) || '',
                                  'key1'
                                )
                              }
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                              title="Copy Key"
                            >
                              {copiedKey === 'key1' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Salt Index / Secret / Client Secret */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          {c.provider === 'PhonePe' ? 'Salt Index' : c.provider === 'Razorpay' ? 'API Secret' : 'Client Secret'}
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white break-all">
                            {isPaymentRevealed
                              ? (c.provider === 'PhonePe' ? unmasked?.salt_index : c.provider === 'Razorpay' ? unmasked?.api_secret : unmasked?.client_secret) || 'N/A'
                              : '••••••••'}
                          </span>
                          {isPaymentRevealed && (
                            <button
                              type="button"
                              onClick={() =>
                                copyToClipboard(
                                  (c.provider === 'PhonePe' ? unmasked?.salt_index : c.provider === 'Razorpay' ? unmasked?.api_secret : unmasked?.client_secret) || '',
                                  'key2'
                                )
                              }
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                              title="Copy Secret"
                            >
                              {copiedKey === 'key2' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Environment */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          Environment
                        </span>
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {c.environment}
                        </span>
                      </div>

                      {/* Created At */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          Configured On
                        </span>
                        <span className="text-xs text-slate-700 dark:text-slate-300">
                          {new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>

                      {/* Status */}
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                          Gateway Status
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ready for Transactions
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Verify Identity Password Modal (Coffee Vending Pattern) */}
      {revealModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0c121e] animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="m-0 text-base font-bold text-slate-900 dark:text-white">Verify Identity</h3>
                <p className="m-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">Reveal Sensitive Payment Credentials</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRevealModalOpen(false);
                  setRevealPassword('');
                  setRevealError('');
                }}
                className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {revealError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{revealError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVerifyRevealPassword();
              }}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Enter Account Password
                </label>
                <div className="relative">
                  <input
                    type={revealShowPlainPassword ? 'text' : 'password'}
                    required
                    value={revealPassword}
                    onChange={(e) => setRevealPassword(e.target.value)}
                    placeholder="Enter account password"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 pr-10 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setRevealShowPlainPassword(!revealShowPlainPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {revealShowPlainPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRevealModalOpen(false);
                    setRevealPassword('');
                    setRevealError('');
                  }}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={revealLoading || !revealPassword}
                  className="flex-[2] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-2.5 text-xs font-bold text-white shadow-md hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {revealLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>{revealLoading ? 'Verifying...' : 'Verify & Reveal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Gateway Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0c121e] animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Configure Payment Gateway
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Provider
                  </label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as 'PhonePe' | 'Razorpay' | 'Cashfree' | 'Paytm')}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="PhonePe">PhonePe</option>
                    <option value="Razorpay">Razorpay</option>
                    <option value="Cashfree">Cashfree</option>
                    <option value="Paytm">Paytm</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Environment
                  </label>
                  <select
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value as 'SANDBOX' | 'PRODUCTION')}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="SANDBOX">SANDBOX</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Merchant ID (MID)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MERCH_123456"
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Provider ID
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TRANSZIOPID"
                    value={providerId}
                    onChange={(e) => setProviderId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Store ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. STORE_001 (Optional)"
                    value={storeId}
                    onChange={(e) => setStoreId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Terminal ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TERM_001 (Optional)"
                    value={terminalId}
                    onChange={(e) => setTerminalId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {provider === 'PhonePe' && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Salt Key
                    </label>
                    <input
                      type="password"
                      placeholder="Salt Key"
                      value={saltKey}
                      onChange={(e) => setSaltKey(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Salt Index
                    </label>
                    <input
                      type="text"
                      placeholder="1"
                      value={saltIndex}
                      onChange={(e) => setSaltIndex(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {provider === 'Razorpay' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      API Key
                    </label>
                    <input
                      type="text"
                      placeholder="rzp_test_..."
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      API Secret
                    </label>
                    <input
                      type="password"
                      placeholder="Secret"
                      value={apiSecret}
                      onChange={(e) => setApiSecret(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {(provider === 'Cashfree' || provider === 'Paytm') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Client ID
                    </label>
                    <input
                      type="text"
                      placeholder="CF_Client_..."
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Client Secret
                    </label>
                    <input
                      type="password"
                      placeholder="Secret"
                      value={clientSecret}
                      onChange={(e) => setClientSecret(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createConfigMutation.isPending}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {createConfigMutation.isPending ? 'Saving...' : 'Save Gateway'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Gateway Modal */}
      {editingConfig && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0c121e] animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit {editingConfig.provider} Configuration
              </h3>
              <button
                type="button"
                onClick={() => setEditingConfig(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {editError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Merchant ID (MID)
                  </label>
                  <input
                    type="text"
                    required
                    value={editMerchantId}
                    onChange={(e) => setEditMerchantId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Environment
                  </label>
                  <select
                    value={editEnvironment}
                    onChange={(e) => setEditEnvironment(e.target.value as 'SANDBOX' | 'PRODUCTION')}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="SANDBOX">SANDBOX</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Provider ID
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TRANSZIOPID"
                    value={editProviderId}
                    onChange={(e) => setEditProviderId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Store ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. STORE_001 (Optional)"
                    value={editStoreId}
                    onChange={(e) => setEditStoreId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Terminal ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TERM_001 (Optional)"
                    value={editTerminalId}
                    onChange={(e) => setEditTerminalId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {editingConfig.provider === 'PhonePe' && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      New Salt Key (Leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={editSaltKey}
                      onChange={(e) => setEditSaltKey(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Salt Index
                    </label>
                    <input
                      type="text"
                      value={editSaltIndex}
                      onChange={(e) => setEditSaltIndex(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {editingConfig.provider === 'Razorpay' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      New API Key
                    </label>
                    <input
                      type="text"
                      placeholder="Leave blank to keep"
                      value={editApiKey}
                      onChange={(e) => setEditApiKey(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      New API Secret
                    </label>
                    <input
                      type="password"
                      placeholder="Leave blank to keep"
                      value={editApiSecret}
                      onChange={(e) => setEditApiSecret(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {(editingConfig.provider === 'Cashfree' || editingConfig.provider === 'Paytm') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      New Client ID
                    </label>
                    <input
                      type="text"
                      placeholder="Leave blank to keep"
                      value={editClientId}
                      onChange={(e) => setEditClientId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      New Client Secret
                    </label>
                    <input
                      type="password"
                      placeholder="Leave blank to keep"
                      value={editClientSecret}
                      onChange={(e) => setEditClientSecret(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingConfig(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateConfigMutation.isPending}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {updateConfigMutation.isPending ? 'Updating...' : 'Update Gateway'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Session Logout / Revocation Confirmation Modal */}
      <ConfirmModal
        isOpen={sessionConfirmModal.isOpen}
        title={sessionConfirmModal.isCurrent ? 'Confirm Sign Out' : 'Terminate Active Session'}
        message={
          sessionConfirmModal.isCurrent
            ? 'Are you sure you want to end your current session? You will need to log back in to access the dashboard.'
            : 'Are you sure you want to terminate this active browser session? This device will be signed out immediately.'
        }
        confirmText={sessionConfirmModal.isCurrent ? 'Yes, Sign Out' : 'Terminate'}
        cancelText="Cancel"
        variant="danger"
        icon={<LogOut className="h-5 w-5" />}
        isLoading={revokingSessionId !== null}
        onConfirm={handleConfirmSessionRevoke}
        onCancel={() => setSessionConfirmModal({ isOpen: false, sessionId: '', isCurrent: false })}
      />

      {/* Delete Payment Gateway Confirmation Modal */}
      <ConfirmModal
        isOpen={deletePaymentConfirm.isOpen}
        title={`Delete ${deletePaymentConfirm.providerName} Gateway`}
        message={`Are you sure you want to delete this ${deletePaymentConfirm.providerName} payment configuration? This will permanently deactivate the gateway integration.`}
        confirmText="Delete Gateway"
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteConfigMutation.isPending}
        onConfirm={() => {
          if (deletePaymentConfirm.configId) {
            deleteConfigMutation.mutate(deletePaymentConfirm.configId, {
              onSettled: () => {
                setDeletePaymentConfirm({ isOpen: false, configId: null, providerName: '' });
              },
            });
          }
        }}
        onCancel={() => setDeletePaymentConfirm({ isOpen: false, configId: null, providerName: '' })}
      />
    </div>
  );
}
