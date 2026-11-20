'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../../components/layout/AppLayout';
import { ConfirmModal } from '../../../components/common/ConfirmModal';
import { PageBreadcrumbs } from '../../../components/common/PageBreadcrumbs';
import { vendingService } from '../../../services/vending.service';
import { userService } from '../../../services/user.service';
import { paymentService } from '../../../services/payment.service';
import { MachineSpringItem } from '../../../types/vending';
import { useAuth } from '../../../providers/AuthProvider';
import {
  Cpu,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  MapPin,
  Sliders,
  User as UserIcon,
  UserPlus,
  Search,
  RefreshCw,
  Edit,
  Trash2,
  Activity,
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  ExternalLink,
  Package,
  X,
  Coins,
  Banknote,
  Radio,
  Check,
  Info,
  Sparkles,
  Building2,
  Layers,
} from 'lucide-react';
import { SpiralIcon } from '../../../components/common/SpiralIcon';
import { usePermission } from '../../../hooks/usePermission';
import { PERMISSIONS } from '../../../lib/constants';

export default function MachineDetailsPage() {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
            <RefreshCw className="h-8 w-8 animate-spin text-teal-500" />
            <span className="text-xs font-semibold">Loading machine workspace...</span>
          </div>
        }
      >
        <MachineDetailsContent />
      </Suspense>
    </AppLayout>
  );
}

function MachineDetailsContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const machineIdParam = params?.id as string;
  const id = parseInt(machineIdParam, 10);

  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';

  // Pure permission-based capabilities (no hardcoded custom role names)
  const canUpdateMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_UPDATE);
  const canConfigureMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_CONFIG);
  const canDeleteMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_DELETE);
  const canManageInventory = isSuperAdmin || hasPermission(PERMISSIONS.INVENTORY_UPDATE) || canConfigureMachine;
  const canRefillInventory = isSuperAdmin || hasPermission(PERMISSIONS.INVENTORY_REFILL) || canManageInventory;
  const canTriggerVend = isSuperAdmin || hasPermission(PERMISSIONS.MQTT_DISPENSE) || hasPermission(PERMISSIONS.MQTT_MANAGE);
  const canManageMqtt = isSuperAdmin || hasPermission(PERMISSIONS.MQTT_MANAGE) || canConfigureMachine;

  type MachineTab = 'overview' | 'general' | 'payment' | 'springs' | 'alarms';
  const rawTab = searchParams.get('tab');
  const initialTab: MachineTab =
    rawTab === 'config' || rawTab === 'general'
      ? 'general'
      : rawTab === 'payment'
      ? 'payment'
      : rawTab === 'springs'
      ? 'springs'
      : rawTab === 'alarms'
      ? 'alarms'
      : 'overview';
  const [activeTab, setActiveTab] = useState<MachineTab>(initialTab);

  const [currentTime, setCurrentTime] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // Action Notice Alert
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4500);
  };

  useEffect(() => {
    const notice = searchParams.get('notice');
    if (notice === 'created') {
      showNotice('Machine provisioned, CareSago 2.0 configuration created, and initial springs initialized.');
    } else if (notice === 'updated') {
      showNotice('Machine parameters and manager delegation saved successfully.');
    }
  }, [searchParams]);

  // Delete Modal State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // User Assignment Modal State
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  // Spring Assignment Modal
  const [editingSpring, setEditingSpring] = useState<MachineSpringItem | null>(null);
  const [springProductId, setSpringProductId] = useState<number | ''>('');
  const [springCapacity, setSpringCapacity] = useState<number>(10);
  const [springStock, setSpringStock] = useState<number>(10);
  const [springPrice, setSpringPrice] = useState<number>(5);
  const [springItemNumber, setSpringItemNumber] = useState<number>(1);
  const [springIsEnabled, setSpringIsEnabled] = useState<boolean>(true);

  // Model 1: Admin & User Status Flags (Tags 1050 & 1051)
  const [cfgAdminFlag, setCfgAdminFlag] = useState<number>(200);
  const [cfgUserFlag, setCfgUserFlag] = useState<number>(200);

  // Model 2: General Config Form State (Tag 1032)
  const [cfgProductMode, setCfgProductMode] = useState<'MULTI' | 'SINGLE'>('MULTI');
  const [cfgItemVendSelect, setCfgItemVendSelect] = useState<number>(1);
  const [cfgSpringSupport, setCfgSpringSupport] = useState<number>(4);
  const [cfgQuantityMax, setCfgQuantityMax] = useState<number>(60);
  const [cfgDropSensor, setCfgDropSensor] = useState<boolean>(true);
  const [cfgAutoVend, setCfgAutoVend] = useState<boolean>(true);
  const [cfgStockVisible, setCfgStockVisible] = useState<boolean>(true);
  const [cfgStockCheck, setCfgStockCheck] = useState<boolean>(true);
  const [cfgErrorAuto, setCfgErrorAuto] = useState<boolean>(true);
  const [cfgErrorTimeout, setCfgErrorTimeout] = useState<number>(1);

  // Model 3: Payment Options State (Tag 1005) - Mutually Exclusive Single Select
  type PaymentChannel = 'UPI' | 'COIN' | 'CASH' | 'RFID' | 'FREE_VEND';
  const [selectedPaymentChannel, setSelectedPaymentChannel] = useState<PaymentChannel>('UPI');
  const [cfgUpiCategory, setCfgUpiCategory] = useState<number>(155);
  const [cfgQrFormat, setCfgQrFormat] = useState<'STRING' | 'ARRAY'>('ARRAY');
  const [selectedPaymentDetailId, setSelectedPaymentDetailId] = useState<number | ''>('');
  const [cfgStaticQrUrl, setCfgStaticQrUrl] = useState<string>('');

  // Fetch Single Machine Details
  const { data: machine, isLoading, isError, refetch } = useQuery({
    queryKey: ['machine-details', id],
    queryFn: () => vendingService.getMachineById(id),
    enabled: !!id && !isNaN(id),
  });

  // Fetch Payment Configurations for User/Merchant Credentials Selector
  const { data: paymentConfigs, isLoading: isLoadingPaymentConfigs } = useQuery({
    queryKey: ['payment-configs-machine', id],
    queryFn: () => paymentService.listPaymentConfigs(),
    enabled: !!id,
  });

  const isAssignedUser = Boolean(
    machine?.assigned_user_id && currentUser?.id && machine.assigned_user_id === currentUser.id
  );

  // Status flags (Model 1):
  // Super Admin controls both flags; Assigned User controls User Status (1051);
  // Users with MACHINE_CONFIG / MACHINE_UPDATE in hierarchy control Admin Status (1050).
  const canControlAdminStatus = isSuperAdmin || canConfigureMachine || canUpdateMachine;
  const canControlUserStatus = isSuperAdmin || isAssignedUser;
  const showBothStatuses = canControlAdminStatus && canControlUserStatus;
  const showAdminStatusOnly = canControlAdminStatus && !canControlUserStatus;
  const showUserStatusOnly = !canControlAdminStatus && canControlUserStatus;
  const canUpdateStatus = canControlAdminStatus || canControlUserStatus;

  // Fetch Products Catalog for Spring Assignment
  const { data: productsData } = useQuery({
    queryKey: ['products-catalog-list'],
    queryFn: () => vendingService.listProducts({ limit: 100, status: 'ACTIVE' }),
  });

  // Fetch Subordinate Users / Managers for Machine Assignment
  const { data: usersData, isLoading: isLoadingUsers } = useQuery({
    queryKey: ['assignable-users-list'],
    queryFn: () => userService.listUsers({ limit: 100 }),
    enabled: canUpdateMachine,
  });

  // Keep selectedUserId in sync with current assigned user
  useEffect(() => {
    if (machine) {
      setSelectedUserId(machine.assigned_user_id || null);
    }
  }, [machine, assignModalOpen]);

  // Populate Config Form when machine data arrives
  useEffect(() => {
    if (machine?.config) {
      const cfg = machine.config;
      setCfgAdminFlag(cfg.admin_flag ?? 200);
      setCfgUserFlag(cfg.user_flag ?? 200);

      setCfgProductMode(cfg.product_mode || 'MULTI');
      setCfgItemVendSelect(cfg.item_vend_select || 1);
      setCfgSpringSupport(cfg.spring_support || 4);
      setCfgQuantityMax(cfg.quantity_max || 60);
      setCfgDropSensor(cfg.drop_sensor ?? true);
      setCfgAutoVend(cfg.auto_vend ?? true);
      setCfgStockVisible(cfg.stock_visible ?? true);
      setCfgStockCheck(cfg.stock_check ?? true);
      setCfgErrorAuto(cfg.error_auto ?? true);
      setCfgErrorTimeout(cfg.error_timeout ?? 1);

      const payOpts = (cfg.payment_options as any) || {};
      let channel: PaymentChannel = 'UPI';
      if (payOpts.free_vend) channel = 'FREE_VEND';
      else if (payOpts.coin) channel = 'COIN';
      else if (payOpts.cash) channel = 'CASH';
      else if (payOpts.rfid) channel = 'RFID';
      else channel = 'UPI';
      setSelectedPaymentChannel(channel);

      const upiCat = Number(payOpts.upi_category) || 155;
      setCfgUpiCategory(upiCat);
      setCfgQrFormat(upiCat === 157 || upiCat === 158 ? 'STRING' : 'ARRAY');
      setSelectedPaymentDetailId(payOpts.payment_detail_id ? Number(payOpts.payment_detail_id) : '');
      setCfgStaticQrUrl(payOpts.static_qr_url || machine.qr_data || '');
    }
  }, [machine]);

  // Status Flags Mutation
  const updateFlagsMutation = useMutation({
    mutationFn: (payload: { admin_flag?: number; user_flag?: number }) =>
      vendingService.updateMachineConfig(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      showNotice('Machine status updated successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  // Model 2: General Configuration Mutation (Tag 1032)
  const updateGeneralConfigMutation = useMutation({
    mutationFn: (payload: any) => vendingService.updateMachineConfig(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      showNotice('General Configuration updated successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  // Model 3: Payment Configuration Mutation (Tag 1005)
  const updatePaymentConfigMutation = useMutation({
    mutationFn: (payload: any) => vendingService.updateMachineConfig(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      showNotice('Payment Configuration updated successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  // Model 4: Springs Configuration Mutation (Tag 1024)
  const updateSpringMutation = useMutation({
    mutationFn: ({ springId, payload }: { springId: number; payload: Partial<MachineSpringItem> }) =>
      vendingService.updateSpring(springId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      setEditingSpring(null);
      showNotice('Spiral configuration updated successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  const refillAllMutation = useMutation({
    mutationFn: () => vendingService.refillAllSprings(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      showNotice('All spirals refilled successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  const refillSpringMutation = useMutation({
    mutationFn: ({ springId, quantity }: { springId: number; quantity?: number }) =>
      vendingService.refillSpring(springId, quantity),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      showNotice('Spiral refilled successfully.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  const updateStaticQrMutation = useMutation({
    mutationFn: () => vendingService.updateStaticQr(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machine', id] });
      showNotice('Static QR updated and verified on hardware.');
    },
    onError: () => {
      showNotice('Not reached machine.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => vendingService.deleteMachine(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      router.push('/machines');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to delete machine.');
    },
  });

  const assignUserMutation = useMutation({
    mutationFn: (userId: number | null) =>
      vendingService.updateMachine(id, { assigned_user_id: userId }),
    onSuccess: (updatedMachine) => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machine', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      setAssignModalOpen(false);
      showNotice(
        updatedMachine.assigned_user_id
          ? 'Machine successfully assigned to user!'
          : 'Machine assignment cleared.'
      );
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to update machine user assignment.');
    },
  });

  const handleSaveFlags = () => {
    const payload: { admin_flag?: number; user_flag?: number } = {};
    if (showBothStatuses) {
      payload.admin_flag = Number(cfgAdminFlag);
      payload.user_flag = Number(cfgUserFlag);
    } else if (showUserStatusOnly) {
      payload.user_flag = Number(cfgUserFlag);
    } else {
      payload.admin_flag = Number(cfgAdminFlag);
    }
    updateFlagsMutation.mutate(payload);
  };

  const handleSaveGeneralConfig = () => {
    updateGeneralConfigMutation.mutate({
      product_mode: cfgProductMode,
      item_vend_select: Number(cfgItemVendSelect) || 1,
      spring_support: Number(cfgSpringSupport) || 4,
      quantity_max: Number(cfgQuantityMax) || 60,
      drop_sensor: cfgDropSensor,
      auto_vend: cfgAutoVend,
      stock_visible: cfgStockVisible,
      stock_check: cfgStockCheck,
      error_auto: cfgErrorAuto,
      error_timeout: Number(cfgErrorTimeout) || 1,
    });
  };

  const handleUpiCategorySelect = (category: number) => {
    setCfgUpiCategory(category);
    setCfgQrFormat(category === 157 || category === 158 ? 'STRING' : 'ARRAY');
  };

  const handleAutoFillStaticQr = () => {
    if (!selectedPaymentDetailId) {
      showNotice('Please select a Merchant Payment Account first.');
      return;
    }
    const selectedDetail = paymentConfigs?.find((p) => p.id === Number(selectedPaymentDetailId));
    if (selectedDetail) {
      let vpa = selectedDetail.merchant_id;
      if (!vpa.includes('@')) vpa = `${vpa}@okaxis`;
      const name = selectedDetail.user?.full_name || selectedDetail.user?.username || 'CareSago Vending';
      const url = `upi://pay?pa=${vpa}&pn=${encodeURIComponent(name)}&cu=INR`;
      setCfgStaticQrUrl(url);
      showNotice('Static UPI deep-link URL generated from merchant account.');
    }
  };

  const handleSavePaymentConfig = () => {
    if (selectedPaymentChannel === 'UPI') {
      const isDynamic = cfgUpiCategory === 156 || cfgUpiCategory === 157;
      const isStatic = cfgUpiCategory === 155 || cfgUpiCategory === 158;

      if (isDynamic && !selectedPaymentDetailId) {
        showNotice('Please select a Merchant Payment Account before enabling Dynamic UPI.');
        return;
      }

      if (isStatic && !cfgStaticQrUrl?.trim()) {
        showNotice('Please enter or generate a Static QR URL before saving Static UPI.');
        return;
      }
    }

    updatePaymentConfigMutation.mutate({
      model_type: 'MODEL_3',
      payment_options: {
        payment_type: selectedPaymentChannel,
        free_vend: selectedPaymentChannel === 'FREE_VEND',
        upi: selectedPaymentChannel === 'UPI',
        upi_category: selectedPaymentChannel === 'UPI' ? Number(cfgUpiCategory) : 155,
        qr_format: (cfgUpiCategory === 157 || cfgUpiCategory === 158) ? 'STRING' : 'ARRAY',
        coin: selectedPaymentChannel === 'COIN',
        cash: selectedPaymentChannel === 'CASH',
        rfid: selectedPaymentChannel === 'RFID',
        payment_detail_id: selectedPaymentDetailId ? Number(selectedPaymentDetailId) : null,
        static_qr_url: cfgStaticQrUrl?.trim() || null,
      },
    });
  };

  const openSpringEditModal = (spring: MachineSpringItem) => {
    setEditingSpring(spring);
    setSpringProductId(spring.product_id || '');
    setSpringCapacity(spring.capacity || 10);
    setSpringStock(spring.current_stock || 0);
    setSpringPrice(Number(spring.price) || 5);
    setSpringItemNumber(spring.item_number || spring.spring_number);
    setSpringIsEnabled(spring.is_enabled ?? true);
  };

  const handleSpringSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpring) return;
    updateSpringMutation.mutate({
      springId: editingSpring.id,
      payload: {
        product_id: springProductId ? Number(springProductId) : null,
        capacity: Number(springCapacity),
        current_stock: Number(springStock),
        price: Number(springPrice),
        item_number: Number(springItemNumber),
        is_enabled: springIsEnabled,
      },
    });
  };

  const isMachineLive = (lastHeartbeat?: string | null, status?: string) => {
    if (status === 'INACTIVE' || status === 'DISABLED') return false;
    if (!lastHeartbeat) return false;
    // Machine is ONLINE only if a heartbeat/telemetry ping arrived within the last 2 minutes (120 seconds)
    return currentTime - new Date(lastHeartbeat).getTime() < 120000;
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
        <RefreshCw className="h-8 w-8 animate-spin text-teal-500" />
        <span className="text-xs font-semibold">Loading machine workspace...</span>
      </div>
    );
  }

  if (isError || !machine) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Machine Not Found</h2>
        <p className="text-xs text-slate-500">The requested machine does not exist or you do not have permission to view it.</p>
        <Link
          href="/machines"
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Machines</span>
        </Link>
      </div>
    );
  }

  const isOnline = isMachineLive(machine.last_heartbeat, machine.status);

  return (
    <div className="w-full space-y-4 pb-4">
      {/* Breadcrumb Navigation */}
      <PageBreadcrumbs
        items={[
          { label: 'Machines', href: '/machines' },
          { label: machine.machine_name || machine.machine_id },
        ]}
      />

      {/* Top Banner Card */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            href="/machines"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition"
            title="Back to Machines List"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="relative shrink-0">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 flex items-center justify-center overflow-hidden">
              {machine.image_url ? (
                <img
                  src={machine.image_url}
                  alt={machine.machine_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Cpu className="h-6 w-6" />
              )}
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
              }`}
              title={isOnline ? 'Online' : 'Offline'}
            />
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-black text-slate-900 dark:text-white tracking-tight m-0">
                {machine.machine_name}
              </h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {machine.machine_id}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black tracking-wider ${
                  isOnline
                    ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                    : 'text-red-500 bg-red-500/10 border border-red-500/20'
                }`}
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 flex-wrap">
              <span>Vendor: <strong className="font-mono text-slate-700 dark:text-slate-300">{machine.vendor_id}</strong></span>
              <span>•</span>
              <span>Model: <strong className="capitalize text-slate-700 dark:text-slate-300">{machine.model_type || 'rental'}</strong></span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3 text-teal-500" />
                <span>{machine.location || 'Location not set'}</span>
              </span>
              <span>•</span>
              <button
                type="button"
                onClick={() => canUpdateMachine && setAssignModalOpen(true)}
                className={`flex items-center gap-1 text-xs transition ${
                  canUpdateMachine ? 'hover:text-teal-500 cursor-pointer' : ''
                }`}
                title={canUpdateMachine ? 'Click to assign or reassign' : undefined}
              >
                <UserIcon className="h-3 w-3 text-slate-400" />
                <span className={machine.assigned_user ? 'font-semibold text-slate-700 dark:text-slate-300' : 'text-amber-500 font-bold underline decoration-dashed'}>
                  {machine.assigned_user?.full_name || machine.assigned_user?.username || 'Unassigned (Assign To)'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Action Buttons in Banner */}
        <div className="flex items-center gap-2 flex-wrap">
          {canUpdateMachine && (
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer border border-emerald-500/20"
              title="Assign this machine"
            >
              <UserPlus className="h-3.5 w-3.5 text-emerald-500" />
              <span>{machine.assigned_user ? 'Change Assign To' : 'Assign To'}</span>
            </button>
          )}

          {canUpdateMachine && (
            <Link
              href={`/machines/${id}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Edit Machine</span>
            </Link>
          )}

          {canDeleteMachine && (
            <button
              onClick={() => setDeleteConfirmOpen(true)}
              className="p-2 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Decommission Machine"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Action Notice Alert */}
      {actionNotice && (
        <div className="flex items-center gap-2 p-3 bg-teal-900/30 border border-teal-500/40 rounded-xl text-teal-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Main Body with Tabs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        {/* Navigation Tabs Bar */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 px-6 text-xs font-bold gap-6 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'overview'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('general')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'general'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span>General Config</span>
          </button>

          <button
            onClick={() => setActiveTab('payment')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'payment'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Payment Config</span>
          </button>

          <button
            onClick={() => setActiveTab('springs')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'springs'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <SpiralIcon className="h-4 w-4" />
            <span>Product & Spirals</span>
          </button>

          <button
            onClick={() => setActiveTab('alarms')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'alarms'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
            <span>Alarms & Warnings</span>
            {machine.errors && machine.errors.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-red-500 text-white font-black">
                {machine.errors.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-6 text-xs">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4 Stat Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Machine Status
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`h-2.5 w-2.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Enabled • Last ping: {machine.last_heartbeat ? new Date(machine.last_heartbeat).toLocaleTimeString() : 'Never'}
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Spirals
                  </span>
                  <div className="text-base font-black text-slate-900 dark:text-white mt-1">
                    {machine.springs?.length || 0} Spirals
                  </div>
                  <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-1 block">
                    Mode: {machine.config?.product_mode === 'SINGLE' ? 'Single' : 'Multi'}
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Total Stock
                  </span>
                  {(() => {
                    const totalCap = machine.springs?.reduce((acc, s) => acc + (s.capacity || 0), 0) || 0;
                    const currentStock = machine.springs?.reduce((acc, s) => acc + (s.current_stock || 0), 0) || 0;
                    const pct = totalCap > 0 ? Math.round((currentStock / totalCap) * 100) : 0;
                    return (
                      <>
                        <div className="text-base font-black text-slate-900 dark:text-white mt-1">
                          {currentStock} / {totalCap} items ({pct}%)
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full mt-2 overflow-hidden">
                          <div
                            className={`h-full ${pct < 20 ? 'bg-red-500' : pct < 50 ? 'bg-amber-500' : 'bg-teal-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Active Warnings
                  </span>
                  <div className="flex items-center gap-1.5 text-base font-black text-slate-900 dark:text-white mt-1">
                    <ShieldAlert
                      className={`h-4 w-4 ${(machine.errors?.length || 0) > 0 ? 'text-amber-500' : 'text-slate-400'}`}
                    />
                    <span>{machine.errors?.length || 0} Issues</span>
                  </div>
                  <Link
                    href="/errors"
                    className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-1 flex items-center gap-1 hover:underline"
                  >
                    <span>View Alarms - Warnings</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Machine Site Info Card */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Machine Site info
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Unique Machine ID</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {machine.machine_id}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Vendor ID</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {machine.vendor_id}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Machine Type</span>
                      <span className="font-bold text-orange-500">{machine.machine_type}</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Machine Revenue Model</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                        {machine.model_type || 'rental'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Assign To</span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-teal-600 dark:text-teal-400">
                          {machine.assigned_user?.full_name || machine.assigned_user?.username || 'Unassigned'}
                        </span>
                        {canUpdateMachine && (
                          <button
                            type="button"
                            onClick={() => setAssignModalOpen(true)}
                            className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-teal-500 hover:text-white text-slate-700 dark:text-slate-300 rounded-md transition cursor-pointer"
                          >
                            {machine.assigned_user ? 'Change' : 'Assign'}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Location info</span>
                      <span className="text-slate-800 dark:text-slate-200">
                        {machine.location || 'Not configured'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Provisioned Date</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {new Date(machine.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Transactions Log</span>
                      <Link
                        href={`/transactions`}
                        className="text-teal-600 dark:text-teal-400 font-bold hover:underline flex items-center gap-1"
                      >
                        <span>View Dispenses</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>

              {/* Machine Operational Status */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-teal-500" />
                      <span>Machine Status</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {showBothStatuses
                        ? 'Operational permissions for administrators and assigned users.'
                        : 'Enable or disable machine operational status.'}
                    </p>
                  </div>
                </div>

                <div
                  className={`grid gap-4 pt-1 ${
                    showBothStatuses ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 max-w-md'
                  }`}
                >
                  {/* Admin Status: Shown for Super Admin OR other Admin / OEM / Manager */}
                  {(showBothStatuses || showAdminStatusOnly) && (
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-slate-900 dark:text-white block">
                          {showBothStatuses ? 'Admin Status' : 'Status'}
                        </span>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {showBothStatuses
                            ? 'Administrative master control'
                            : 'Machine operational permission'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            cfgAdminFlag === 200
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                          }`}
                        >
                          {cfgAdminFlag === 200 ? 'Enabled' : 'Disabled'}
                        </span>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={cfgAdminFlag === 200}
                          disabled={!canUpdateStatus}
                          onClick={() => setCfgAdminFlag(cfgAdminFlag === 200 ? 201 : 200)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                            cfgAdminFlag === 200 ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          title={`Toggle ${showBothStatuses ? 'Admin Status' : 'Status'}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              cfgAdminFlag === 200 ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* User Status: Shown for Super Admin OR Assigned User */}
                  {(showBothStatuses || showUserStatusOnly) && (
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-slate-900 dark:text-white block">
                          {showBothStatuses ? 'User Status' : 'Status'}
                        </span>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {showBothStatuses
                            ? 'Operator and user service control'
                            : 'Machine operational permission'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            cfgUserFlag === 200
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                          }`}
                        >
                          {cfgUserFlag === 200 ? 'Enabled' : 'Disabled'}
                        </span>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={cfgUserFlag === 200}
                          disabled={!canUpdateStatus}
                          onClick={() => setCfgUserFlag(cfgUserFlag === 200 ? 201 : 200)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                            cfgUserFlag === 200 ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          title={`Toggle ${showBothStatuses ? 'User Status' : 'Status'}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              cfgUserFlag === 200 ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {canUpdateStatus && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleSaveFlags}
                      disabled={updateFlagsMutation.isPending}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white font-bold rounded-xl shadow transition cursor-pointer disabled:opacity-50 text-xs"
                    >
                      <ShieldCheck className={`h-4 w-4 ${updateFlagsMutation.isPending ? 'animate-spin' : ''}`} />
                      <span>{updateFlagsMutation.isPending ? 'Saving...' : 'Save Status'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: GENERAL CONFIG */}
          {activeTab === 'general' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-900 dark:text-teal-300 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <p className="font-bold flex items-center gap-2 text-sm">
                    <Sliders className="h-4 w-4 text-teal-500" />
                    General Configuration
                  </p>
                  <p className="text-[11px] mt-0.5 text-slate-600 dark:text-slate-400">
                    Sensor, motor mechanics, and vend selection parameters.
                  </p>
                </div>
              </div>

              {/* General Options */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  General Vend & Mechanical Parameters
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Select product Type
                    </label>
                    <select
                      value={cfgProductMode}
                      onChange={(e) => setCfgProductMode(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold"
                    >
                      <option value="MULTI">Multi Product Vend</option>
                      <option value="SINGLE">Single Product Vend</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Item Vend Select (Default / Single)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={cfgItemVendSelect}
                      onChange={(e) => setCfgItemVendSelect(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Max Dispense Quantity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={cfgQuantityMax}
                      onChange={(e) => setCfgQuantityMax(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono"
                    />
                  </div>
                </div>

                {/* Sensor & General Options Checkboxes */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgAutoVend}
                      onChange={(e) => setCfgAutoVend(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Auto vend</span>
                      <span className="text-[10px] text-slate-400">Automatic dispensing</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgStockVisible}
                      onChange={(e) => setCfgStockVisible(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Stock Visible</span>
                      <span className="text-[10px] text-slate-400">Display stock level</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgStockCheck}
                      onChange={(e) => setCfgStockCheck(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Stock Check</span>
                      <span className="text-[10px] text-slate-400">Verify stock on vend</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgDropSensor}
                      onChange={(e) => setCfgDropSensor(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Drop Sensor</span>
                      <span className="text-[10px] text-slate-400">Detection sensor</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgErrorAuto}
                      onChange={(e) => setCfgErrorAuto(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Auto Recovery</span>
                      <span className="text-[10px] text-slate-400">Automatic fault reset</span>
                    </div>
                  </label>

                  {cfgErrorAuto && (
                    <div className="p-2.5 rounded-xl border border-teal-500/30 bg-teal-50/40 dark:bg-teal-950/20">
                      <span className="font-bold block text-slate-900 dark:text-white">Error Timeout (Min)</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={cfgErrorTimeout}
                        onChange={(e) => setCfgErrorTimeout(Number(e.target.value))}
                        className="w-full mt-1 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Save General Config Button */}
              {canConfigureMachine && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSaveGeneralConfig}
                    disabled={updateGeneralConfigMutation.isPending}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white font-bold rounded-xl shadow transition cursor-pointer disabled:opacity-50"
                  >
                    <Sliders className={`h-4 w-4 ${updateGeneralConfigMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>
                      {updateGeneralConfigMutation.isPending ? 'Saving...' : 'Save General Config'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PAYMENT CONFIG */}
          {activeTab === 'payment' && (
            <div className="space-y-6">
              {/* Header Info Banner */}
              <div className="p-4 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-900 dark:text-teal-300 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <p className="font-bold flex items-center gap-2 text-sm">
                    <CreditCard className="h-4 w-4 text-teal-500" />
                    Payment Configuration (Model 3 — Tag 1005)
                  </p>
                  <p className="text-[11px] mt-0.5 text-slate-600 dark:text-slate-400">
                    CareSago 2.0 single-active payment channel, 4-tier UPI protocol selection (Static Mono/Color vs Dynamic M1/M2), merchant credential linking, and automated refunds.
                  </p>
                </div>
              </div>

              {/* Card 1: Single Payment Channel Selector (Mutually Exclusive) */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-teal-500" />
                      Active Payment Method (Single-Select)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Only one payment option can be active at a time. Activating one automatically disables all other channels.
                    </p>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                    Active: {selectedPaymentChannel}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {/* UPI */}
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentChannel('UPI')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      selectedPaymentChannel === 'UPI'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${selectedPaymentChannel === 'UPI' ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <QrCode className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        selectedPaymentChannel === 'UPI'
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {selectedPaymentChannel === 'UPI' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">UPI Payment</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Static or Dynamic QR on screen/board
                      </span>
                    </div>
                  </button>

                  {/* Coin */}
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentChannel('COIN')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      selectedPaymentChannel === 'COIN'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${selectedPaymentChannel === 'COIN' ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Coins className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        selectedPaymentChannel === 'COIN'
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {selectedPaymentChannel === 'COIN' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Coin Acceptor</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Electronic coin pulse validator
                      </span>
                    </div>
                  </button>

                  {/* Cash */}
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentChannel('CASH')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      selectedPaymentChannel === 'CASH'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${selectedPaymentChannel === 'CASH' ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Banknote className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        selectedPaymentChannel === 'CASH'
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {selectedPaymentChannel === 'CASH' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Cash Validator</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Paper note validator
                      </span>
                    </div>
                  </button>

                  {/* RFID */}
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentChannel('RFID')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      selectedPaymentChannel === 'RFID'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${selectedPaymentChannel === 'RFID' ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Radio className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        selectedPaymentChannel === 'RFID'
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {selectedPaymentChannel === 'RFID' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">RFID / Badge</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Smartcard contactless badge reader
                      </span>
                    </div>
                  </button>

                  {/* Free Vend */}
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentChannel('FREE_VEND')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      selectedPaymentChannel === 'FREE_VEND'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${selectedPaymentChannel === 'FREE_VEND' ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        selectedPaymentChannel === 'FREE_VEND'
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {selectedPaymentChannel === 'FREE_VEND' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Free Vend</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Zero cost testing or promotional vend
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Card 2: Merchant Payment Credentials Selector */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-teal-500" />
                      Merchant Payment Account & Credentials
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Select which user&apos;s verified credentials power Dynamic QR generation, receive UPI settlements, and process automated refunds on dispense failures.
                    </p>
                  </div>
                  {selectedPaymentDetailId && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-bold">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                      Account Linked
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Select Merchant Account (Users with Configured Payment Credentials)
                    </label>
                    <select
                      value={selectedPaymentDetailId}
                      onChange={(e) => setSelectedPaymentDetailId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="">-- Select Merchant Payment Details --</option>
                      {paymentConfigs
                        ?.filter((c) => c.status === 'ACTIVE')
                        ?.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.user?.full_name || c.user?.username || `User #${c.user_id}`} ({c.provider}) — Merchant/VPA: {c.merchant_id}
                          </option>
                        ))}
                    </select>

                    {/* Hint / Warning depending on selection */}
                    {selectedPaymentChannel === 'UPI' && (cfgUpiCategory === 156 || cfgUpiCategory === 157) && !selectedPaymentDetailId && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5 mt-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        Dynamic UPI requires selecting a merchant account before enabling or saving.
                      </p>
                    )}
                    {selectedPaymentChannel === 'UPI' && (cfgUpiCategory === 155 || cfgUpiCategory === 158) && (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-1">
                        <Info className="h-3.5 w-3.5 shrink-0 text-teal-500" />
                        Selected merchant account will be credited and used to execute automated refunds if vend fails.
                      </p>
                    )}
                  </div>

                  {/* Summary of chosen merchant account */}
                  <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between text-xs">
                    {(() => {
                      const selectedConfig = paymentConfigs?.find((c) => c.id === Number(selectedPaymentDetailId));
                      if (!selectedConfig) {
                        return (
                          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-3">
                            <Building2 className="h-6 w-6 stroke-1 mb-1" />
                            <span className="text-[11px]">No merchant account chosen</span>
                          </div>
                        );
                      }
                      return (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 text-[10px]">Merchant / VPA</span>
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate max-w-[150px]">
                              {selectedConfig.merchant_id}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 text-[10px]">Gateway Provider</span>
                            <span className="font-bold text-teal-600 dark:text-teal-400 text-[11px]">
                              {selectedConfig.provider}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 text-[10px]">Environment</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-semibold text-slate-700 dark:text-slate-300">
                              {selectedConfig.environment}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                            <span className="text-slate-400 text-[10px]">Owner</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300 text-[11px]">
                              {selectedConfig.user?.full_name || selectedConfig.user?.username}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Card 3: When UPI is active -> 4 Protocol Options */}
              {selectedPaymentChannel === 'UPI' && (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <QrCode className="h-4 w-4 text-teal-500" />
                      UPI Protocol Mode (Choose 1 of 4 Options)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Select how the machine handles QR payment codes: Static (Fixed QR stored on hardware) or Dynamic (Generated on-demand per vend transaction).
                    </p>
                  </div>

                  {/* Section A: Static UPI (2 Options) */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        Group A: Static UPI (Fixed Pre-Configured QR on Hardware)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Option 1: Static Mono (155) */}
                      <button
                        type="button"
                        onClick={() => handleUpiCategorySelect(155)}
                        className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                          cfgUpiCategory === 155
                            ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white">Static Mono</span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold">
                                Code 155
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">
                              Hex / Byte Array Format (ARRAY)
                            </span>
                          </div>
                          <div className={`h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                            cfgUpiCategory === 155
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {cfgUpiCategory === 155 && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pre-programs static UPI deep link converted to ASCII byte array. Best for 0.96&quot;/1.3&quot; Monochrome OLED displays.
                        </p>
                      </button>

                      {/* Option 2: Static Color Screen (158) */}
                      <button
                        type="button"
                        onClick={() => handleUpiCategorySelect(158)}
                        className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                          cfgUpiCategory === 158
                            ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white">Static Color Screen</span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold">
                                Code 158
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">
                              Direct String Format (STRING)
                            </span>
                          </div>
                          <div className={`h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                            cfgUpiCategory === 158
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {cfgUpiCategory === 158 && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pre-programs static UPI deep link transmitted as a direct raw URL string (<code className="text-[10px]">upi://pay?...</code>). Best for TFT color displays.
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Section B: Dynamic UPI (2 Options) */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        Group B: Dynamic UPI (On-Demand Per-Transaction Server QR)
                      </span>
                      {!selectedPaymentDetailId && (
                        <span className="text-[10px] text-amber-500 font-bold flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Requires merchant account selection above
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Option 3: Dynamic M1 (156) */}
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedPaymentDetailId) {
                            showNotice('Please select a Merchant Payment Account above first.');
                            return;
                          }
                          handleUpiCategorySelect(156);
                        }}
                        className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                          cfgUpiCategory === 156
                            ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                        } ${!selectedPaymentDetailId ? 'opacity-70' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white">Dynamic M1 (Hex/Array)</span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold">
                                Code 156
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">
                              Hex / Byte Array Format (ARRAY)
                            </span>
                          </div>
                          <div className={`h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                            cfgUpiCategory === 156
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {cfgUpiCategory === 156 && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          On price selection, machine requests dynamic QR (<code className="text-[10px]">1501</code>). Server generates unique transaction QR and returns byte array.
                        </p>
                      </button>

                      {/* Option 4: Dynamic M2 (157) */}
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedPaymentDetailId) {
                            showNotice('Please select a Merchant Payment Account above first.');
                            return;
                          }
                          handleUpiCategorySelect(157);
                        }}
                        className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                          cfgUpiCategory === 157
                            ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                        } ${!selectedPaymentDetailId ? 'opacity-70' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white">Dynamic M2 (Color String)</span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold">
                                Code 157
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">
                              Direct String Format (STRING)
                            </span>
                          </div>
                          <div className={`h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                            cfgUpiCategory === 157
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {cfgUpiCategory === 157 && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          On price selection, machine requests dynamic QR (<code className="text-[10px]">1501</code>). Server generates unique transaction QR and returns direct string.
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Card 4: Static QR Configuration & Board Verification (Visible for 155 & 158) */}
              {selectedPaymentChannel === 'UPI' && (cfgUpiCategory === 155 || cfgUpiCategory === 158) && (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <QrCode className="h-4 w-4 text-teal-500" />
                        Static QR Code Deep-Link URL
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Define or auto-generate the fixed UPI payment URL stored on the machine hardware.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAutoFillStaticQr}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-teal-500" />
                        Auto-Fill from Merchant Account
                      </button>

                      {(canManageMqtt || canConfigureMachine) && (
                        <button
                          type="button"
                          onClick={() => updateStaticQrMutation.mutate()}
                          disabled={updateStaticQrMutation.isPending}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${updateStaticQrMutation.isPending ? 'animate-spin' : ''}`} />
                          <span>{updateStaticQrMutation.isPending ? 'Pushing...' : 'Push & Verify to Board'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Static QR String URL (<code className="text-teal-600 dark:text-teal-400">upi://pay?...</code>)
                    </label>
                    <input
                      type="text"
                      value={cfgStaticQrUrl}
                      onChange={(e) => setCfgStaticQrUrl(e.target.value)}
                      placeholder="upi://pay?pa=merchant@upi&pn=MerchantName&cu=INR"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  {/* Telemetry verification view */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400">Hardware Verification</span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          machine.qr_data
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        }`}>
                          {machine.qr_data ? 'Verified & Stored on Machine' : 'Not Yet Synced'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs py-1">
                        <span className="text-slate-400">Transmission Format</span>
                        <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                          {cfgUpiCategory === 158 ? 'Direct String (158)' : 'ASCII Byte Array (155)'}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <span className="text-slate-400 block text-[10px]">Active Board QR Payload:</span>
                      <code className="font-mono text-[10px] text-slate-700 dark:text-slate-300 break-all bg-slate-50 dark:bg-slate-800 p-2 rounded-lg block">
                        {machine.qr_data || cfgStaticQrUrl || 'No QR configured'}
                      </code>
                    </div>
                  </div>
                </div>
              )}

              {/* Card 5: Dynamic UPI Information & Automated Refund Safeguards (Visible for 156 & 157) */}
              {selectedPaymentChannel === 'UPI' && (cfgUpiCategory === 156 || cfgUpiCategory === 157) && (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Activity className="h-4 w-4 text-teal-500" />
                    Dynamic UPI Real-Time Flow & Automated Refund Safeguards
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
                      <span className="font-bold text-slate-900 dark:text-white block text-[11px]">1. Board Request</span>
                      <p className="text-[10px] text-slate-500">Machine issues <code className="text-teal-600">1501</code> request with item price.</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
                      <span className="font-bold text-slate-900 dark:text-white block text-[11px]">2. Dynamic QR</span>
                      <p className="text-[10px] text-slate-500">CareSago creates pending txn with selected merchant credentials.</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
                      <span className="font-bold text-slate-900 dark:text-white block text-[11px]">3. 1510 Dispatch</span>
                      <p className="text-[10px] text-slate-500">Dispatched as {cfgUpiCategory === 157 ? 'String (157)' : 'Hex Array (156)'}.</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 space-y-1">
                      <span className="font-bold text-slate-900 dark:text-white block text-[11px]">4. Auto Refund</span>
                      <p className="text-[10px] text-slate-500">Failed dispense triggers automated refund back to customer source.</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Save Payment Configuration Action Button */}
              {canConfigureMachine && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSavePaymentConfig}
                    disabled={updatePaymentConfigMutation.isPending}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white font-bold rounded-xl shadow transition cursor-pointer disabled:opacity-50"
                  >
                    <CreditCard className={`h-4 w-4 ${updatePaymentConfigMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>
                      {updatePaymentConfigMutation.isPending ? 'Saving...' : 'Save Payment Config'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRODUCT AND SPIRAL */}
          {activeTab === 'springs' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <SpiralIcon className="h-4 w-4 text-teal-500" />
                    Product and Spiral
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Spirals Slot Capacity, Stock fill.
                  </p>
                </div>

                {canRefillInventory && (
                  <button
                    onClick={() => refillAllMutation.mutate()}
                    disabled={refillAllMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refillAllMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>Refill All Spirals to 100%</span>
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-center">Spiral #</th>
                      <th className="py-2.5 px-3">Assigned Product</th>
                      <th className="py-2.5 px-3 text-center">Item No</th>
                      <th className="py-2.5 px-3">Stock Level</th>
                      <th className="py-2.5 px-3">Price (₹)</th>
                      <th className="py-2.5 px-3 text-center">Enabled</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      {(canManageInventory || canRefillInventory) && <th className="py-2.5 px-3 text-center">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {machine.springs?.map((spring) => {
                      const pct = spring.capacity > 0 ? Math.round((spring.current_stock / spring.capacity) * 100) : 0;

                      return (
                        <tr key={spring.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-3 text-center font-bold text-teal-600 dark:text-teal-400">
                            #{spring.spring_number}
                          </td>
                          <td className="py-3 px-3">
                            {spring.product ? (
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-teal-500/10 text-teal-600 flex items-center justify-center font-bold shrink-0">
                                  <Package className="h-3.5 w-3.5" />
                                </div>
                                <div>
                                  <span className="font-bold text-slate-900 dark:text-white block">
                                    {spring.product.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {spring.product.product_code}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">No product assigned</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                            {spring.item_number}
                          </td>
                          <td className="py-3 px-3 w-40">
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {spring.current_stock} / {spring.capacity}
                              </span>
                              <span className="text-slate-400">{pct}%</span>
                            </div>
                            <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${pct < 20 ? 'bg-red-500' : pct < 50 ? 'bg-amber-500' : 'bg-teal-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                            ₹{Number(spring.price).toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                                spring.is_enabled ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'
                              }`}
                            >
                              {spring.is_enabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                spring.status === 'READY'
                                  ? 'bg-emerald-500/10 text-emerald-500'
                                  : spring.status === 'EMPTY'
                                  ? 'bg-amber-500/10 text-amber-500'
                                  : 'bg-red-500/10 text-red-500'
                              }`}
                            >
                              {spring.status === 'READY' ? 'Ready' : spring.status === 'EMPTY' ? 'Empty' : 'Fault'}
                            </span>
                          </td>
                          {(canManageInventory || canRefillInventory) && (
                            <td className="py-3 px-3 text-center">
                              {canManageInventory ? (
                                <button
                                  type="button"
                                  onClick={() => openSpringEditModal(spring)}
                                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-teal-500 hover:text-white text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition cursor-pointer"
                                >
                                  Configure Spiral
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => refillSpringMutation.mutate({ springId: spring.id })}
                                  disabled={refillSpringMutation.isPending}
                                  className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-600 hover:text-white text-emerald-600 dark:text-emerald-400 rounded-lg text-xs font-semibold transition cursor-pointer"
                                >
                                  Refill
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: MACHINE ALARMS AND WARNINGS */}
          {activeTab === 'alarms' && (
            <div className="space-y-6">
              {/* Active Machine Alarms and Warnings */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                    Machine Alarms and Warnings
                  </h4>
                  <Link
                    href="/errors"
                    className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1"
                  >
                    <span>View Alarms - Warnings</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {!machine.errors || machine.errors.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center gap-2 text-xs">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>No active machine warnings reported. Machine is operating normally.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {machine.errors.map((err) => (
                      <div
                        key={err.id}
                        className="p-3.5 rounded-xl border border-red-500/20 bg-red-500/5 flex items-center justify-between"
                      >
                        <div>
                          <span className="font-bold text-red-600 dark:text-red-400 block font-mono">
                            {err.error_code || 'ALARM_FAULT'}
                          </span>
                          <span className="text-slate-500 text-[11px]">{err.error_info}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(err.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Edit Spiral Product & Stock Slot */}
      {editingSpring && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
                <SpiralIcon className="h-5 w-5" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Configure Spiral #{editingSpring.spring_number}
                </h3>
              </div>
              <button
                onClick={() => setEditingSpring(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSpringSave} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                  Assigned Product from Inventory Catalog
                </label>
                <select
                  value={springProductId}
                  onChange={(e) => {
                    const val = e.target.value ? Number(e.target.value) : '';
                    setSpringProductId(val);
                    if (val) {
                      const selectedProd = productsData?.items?.find((p) => p.id === val);
                      if (selectedProd && selectedProd.price) {
                        setSpringPrice(Number(selectedProd.price));
                      }
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- No Product Assigned --</option>
                  {productsData?.items?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.product_code}) - ₹{Number(p.price).toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Item Number Code
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={springItemNumber}
                    onChange={(e) => setSpringItemNumber(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Dispense Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={springPrice}
                    onChange={(e) => setSpringPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Spiral Slot Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={springCapacity}
                    onChange={(e) => setSpringCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Current Stock Fill
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={springCapacity}
                    value={springStock}
                    onChange={(e) => setSpringStock(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold text-teal-600 dark:text-teal-400"
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={springIsEnabled}
                    onChange={(e) => setSpringIsEnabled(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Enable this spiral for customer vending
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingSpring(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateSpringMutation.isPending}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold disabled:opacity-50 transition shadow cursor-pointer"
                >
                  {updateSpringMutation.isPending ? 'Saving...' : 'Save Spiral'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quick Assign Machine to User/Manager */}
      {assignModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Assign Machine to User
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Designate primary operator or merchant for <span className="font-bold text-slate-700 dark:text-slate-300">{machine.machine_name}</span> ({machine.machine_id})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search Box */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, username, email, or employee ID..."
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                  autoFocus
                />
              </div>
            </div>

            {/* Users List */}
            <div className="p-4 overflow-y-auto space-y-2 flex-1 min-h-[220px]">
              {isLoadingUsers ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                  <RefreshCw className="h-5 w-5 animate-spin text-teal-500" />
                  <span>Loading user directory...</span>
                </div>
              ) : (
                (() => {
                  const filtered = (usersData?.items || []).filter((u) => {
                    const q = userSearchTerm.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      (u.full_name || '').toLowerCase().includes(q) ||
                      (u.username || '').toLowerCase().includes(q) ||
                      (u.email || '').toLowerCase().includes(q) ||
                      (u.employee_id || '').toLowerCase().includes(q) ||
                      (u.roles || []).some((r) => r.toLowerCase().includes(q))
                    );
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="py-12 text-center text-slate-400 text-xs">
                        No users match "{userSearchTerm}".
                      </div>
                    );
                  }

                  return filtered.map((u) => {
                    const isSelected = selectedUserId === u.id;
                    const isCurrentlyAssigned = machine.assigned_user_id === u.id;

                    return (
                      <div
                        key={u.id}
                        onClick={() => setSelectedUserId(u.id)}
                        className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-teal-500 bg-teal-500/10 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              isSelected
                                ? 'bg-teal-500 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {(u.full_name || u.username || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {u.full_name || u.username}
                              </span>
                              {isCurrentlyAssigned && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 truncate mt-0.5">
                              <span>@{u.username}</span>
                              {u.email && <span>• {u.email}</span>}
                              {u.employee_id && <span>• ID: {u.employee_id}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex flex-col items-end gap-1">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {u.roles?.[0] || 'USER'}
                            </span>
                          </div>
                          <input
                            type="radio"
                            name="assignedUserRadio"
                            checked={isSelected}
                            onChange={() => setSelectedUserId(u.id)}
                            className="text-teal-600 focus:ring-teal-500 h-4 w-4"
                          />
                        </div>
                      </div>
                    );
                  });
                })()
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-2 flex-wrap">
              <div>
                {machine.assigned_user_id && (
                  <button
                    type="button"
                    onClick={() => assignUserMutation.mutate(null)}
                    disabled={assignUserMutation.isPending}
                    className="text-xs font-bold text-red-500 hover:text-red-600 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Clear Assignment (Unassign)
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => assignUserMutation.mutate(selectedUserId)}
                  disabled={assignUserMutation.isPending || selectedUserId === machine.assigned_user_id}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs disabled:opacity-50 transition shadow cursor-pointer flex items-center gap-1.5"
                >
                  <UserPlus className={`h-3.5 w-3.5 ${assignUserMutation.isPending ? 'animate-spin' : ''}`} />
                  <span>{assignUserMutation.isPending ? 'Saving...' : 'Save Assignment'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Machine Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Decommission Machine"
        message={`Are you sure you want to decommission machine "${machine.machine_name}" (${machine.machine_id})? It will no longer process customer vending orders.`}
        confirmText="Decommission"
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
