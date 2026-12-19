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
  RotateCcw,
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
  Building2,
  Layers,
  Plus,
  Minus,
} from 'lucide-react';
import { SpiralIcon } from '../../../components/common/SpiralIcon';
import { MachineIcon } from '../../../components/common/MachineIcon';
import { SpiralRowActions } from '../../../components/common/SpiralRowActions';
import { AddOwnPaymentModal } from '../../../components/payments/AddOwnPaymentModal';
import { UpiProtocolSelector } from '../../../components/payments/UpiProtocolSelector';
import { PaymentConfigItem } from '../../../types/payment';
import { usePermission } from '../../../hooks/usePermission';
import {
  PERMISSIONS,
  isMachineHeartbeatLive,
  isSpringErrorStatus,
  getSpringErrorLabel,
} from '../../../lib/constants';
import { resolveMediaUrl } from '../../../lib/media';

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
  const canResetSpringError =
    isSuperAdmin || hasPermission(PERMISSIONS.ERROR_RESOLVE) || canManageInventory;
  const canCreateOwnPayment = isSuperAdmin || hasPermission(PERMISSIONS.PAYMENT_CREATE);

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
    const timer = setInterval(() => setCurrentTime(Date.now()), 2000);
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
  const [springLowStock, setSpringLowStock] = useState<number>(2);
  const [springPrice, setSpringPrice] = useState<number>(5);
  const [springItemNumber, setSpringItemNumber] = useState<number>(1);
  const [springIsEnabled, setSpringIsEnabled] = useState<boolean>(true);

  // Create & Delete Spiral Modals
  const [createSpringModalOpen, setCreateSpringModalOpen] = useState<boolean>(false);
  const [newSpringNumber, setNewSpringNumber] = useState<number>(1);
  const [newSpringProductId, setNewSpringProductId] = useState<number | ''>('');
  const [newSpringCapacity, setNewSpringCapacity] = useState<number>(10);
  const [newSpringStock, setNewSpringStock] = useState<number>(10);
  const [newSpringLowStock, setNewSpringLowStock] = useState<number>(2);
  const [newSpringPrice, setNewSpringPrice] = useState<number>(5);
  const [newSpringItemNumber, setNewSpringItemNumber] = useState<number>(1);
  const [newSpringIsEnabled, setNewSpringIsEnabled] = useState<boolean>(true);
  const [deleteSpringTarget, setDeleteSpringTarget] = useState<MachineSpringItem | null>(null);

  // Refill Dialog Modals (Inventory 1509 + INV_ACK)
  const [refillTargetSpring, setRefillTargetSpring] = useState<MachineSpringItem | null>(null);
  const [refillQuantity, setRefillQuantity] = useState<number>(0);
  const [refillAllModalOpen, setRefillAllModalOpen] = useState<boolean>(false);
  const [refillAllStocks, setRefillAllStocks] = useState<Record<number, number>>({});

  // Model 1: Admin & User Status Flags (Tags 1050 & 1051)
  const [cfgAdminFlag, setCfgAdminFlag] = useState<number>(200);
  const [cfgUserFlag, setCfgUserFlag] = useState<number>(200);

  const SPRING_PRESETS = [1, 2, 4, 8, 12, 16, 20, 32, 40];
  const HEARTBEAT_PRESETS = [10, 15, 30, 60, 120, 300];

  // Model 2: General Config Form State (Tag 1032)
  const [cfgProductMode, setCfgProductMode] = useState<'MULTI' | 'SINGLE'>('MULTI');
  const [cfgItemVendSelect, setCfgItemVendSelect] = useState<number>(1);
  const [cfgSpringSupport, setCfgSpringSupport] = useState<number>(4);
  const [isCustomSpringSupport, setIsCustomSpringSupport] = useState<boolean>(false);
  const [cfgQuantityMax, setCfgQuantityMax] = useState<number>(60);
  const [cfgDropSensor, setCfgDropSensor] = useState<boolean>(true);
  const [cfgMotorFeedback, setCfgMotorFeedback] = useState<boolean>(true);
  const [cfgStockVisible, setCfgStockVisible] = useState<boolean>(true);
  const [cfgStockCheck, setCfgStockCheck] = useState<boolean>(true);
  const [cfgErrorAuto, setCfgErrorAuto] = useState<boolean>(true);
  const [cfgErrorTimeout, setCfgErrorTimeout] = useState<number>(1);
  const [cfgHeartbeatTime, setCfgHeartbeatTime] = useState<number>(60);
  const [isCustomHeartbeatTime, setIsCustomHeartbeatTime] = useState<boolean>(false);

  // Model 3: Payment Options State (Tag 1005) - Multi-Select Channels (UPI, Coin, Cash, RFID) + Free Vend
  const [cfgPayUpi, setCfgPayUpi] = useState<boolean>(true);
  const [cfgPayCoin, setCfgPayCoin] = useState<boolean>(false);
  const [cfgPayCash, setCfgPayCash] = useState<boolean>(false);
  const [cfgPayRfid, setCfgPayRfid] = useState<boolean>(false);
  const [cfgPayFreeVend, setCfgPayFreeVend] = useState<boolean>(false);
  const [cfgUpiCategory, setCfgUpiCategory] = useState<number>(155);
  const [cfgQrFormat, setCfgQrFormat] = useState<'STRING' | 'ARRAY'>('ARRAY');
  const [selectedPaymentDetailId, setSelectedPaymentDetailId] = useState<number | ''>('');
  const [cfgStaticQrUrl, setCfgStaticQrUrl] = useState<string>('');
  const [cfgQrCodeId, setCfgQrCodeId] = useState<string>('');
  const [cfgStoreId, setCfgStoreId] = useState<string>('');
  const [isAddPaymentModalOpen, setIsAddPaymentModalOpen] = useState<boolean>(false);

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

  const activePaymentConfigs = (paymentConfigs || []).filter((c) => c.status === 'ACTIVE');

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

      const loadedSpringSupport = cfg.spring_support || machine.springs?.length || 4;
      const loadedHeartbeat = cfg.heartbeat_time ?? 60;
      setCfgProductMode(cfg.product_mode || 'MULTI');
      setCfgItemVendSelect(cfg.item_vend_select || 1);
      setCfgSpringSupport(loadedSpringSupport);
      setIsCustomSpringSupport(!SPRING_PRESETS.includes(loadedSpringSupport));
      setCfgQuantityMax(cfg.quantity_max || 60);
      setCfgDropSensor(cfg.drop_sensor ?? true);
      setCfgMotorFeedback(cfg.motor_feedback ?? cfg.auto_vend ?? true);
      setCfgStockVisible(cfg.stock_visible ?? true);
      setCfgStockCheck(cfg.stock_check ?? true);
      setCfgErrorAuto(cfg.error_auto ?? true);
      setCfgErrorTimeout(cfg.error_timeout ?? 1);
      setCfgHeartbeatTime(loadedHeartbeat);
      setIsCustomHeartbeatTime(!HEARTBEAT_PRESETS.includes(loadedHeartbeat));

      const payOpts = (cfg.payment_options as any) || {};
      const hasAnyFlag = Boolean(
        payOpts.free_vend || payOpts.upi || payOpts.coin || payOpts.cash || payOpts.rfid
      );
      setCfgPayFreeVend(Boolean(payOpts.free_vend));
      setCfgPayUpi(hasAnyFlag ? Boolean(payOpts.upi) && !payOpts.free_vend : true);
      setCfgPayCoin(Boolean(payOpts.coin) && !payOpts.free_vend);
      setCfgPayCash(Boolean(payOpts.cash) && !payOpts.free_vend);
      setCfgPayRfid(Boolean(payOpts.rfid) && !payOpts.free_vend);

      const upiCat = Number(payOpts.upi_category) || 155;
      setCfgUpiCategory(upiCat);
      setCfgQrFormat(upiCat === 157 || upiCat === 158 ? 'STRING' : 'ARRAY');
      setSelectedPaymentDetailId(payOpts.payment_detail_id ? Number(payOpts.payment_detail_id) : '');
      setCfgStaticQrUrl(payOpts.static_qr_url || '');
      setCfgQrCodeId(payOpts.qr_code_id || '');
      setCfgStoreId(payOpts.store_id || '');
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

  // Model 4: Springs Configuration Mutation (Tag 1024 - Single Spiral + ACK gated)
  const createSpringMutation = useMutation({
    mutationFn: (payload: Partial<MachineSpringItem>) => vendingService.createSpring(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      setCreateSpringModalOpen(false);
      showNotice('New spiral created and acknowledged by board.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Board ACK not received. Spiral was not created.');
    },
  });

  const updateSpringMutation = useMutation({
    mutationFn: ({ springId, payload }: { springId: number; payload: Partial<MachineSpringItem> }) =>
      vendingService.updateSpring(springId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      setEditingSpring(null);
      showNotice('Spiral configuration updated after board ACK.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Board ACK not received. Changes were not saved.');
    },
  });

  const deleteSpringMutation = useMutation({
    mutationFn: (springId: number) => vendingService.deleteSpring(springId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      setDeleteSpringTarget(null);
      showNotice('Spiral deleted after board ACK.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Board ACK not received. Spiral was not deleted.');
    },
  });

  const refillAllMutation = useMutation({
    mutationFn: (items: Array<{ spring_id?: number; spring_number?: number; current_stock: number }>) =>
      vendingService.refillAllSprings(id, items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
      setRefillAllModalOpen(false);
      showNotice('All enabled spirals refilled after board Inventory ACK.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Board Inventory ACK not received. Stock was not updated.');
    },
  });

  const refillSpringMutation = useMutation({
    mutationFn: ({ springId, quantity }: { springId: number; quantity?: number }) =>
      vendingService.refillSpring(springId, quantity),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
      setRefillTargetSpring(null);
      showNotice('Spiral refilled after board Inventory ACK.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Board Inventory ACK not received. Stock was not updated.');
    },
  });

  const resetSpringErrorMutation = useMutation({
    mutationFn: (springId: number) => vendingService.resetSpringError(springId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      showNotice(`Spiral #${updated.spring_number} reset command sent (102) and status restored.`);
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Failed to reset spiral error.');
    },
  });

  const resetAllErrorsMutation = useMutation({
    mutationFn: () => vendingService.resetAllSpringErrors(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      showNotice('Reset All command sent (1022: 0). All spirals restored to ready.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Failed to reset all spiral errors.');
    },
  });

  const updateStaticQrMutation = useMutation({
    mutationFn: (staticQrOverride?: string) =>
      vendingService.updateStaticQr(id, {
        static_qr_url:
          (staticQrOverride ?? cfgStaticQrUrl)?.trim() ||
          String((machine?.config?.payment_options as any)?.static_qr_url || '').trim() ||
          undefined,
        qr_code_id: cfgQrCodeId?.trim() || undefined,
        store_id: cfgStoreId?.trim() || undefined,
        upi_category: Number(cfgUpiCategory),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machine', id] });
      showNotice(res?.message || 'Static QR pushed to board (1510) and verified.');
    },
    onError: (err: any) => {
      showNotice(err?.response?.data?.message || 'Not reached machine.');
    },
  });

  const handlePushQrToMachine = () => {
    const targetUrl =
      cfgStaticQrUrl?.trim() ||
      String((machine?.config?.payment_options as any)?.static_qr_url || '').trim();
    if (!targetUrl) {
      showNotice('Please enter Static QR String URL inside Payment Options before generating/pushing QR.');
      return;
    }
    updateStaticQrMutation.mutate(targetUrl);
  };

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
      model_type: 'MODEL_2',
      product_mode: cfgProductMode,
      item_vend_select: Number(cfgItemVendSelect) || 1,
      spring_support: Math.min(60, Math.max(1, Number(cfgSpringSupport) || 4)),
      quantity_max: Number(cfgQuantityMax) || 60,
      drop_sensor: cfgDropSensor,
      motor_feedback: cfgMotorFeedback,
      stock_visible: cfgStockVisible,
      stock_check: cfgStockCheck,
      error_auto: cfgErrorAuto,
      error_timeout: Number(cfgErrorTimeout) || 1,
      heartbeat_time: Math.min(3600, Math.max(5, Number(cfgHeartbeatTime) || 60)),
    });
  };

  const handleUpiCategorySelect = (category: number) => {
    setCfgUpiCategory(category);
    setCfgQrFormat(category === 157 || category === 158 ? 'STRING' : 'ARRAY');
  };

  const togglePaidChannel = (channel: 'UPI' | 'COIN' | 'CASH' | 'RFID') => {
    setCfgPayFreeVend(false);
    if (channel === 'UPI') setCfgPayUpi((v) => !v);
    if (channel === 'COIN') setCfgPayCoin((v) => !v);
    if (channel === 'CASH') setCfgPayCash((v) => !v);
    if (channel === 'RFID') setCfgPayRfid((v) => !v);
  };

  const toggleFreeVendChannel = () => {
    setCfgPayFreeVend((prev) => {
      const next = !prev;
      if (next) {
        setCfgPayUpi(false);
        setCfgPayCoin(false);
        setCfgPayCash(false);
        setCfgPayRfid(false);
      }
      return next;
    });
  };

  const activePaymentNames = [
    ...(cfgPayFreeVend ? ['Free Vend'] : []),
    ...(!cfgPayFreeVend && cfgPayUpi ? ['UPI'] : []),
    ...(!cfgPayFreeVend && cfgPayCoin ? ['Coin'] : []),
    ...(!cfgPayFreeVend && cfgPayCash ? ['Cash'] : []),
    ...(!cfgPayFreeVend && cfgPayRfid ? ['RFID'] : []),
  ];

  const handleSavePaymentConfig = () => {
    if (activePaymentNames.length === 0) {
      showNotice('Please select at least one payment method.');
      return;
    }

    if (!cfgPayFreeVend && cfgPayUpi) {
      const isDynamic = cfgUpiCategory === 156 || cfgUpiCategory === 157;

      if (isDynamic && !selectedPaymentDetailId) {
        showNotice('Please select a Merchant Payment Account before enabling Dynamic UPI.');
        return;
      }
    }

    updatePaymentConfigMutation.mutate({
      model_type: 'MODEL_3',
      payment_options: {
        payment_type: activePaymentNames.join('+'),
        free_vend: cfgPayFreeVend,
        upi: !cfgPayFreeVend && cfgPayUpi,
        upi_category: !cfgPayFreeVend && cfgPayUpi ? Number(cfgUpiCategory) : 155,
        qr_format: (cfgUpiCategory === 157 || cfgUpiCategory === 158) ? 'STRING' : 'ARRAY',
        coin: !cfgPayFreeVend && cfgPayCoin,
        cash: !cfgPayFreeVend && cfgPayCash,
        rfid: !cfgPayFreeVend && cfgPayRfid,
        payment_detail_id: !cfgPayFreeVend && cfgPayUpi && selectedPaymentDetailId ? Number(selectedPaymentDetailId) : null,
        static_qr_url: !cfgPayFreeVend && cfgPayUpi ? (cfgStaticQrUrl.trim() || null) : null,
        qr_code_id: !cfgPayFreeVend && cfgPayUpi ? (cfgQrCodeId.trim() || null) : null,
        store_id: !cfgPayFreeVend && cfgPayUpi ? (cfgStoreId.trim() || null) : null,
      },
    });
  };

  const extractItemNumberFromProduct = (productCode?: string | null, fallback = 1): number => {
    const digits = String(productCode || '').replace(/\D/g, '');
    if (digits) {
      const parsed = parseInt(digits, 10);
      if (!isNaN(parsed) && parsed >= 1) return parsed;
    }
    return fallback >= 1 ? fallback : 1;
  };

  const openSpringEditModal = (spring: MachineSpringItem) => {
    setEditingSpring(spring);
    setSpringProductId(spring.product_id || '');
    setSpringCapacity(spring.capacity || 10);
    setSpringStock(spring.current_stock ?? 0);
    setSpringLowStock(spring.low_stock ?? 2);
    const catalogProd = spring.product_id
      ? productsData?.items?.find((p) => p.id === spring.product_id)
      : undefined;
    const rawPrice = catalogProd?.price ?? spring.product?.price ?? spring.price ?? 0;
    const resolvedPrice = Number(rawPrice);
    setSpringPrice(isNaN(resolvedPrice) ? 0 : resolvedPrice);
    const prodCode = catalogProd?.product_code ?? spring.product?.product_code;
    setSpringItemNumber(
      catalogProd?.item_number ??
        spring.product?.item_number ??
        (prodCode ? extractItemNumberFromProduct(prodCode, spring.spring_number || 1) : spring.item_number || Math.max(1, spring.spring_number))
    );
    setSpringIsEnabled(Boolean(spring.product_id || spring.product) && Boolean(spring.is_enabled));
  };

  const openCreateSpringModal = () => {
    const validSprings = (machine?.springs || []).filter((s) => s.spring_number >= 1);
    const nextNum = Math.max(0, ...validSprings.map((s) => s.spring_number)) + 1;
    const isSingleMode = (machine?.config?.product_mode || cfgProductMode) === 'SINGLE';
    const masterSpring = validSprings.find((s) => s.spring_number === 1);

    setNewSpringNumber(nextNum);
    setNewSpringCapacity(10);
    setNewSpringStock(10);
    setNewSpringLowStock(2);

    if (isSingleMode && masterSpring?.product_id) {
      const catalogProd = productsData?.items?.find((p) => p.id === masterSpring.product_id);
      const rawPrice = catalogProd?.price ?? masterSpring.product?.price ?? masterSpring.price ?? 0;
      const prodCode = catalogProd?.product_code ?? masterSpring.product?.product_code;
      setNewSpringProductId(masterSpring.product_id);
      setNewSpringPrice(isNaN(Number(rawPrice)) ? 0 : Number(rawPrice));
      setNewSpringItemNumber(
        catalogProd?.item_number ??
          masterSpring.product?.item_number ??
          (prodCode ? extractItemNumberFromProduct(prodCode, nextNum) : masterSpring.item_number || nextNum)
      );
      setNewSpringIsEnabled(true);
    } else {
      setNewSpringProductId('');
      setNewSpringPrice(0);
      setNewSpringItemNumber(nextNum);
      setNewSpringIsEnabled(false);
    }
    setCreateSpringModalOpen(true);
  };

  const handleCreateSpringSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createSpringMutation.mutate({
      spring_number: Math.max(1, Number(newSpringNumber)),
      product_id: newSpringProductId ? Number(newSpringProductId) : null,
      capacity: Math.max(1, Number(newSpringCapacity)),
      current_stock: Math.min(Number(newSpringCapacity), Math.max(0, Number(newSpringStock))),
      low_stock: Math.max(0, Number(newSpringLowStock)),
      price: Math.max(0, Number(newSpringPrice)),
      item_number: Math.max(1, Number(newSpringItemNumber)),
      is_enabled: Boolean(newSpringProductId) && newSpringIsEnabled,
    });
  };

  const openSingleRefillModal = (spring: MachineSpringItem) => {
    setRefillTargetSpring(spring);
    setRefillQuantity(spring.current_stock ?? 0);
  };

  const openRefillAllModal = () => {
    const refillable = (machine?.springs || []).filter(
      (s) =>
        s.spring_number >= 1 &&
        s.is_enabled &&
        Boolean(s.product_id || s.product) &&
        (s.current_stock ?? 0) < (s.capacity ?? 0)
    );
    const initialMap: Record<number, number> = {};
    for (const s of refillable) {
      initialMap[s.id] = s.current_stock ?? 0;
    }
    setRefillAllStocks(initialMap);
    setRefillAllModalOpen(true);
  };

  const handleSpringSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpring) return;
    updateSpringMutation.mutate({
      springId: editingSpring.id,
      payload: {
        spring_number: editingSpring.spring_number,
        product_id: springProductId ? Number(springProductId) : null,
        capacity: Math.max(1, Number(springCapacity)),
        low_stock: Math.max(0, Number(springLowStock)),
        price: Math.max(0, Number(springPrice)),
        item_number: Math.max(1, Number(springItemNumber)),
        is_enabled: Boolean(springProductId) && springIsEnabled,
      },
    });
  };

  const isMachineLive = (
    lastHeartbeat?: string | null,
    status?: string,
    heartbeatTimeSeconds?: number | null
  ) => isMachineHeartbeatLive(lastHeartbeat, status, heartbeatTimeSeconds, currentTime);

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

  const isOnline = isMachineLive(
    machine.last_heartbeat,
    machine.status,
    machine.config?.heartbeat_time
  );

  const displayMachineName = machine.machine_name
    ? machine.machine_name.charAt(0).toUpperCase() + machine.machine_name.slice(1)
    : machine.machine_id;

  return (
    <div className="w-full space-y-4 pb-4">
      {/* Breadcrumb Navigation */}
      <PageBreadcrumbs
        items={[
          { label: 'Machines', href: '/machines' },
          { label: displayMachineName },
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
                  src={resolveMediaUrl(machine.image_url)}
                  alt={displayMachineName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <MachineIcon className="h-6 w-6" />
              )}
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-900 ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                }`}
              title={isOnline ? 'Online' : 'Offline'}
            />
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-black text-slate-900 dark:text-white tracking-tight m-0">
                {displayMachineName}
              </h1>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black tracking-wider ${isOnline
                    ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                    : 'text-red-500 bg-red-500/10 border border-red-500/20'
                  }`}
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 flex-wrap">
              <span>Machine ID: <strong className="font-mono text-slate-700 dark:text-slate-300">{machine.machine_id}</strong></span>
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
                className={`flex items-center gap-1 text-xs transition ${canUpdateMachine ? 'hover:text-teal-500 cursor-pointer' : ''
                  }`}
                title={canUpdateMachine ? 'Click to assign or reassign' : undefined}
              >
                <UserIcon className="h-3 w-3 text-slate-400" />
                <span className={machine.assigned_user ? 'font-semibold uppercase text-slate-700 dark:text-slate-300' : 'text-amber-500 uppercase font-bold'}>
                  {machine.assigned_user?.full_name || machine.assigned_user?.username || 'UNASSIGNED'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Action Buttons in Banner */}
        <div className="flex items-center gap-2 flex-wrap">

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
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${activeTab === 'overview'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
          >
            <Activity className="h-4 w-4" />
            <span>Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('general')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${activeTab === 'general'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
          >
            <Sliders className="h-4 w-4" />
            <span>General Config</span>
          </button>

          <button
            onClick={() => setActiveTab('payment')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${activeTab === 'payment'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Payment Config</span>
          </button>

          <button
            onClick={() => setActiveTab('springs')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${activeTab === 'springs'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
          >
            <SpiralIcon className="h-4 w-4" />
            <span>Product & Spirals</span>
          </button>

          <button
            onClick={() => setActiveTab('alarms')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${activeTab === 'alarms'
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
                  <span className="text-[11px] font-bold text-slate-400 tracking-wider">
                    Machine Status
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`h-2.5 w-2.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Heartbeat Received: {machine.last_heartbeat ? new Date(machine.last_heartbeat).toLocaleTimeString() : 'Never'}
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 tracking-wider">
                    Spirals
                  </span>
                  {(() => {
                    const validSprings = (machine.springs || []).filter((s) => s.spring_number >= 1);
                    const enabledCount = validSprings.filter(
                      (s) => s.is_enabled && Boolean(s.product_id || s.product)
                    ).length;
                    const disabledCount = validSprings.length - enabledCount;
                    return (
                      <>
                        <div className="text-base font-black text-slate-900 dark:text-white mt-1">
                          {disabledCount > 0 ? `${enabledCount}/${validSprings.length}` : validSprings.length} Spirals
                        </div>
                        {disabledCount > 0 ? (
                          <span className="text-[10px] text-orange-500 font-semibold mt-1 block">
                            Disable {disabledCount} {disabledCount === 1 ? 'spiral' : 'spirals'}
                          </span>
                        ) : (
                          <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-1 block">
                            All spirals active
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 tracking-wider">
                    Total Stock
                  </span>
                  {(() => {
                    const totalCap = machine.springs?.reduce((acc, s) => acc + (s.capacity || 0), 0) || 0;
                    const currentStock = machine.springs?.reduce((acc, s) => acc + (s.current_stock || 0), 0) || 0;
                    const pct = totalCap > 0 ? Math.round((currentStock / totalCap) * 100) : 0;
                    return (
                      <>
                        <div className="text-base font-black text-slate-900 dark:text-white mt-1">
                          {pct}%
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
                  <span className="text-[11px] font-bold text-slate-400  tracking-wider">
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
                  Machine info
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
                      <span className="text-slate-400">Connectivity</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {machine.connectivity || 'WIFI'}
                      </span>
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
                  className={`grid gap-4 pt-1 ${showBothStatuses ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 max-w-md'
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
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${cfgAdminFlag === 200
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
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${cfgAdminFlag === 200 ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          title={`Toggle ${showBothStatuses ? 'Admin Status' : 'Status'}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${cfgAdminFlag === 200 ? 'translate-x-5' : 'translate-x-0'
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
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${cfgUserFlag === 200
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
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${cfgUserFlag === 200 ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          title={`Toggle ${showBothStatuses ? 'User Status' : 'Status'}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${cfgUserFlag === 200 ? 'translate-x-5' : 'translate-x-0'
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
                    "Spiral, Drop sensor, Product mapping and limit can be configured"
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
                    Unique Item Max (Default / Single)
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

                  {/* Spring Support Select & Custom Edit */}
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Spring Support (Number of Spirals)
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={isCustomSpringSupport ? 'custom' : cfgSpringSupport}
                        onChange={(e) => {
                          if (e.target.value === 'custom') {
                            setIsCustomSpringSupport(true);
                          } else {
                            setIsCustomSpringSupport(false);
                            setCfgSpringSupport(Number(e.target.value));
                          }
                        }}
                        className={`${isCustomSpringSupport ? 'w-1/2' : 'w-full'} px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold`}
                      >
                        <option value={1}>1 Spring</option>
                        <option value={2}>2 Springs</option>
                        <option value={4}>4 Springs</option>
                        <option value={8}>8 Springs</option>
                        <option value={12}>12 Springs</option>
                        <option value={16}>16 Springs</option>
                        <option value={20}>20 Springs</option>
                        <option value={32}>32 Springs</option>
                        <option value={40}>40 Springs</option>
                        <option value="custom">Custom</option>
                      </select>
                      {isCustomSpringSupport && (
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={cfgSpringSupport}
                          onChange={(e) => setCfgSpringSupport(Number(e.target.value))}
                          placeholder="1 - 60"
                          className="w-1/2 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono"
                        />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Select a preset or choose Custom to enter spiral count. Syncs spiral slots on save.
                    </span>
                  </div>

                  {/* Heartbeat Time (Seconds) Select & Custom Edit */}
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Heartbeat Time (Seconds)
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={isCustomHeartbeatTime ? 'custom' : cfgHeartbeatTime}
                        onChange={(e) => {
                          if (e.target.value === 'custom') {
                            setIsCustomHeartbeatTime(true);
                          } else {
                            setIsCustomHeartbeatTime(false);
                            setCfgHeartbeatTime(Number(e.target.value));
                          }
                        }}
                        className={`${isCustomHeartbeatTime ? 'w-1/2' : 'w-full'} px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold`}
                      >
                        <option value={10}>10 sec</option>
                        <option value={15}>15 sec</option>
                        <option value={30}>30 sec</option>
                        <option value={60}>60 sec (Default)</option>
                        <option value={120}>120 sec</option>
                        <option value={300}>300 sec</option>
                        <option value="custom">Custom</option>
                      </select>
                      {isCustomHeartbeatTime && (
                        <input
                          type="number"
                          min={5}
                          max={3600}
                          value={cfgHeartbeatTime}
                          onChange={(e) => setCfgHeartbeatTime(Number(e.target.value))}
                          placeholder="Seconds"
                          className="w-1/2 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono"
                        />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Sent as the last parameter of General Config. Default: 60s.
                    </span>
                  </div>
                </div>

                {/* Sensor & General Options Checkboxes */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgMotorFeedback}
                      onChange={(e) => setCfgMotorFeedback(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Motor Feedback Check</span>
                      <span className="text-[10px] text-slate-400">Verify motor rotation feedback</span>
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
                    Payment Configuration
                  </p>
                  <p className="text-[11px] mt-0.5 text-slate-600 dark:text-slate-400">
                    Enable multiple payment channels simultaneously (UPI, Coin, Cash, RFID) or Free Vend.
                  </p>
                </div>
              </div>

              {/* Card 1: Multi-Select Payment Channels */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-teal-500" />
                      Active Payment Methods (Multi-Select)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Select one or all four payment options simultaneously (UPI, Coin, Cash, RFID). Free Vend overrides paid channels when enabled.
                    </p>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                    Active: {activePaymentNames.length > 0 ? activePaymentNames.join(', ') : 'None Selected'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {/* UPI */}
                  <button
                    type="button"
                    onClick={() => togglePaidChannel('UPI')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${!cfgPayFreeVend && cfgPayUpi
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${!cfgPayFreeVend && cfgPayUpi ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <QrCode className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded border flex items-center justify-center ${!cfgPayFreeVend && cfgPayUpi
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                        }`}>
                        {!cfgPayFreeVend && cfgPayUpi && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">UPI Payment</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Static or Dynamic QR
                      </span>
                    </div>
                  </button>

                  {/* Coin */}
                  <button
                    type="button"
                    onClick={() => togglePaidChannel('COIN')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${!cfgPayFreeVend && cfgPayCoin
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${!cfgPayFreeVend && cfgPayCoin ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Coins className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded border flex items-center justify-center ${!cfgPayFreeVend && cfgPayCoin
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                        }`}>
                        {!cfgPayFreeVend && cfgPayCoin && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Coin Acceptor</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Electronic coin validator
                      </span>
                    </div>
                  </button>

                  {/* Cash */}
                  <button
                    type="button"
                    onClick={() => togglePaidChannel('CASH')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${!cfgPayFreeVend && cfgPayCash
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${!cfgPayFreeVend && cfgPayCash ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Banknote className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded border flex items-center justify-center ${!cfgPayFreeVend && cfgPayCash
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                        }`}>
                        {!cfgPayFreeVend && cfgPayCash && <Check className="h-2.5 w-2.5 stroke-[3]" />}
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
                    onClick={() => togglePaidChannel('RFID')}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${!cfgPayFreeVend && cfgPayRfid
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${!cfgPayFreeVend && cfgPayRfid ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <Radio className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded border flex items-center justify-center ${!cfgPayFreeVend && cfgPayRfid
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                        }`}>
                        {!cfgPayFreeVend && cfgPayRfid && <Check className="h-2.5 w-2.5 stroke-[3]" />}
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
                    onClick={toggleFreeVendChannel}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${cfgPayFreeVend
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-lg ${cfgPayFreeVend ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                      <div className={`h-4 w-4 rounded border flex items-center justify-center ${cfgPayFreeVend
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                        }`}>
                        {cfgPayFreeVend && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </div>
                    </div>
                    <div>
                      <span className="font-bold text-xs block text-slate-900 dark:text-white">Free Vend</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        Zero cost vend
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Card 2: Merchant Payment Credentials Selector (Only required & shown when UPI is selected) */}
              {!cfgPayFreeVend && cfgPayUpi && (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-teal-500" />
                        Merchant Payment Account &amp; Credentials (UPI Only)
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Select verified UPI account credentials for QR generation, receive UPI settlements, and process automated refunds on dispense failures.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedPaymentDetailId && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-bold">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Account Linked</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPaymentDetailId('');
                              if (cfgUpiCategory === 156 || cfgUpiCategory === 157) {
                                handleUpiCategorySelect(cfgUpiCategory === 157 ? 158 : 155);
                              }
                              showNotice('Merchant account removed. Click Save Payment Config to save changes.');
                            }}
                            title="Remove linked merchant account"
                            className="ml-1 rounded p-0.5 text-emerald-700/70 hover:text-red-600 hover:bg-red-500/10 dark:text-emerald-300/70 dark:hover:text-red-400 transition cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      {canCreateOwnPayment && (
                        <button
                          type="button"
                          onClick={() => setIsAddPaymentModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add My Payment Details</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {activePaymentConfigs.length === 0 ? (
                    <div className="p-5 rounded-xl border border-dashed border-amber-400/50 bg-amber-50/50 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                          No Merchant Payment Options Available
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {canCreateOwnPayment
                            ? 'Add your own payment gateway details to automatically assign them to this machine.'
                            : 'Ask your administrator to configure payment gateway details for your account.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2 space-y-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          Select Merchant Account
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedPaymentDetailId}
                            onChange={(e) => {
                              const nextId = e.target.value ? Number(e.target.value) : '';
                              setSelectedPaymentDetailId(nextId);
                              if (nextId && !cfgStoreId.trim()) {
                                const matched = activePaymentConfigs.find((c) => c.id === nextId);
                                if (matched?.store_id) setCfgStoreId(matched.store_id);
                              }
                              if (!nextId && (cfgUpiCategory === 156 || cfgUpiCategory === 157)) {
                                handleUpiCategorySelect(cfgUpiCategory === 157 ? 158 : 155);
                              }
                            }}
                            className="flex-1 min-w-0 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            <option value="">-- Select Merchant Payment Details --</option>
                            {activePaymentConfigs.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.user?.full_name || c.user?.username || `User #${c.user_id}`} ({c.provider}) — Merchant/VPA: {c.merchant_id}
                              </option>
                            ))}
                          </select>
                          {selectedPaymentDetailId && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPaymentDetailId('');
                                if (cfgUpiCategory === 156 || cfgUpiCategory === 157) {
                                  handleUpiCategorySelect(cfgUpiCategory === 157 ? 158 : 155);
                                }
                                showNotice('Merchant account removed. Click Save Payment Config to save changes.');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-xl text-xs font-bold transition cursor-pointer shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>

                        {/* Hint / Warning depending on selection */}
                        {(cfgUpiCategory === 156 || cfgUpiCategory === 157) && !selectedPaymentDetailId && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5 mt-1">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Dynamic UPI requires selecting or adding a merchant account before enabling or saving.
                          </p>
                        )}
                        {(cfgUpiCategory === 155 || cfgUpiCategory === 158) && (
                          <p className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-1">
                            <Info className="h-3.5 w-3.5 shrink-0 text-teal-500" />
                            Selected merchant account will be credited and used to execute automated refunds if vend fails.
                          </p>
                        )}
                      </div>

                      {/* Summary of chosen merchant account */}
                      <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between text-xs">
                        {(() => {
                          const selectedConfig = activePaymentConfigs.find((c) => c.id === Number(selectedPaymentDetailId));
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
                  )}
                </div>
              )}

              {/* Card 3: When UPI is active -> Static / Dynamic Mode + Display Type Options */}
              {!cfgPayFreeVend && cfgPayUpi && (
                <UpiProtocolSelector
                  upiCategory={cfgUpiCategory}
                  onSelectCategory={handleUpiCategorySelect}
                  hasMerchantAccount={Boolean(selectedPaymentDetailId)}
                />
              )}

              {/* Save Payment Configuration Action Button (Sends Configuration Only) */}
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

              {/* Card 4: Static QR Code & Push QR Only (Visible for 155 & 158) */}
              {!cfgPayFreeVend && cfgPayUpi && (cfgUpiCategory === 155 || cfgUpiCategory === 158) && (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <QrCode className="h-4 w-4 text-teal-500" />
                        Static QR Code
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Define or auto-generate the fixed UPI payment URL stored on the machine hardware.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {(canManageMqtt || canConfigureMachine) && (
                        <button
                          type="button"
                          onClick={handlePushQrToMachine}
                          disabled={updateStaticQrMutation.isPending}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${updateStaticQrMutation.isPending ? 'animate-spin' : ''}`} />
                          <span>{updateStaticQrMutation.isPending ? 'Pushing...' : 'Push QR to Machine'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Static QR String URL *
                    </label>
                    <input
                      type="text"
                      value={cfgStaticQrUrl}
                      onChange={(e) => setCfgStaticQrUrl(e.target.value)}
                      placeholder="upi://pay?pa=merchant@upi&pn=MerchantName&cu=INR"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                        QR Code ID *
                      </label>
                      <input
                        type="text"
                        value={cfgQrCodeId}
                        onChange={(e) => setCfgQrCodeId(e.target.value)}
                        placeholder="e.g. QRCODE123456"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                        Store ID *
                      </label>
                      <input
                        type="text"
                        value={cfgStoreId}
                        onChange={(e) => setCfgStoreId(e.target.value)}
                        placeholder="e.g. STORE_001"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                  </div>

                  {/* Telemetry verification view */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs py-1 border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Hardware Verification</span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${machine.qr_data
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        }`}>
                        {machine.qr_data ? 'Verified & Stored on Machine' : 'Not Yet Synced'}
                      </span>
                    </div>

                    <div className="text-xs space-y-1">
                      <span className="text-slate-400 block text-[10px]">Active Board QR Payload (payment_options.static_qr_url):</span>
                      <code className="font-mono text-[10px] text-slate-700 dark:text-slate-300 break-all bg-slate-50 dark:bg-slate-800 p-2 rounded-lg block">
                        {String((machine.config?.payment_options as any)?.static_qr_url || cfgStaticQrUrl || 'No QR configured')}
                      </code>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRODUCT AND SPIRAL */}
          {activeTab === 'springs' && (() => {
            const isSingleMode = (machine.config?.product_mode || cfgProductMode) === 'SINGLE';
            const validSpringsList = (machine.springs || []).filter((s) => s.spring_number >= 1);
            const masterSpiral = validSpringsList.find((s) => s.spring_number === 1);
            const singleModeHasProduct = Boolean(masterSpiral?.product_id || masterSpiral?.product);
            const errorSprings = validSpringsList.filter((s) => isSpringErrorStatus(s.status));

            return (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <SpiralIcon className="h-4 w-4 text-teal-500" />
                    <span>Product and Spiral</span>
                    {isSingleMode && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                        Single Product Mode
                      </span>
                    )}
                    {errorSprings.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                        {errorSprings.length} Spiral {errorSprings.length === 1 ? 'Error' : 'Errors'}
                      </span>
                    )}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isSingleMode
                      ? singleModeHasProduct
                        ? 'Product synced across all spirals from Spiral #1. Only Spiral #1 can change the product.'
                        : 'Configure the product on Spiral #1 first; once selected it will automatically apply to all spirals.'
                      : 'Product to spiral mapping, Enable and Disable the spiral based necessity, Stock update and Refilling at single and Set low-stock warnings.'}
                  </p>
                </div>

                {isOnline && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {canResetSpringError && errorSprings.length > 1 && (
                      <button
                        type="button"
                        onClick={() => resetAllErrorsMutation.mutate()}
                        disabled={resetAllErrorsMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                      >
                        <RotateCcw className={`h-3.5 w-3.5 ${resetAllErrorsMutation.isPending ? 'animate-spin' : ''}`} />
                        <span>{resetAllErrorsMutation.isPending ? 'Resetting...' : 'Reset All'}</span>
                      </button>
                    )}
                    {canManageInventory && (
                      <button
                        type="button"
                        onClick={openCreateSpringModal}
                        disabled={createSpringMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Spiral</span>
                      </button>
                    )}

                    {canRefillInventory &&
                      (machine.springs || []).some(
                        (s) =>
                          s.spring_number >= 1 &&
                          s.is_enabled &&
                          Boolean(s.product_id || s.product) &&
                          (s.current_stock ?? 0) < (s.capacity ?? 0)
                      ) && (
                      <button
                        type="button"
                        onClick={openRefillAllModal}
                        disabled={refillAllMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${refillAllMutation.isPending ? 'animate-spin' : ''}`} />
                        <span>
                          {refillAllMutation.isPending ? 'Waiting for Board ACK...' : 'Refill All'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!isOnline && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center gap-2.5 text-xs font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>
                    To edit, machine to be connected. Please switch on  and provide connectivity.
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-center">Spiral No</th>
                      <th className="py-2.5 px-3">Mapped Product</th>
                      <th className="py-2.5 px-3 text-center">Item No</th>
                      <th className="py-2.5 px-3">Stock Level</th>
                      <th className="py-2.5 px-3 text-center">Low Stock</th>
                      <th className="py-2.5 px-3">Price (₹)</th>
                      <th className="py-2.5 px-3 text-center">Enabled</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      {isOnline && (canManageInventory || canRefillInventory || canResetSpringError) && (
                        <th className="py-2.5 px-3 text-center">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {validSpringsList.map((spring) => {
                      const pct = spring.capacity > 0 ? Math.min(100, Math.round((spring.current_stock / spring.capacity) * 100)) : 0;
                      const lowThreshold = spring.low_stock ?? 2;
                      const isLowStock = spring.current_stock <= lowThreshold;
                      const isConfiguredEnabled = Boolean(
                        spring.is_enabled && (spring.product_id || spring.product)
                      );
                      const hasSpringError = isSpringErrorStatus(spring.status);
                      const canShowConfigureForSpiral =
                        canManageInventory &&
                        (!isSingleMode || spring.spring_number === 1 || singleModeHasProduct);
                      const canDeleteSpiral =
                        canManageInventory && (!isSingleMode || spring.spring_number > 1);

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
                          <td className="py-3 px-3 w-44">
                            <div className="flex items-center justify-between text-[11px] mb-1 gap-1.5">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {spring.current_stock} / {spring.capacity}
                              </span>
                              <div className="flex items-center gap-1">
                                {isLowStock && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 text-[9px] font-black uppercase">
                                    Low
                                  </span>
                                )}
                                <span className="text-slate-400">{pct}%</span>
                              </div>
                            </div>
                            <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${isLowStock || pct < 20 ? 'bg-red-500' : pct < 50 ? 'bg-amber-500' : 'bg-teal-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-amber-600 dark:text-amber-400">
                            &le; {lowThreshold}
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                            {(
                              spring.product?.price !== undefined && spring.product?.price !== null
                                ? Number(spring.product.price)
                                : Number(spring.price ?? 0)
                            ).toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${isConfiguredEnabled ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'
                                }`}
                            >
                              {isConfiguredEnabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                hasSpringError
                                  ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                                  : !isConfiguredEnabled
                                    ? 'bg-orange-500/10 text-orange-500'
                                    : spring.current_stock === 0
                                      ? 'bg-amber-500/10 text-amber-500'
                                      : isLowStock
                                        ? 'bg-amber-500/10 text-amber-500'
                                        : spring.status === 'READY'
                                          ? 'bg-emerald-500/10 text-emerald-500'
                                          : 'bg-red-500/10 text-red-500'
                                }`}
                            >
                              {hasSpringError
                                ? getSpringErrorLabel(spring.status)
                                : !isConfiguredEnabled
                                  ? 'Disabled'
                                  : spring.current_stock === 0
                                    ? 'Empty'
                                    : isLowStock
                                      ? 'Low Stock'
                                      : spring.status === 'READY'
                                        ? 'Ready'
                                        : 'Fault'}
                            </span>
                          </td>
                          {isOnline && (canManageInventory || canRefillInventory || canResetSpringError) && (
                            <td className="py-3 px-3 text-center">
                              <SpiralRowActions
                                springNumber={spring.spring_number}
                                hasError={hasSpringError}
                                isEnabledAndConfigured={isConfiguredEnabled}
                                canReset={canResetSpringError}
                                canRefill={
                                  canRefillInventory &&
                                  (spring.current_stock ?? 0) < (spring.capacity ?? 0)
                                }
                                canConfigure={canShowConfigureForSpiral}
                                canDelete={canDeleteSpiral}
                                isResetting={resetSpringErrorMutation.isPending}
                                isRefilling={refillSpringMutation.isPending}
                                isDeleting={deleteSpringMutation.isPending}
                                onReset={() => resetSpringErrorMutation.mutate(spring.id)}
                                onRefill={() => openSingleRefillModal(spring)}
                                onConfigure={() => openSpringEditModal(spring)}
                                onDelete={() => setDeleteSpringTarget(spring)}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            );
          })()}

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
      {editingSpring && (() => {
        const isSingleMode = (machine.config?.product_mode || cfgProductMode) === 'SINGLE';
        const isProductReadOnlyInSingleMode = isSingleMode && editingSpring.spring_number > 1;
        return (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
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
                <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5">
                  Assigned Product {isProductReadOnlyInSingleMode ? '(Synced from Spiral #1)' : isSingleMode ? '(Applies to all spirals)' : ''}
                </label>
                <select
                  value={springProductId}
                  disabled={isProductReadOnlyInSingleMode}
                  onChange={(e) => {
                    if (isProductReadOnlyInSingleMode) return;
                    const val = e.target.value ? Number(e.target.value) : '';
                    setSpringProductId(val);
                    if (val) {
                      const selectedProd = productsData?.items?.find((p) => p.id === val);
                      if (selectedProd) {
                        if (selectedProd.price !== undefined && selectedProd.price !== null) {
                          setSpringPrice(Number(selectedProd.price));
                        }
                        setSpringItemNumber(
                          selectedProd.item_number ??
                            extractItemNumberFromProduct(selectedProd.product_code, editingSpring.spring_number)
                        );
                      }
                      if (!springProductId) {
                        setSpringIsEnabled(true);
                      }
                    } else {
                      setSpringIsEnabled(false);
                      setSpringPrice(0);
                      setSpringItemNumber(editingSpring.spring_number);
                    }
                  }}
                  className={`w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl ${
                    isProductReadOnlyInSingleMode
                      ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold cursor-not-allowed'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500'
                  }`}
                >
                  <option value="">-- No Product Assigned --</option>
                  {productsData?.items?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.product_code}) - ₹{Number(p.price).toFixed(2)}
                    </option>
                  ))}
                </select>
                {isProductReadOnlyInSingleMode && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Single Product Mode: Product can only be added or changed on Spiral #1.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Item Number
                  </label>
                  <input
                    type="number"
                    value={springItemNumber}
                    readOnly
                    disabled
                    className="w-full h-10 px-3 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-bold cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    value={springPrice}
                    readOnly
                    disabled
                    className="w-full h-10 px-3 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 font-mono font-bold cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Stock Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={springCapacity}
                    onChange={(e) => setSpringCapacity(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Low Stock Alert
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={springCapacity}
                    value={springLowStock}
                    onChange={(e) => setSpringLowStock(Math.max(0, Number(e.target.value)))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-bold text-amber-600 dark:text-amber-400"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-1">
                <label className={`flex items-center gap-2 ${springProductId ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                  <input
                    type="checkbox"
                    checked={Boolean(springProductId) && springIsEnabled}
                    disabled={!springProductId}
                    onChange={(e) => setSpringIsEnabled(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Enable this spiral for customer vending
                  </span>
                </label>
                {!springProductId && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Assign a product above before enabling this spiral.
                  </p>
                )}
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
                  {updateSpringMutation.isPending ? 'Waiting for Board ACK...' : 'Save Spiral'}
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Modal: Create New Spiral (Starts >= 1, ACK-gated single JSON) */}
      {createSpringModalOpen && (() => {
        const isSingleMode = (machine.config?.product_mode || cfgProductMode) === 'SINGLE';
        return (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
                <SpiralIcon className="h-5 w-5" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Add New Spiral
                </h3>
              </div>
              <button
                onClick={() => setCreateSpringModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSpringSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Spiral Number (# &ge; 1)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={newSpringNumber}
                    onChange={(e) => setNewSpringNumber(Math.max(1, Number(e.target.value)))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Assigned Product {isSingleMode ? '(From Spiral #1)' : ''}
                  </label>
                  <select
                    value={newSpringProductId}
                    disabled={isSingleMode}
                    onChange={(e) => {
                      if (isSingleMode) return;
                      const val = e.target.value ? Number(e.target.value) : '';
                      setNewSpringProductId(val);
                      if (val) {
                        const selectedProd = productsData?.items?.find((p) => p.id === val);
                        if (selectedProd) {
                          if (selectedProd.price !== undefined && selectedProd.price !== null) {
                            setNewSpringPrice(Number(selectedProd.price));
                          }
                          setNewSpringItemNumber(
                            selectedProd.item_number ??
                              extractItemNumberFromProduct(selectedProd.product_code, newSpringNumber)
                          );
                        }
                        if (!newSpringProductId) {
                          setNewSpringIsEnabled(true);
                        }
                      } else {
                        setNewSpringIsEnabled(false);
                        setNewSpringPrice(0);
                        setNewSpringItemNumber(newSpringNumber);
                      }
                    }}
                    className={`w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl ${
                      isSingleMode
                        ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500'
                    }`}
                  >
                    <option value="">
                      {isSingleMode ? '-- Configure Product on Spiral #1 First --' : '-- No Product Assigned --'}
                    </option>
                    {productsData?.items?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.product_code}) - ₹{Number(p.price).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Item Number {newSpringProductId ? '(From Product)' : ''}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newSpringItemNumber}
                    readOnly={Boolean(newSpringProductId)}
                    disabled={Boolean(newSpringProductId)}
                    onChange={(e) => setNewSpringItemNumber(Math.max(1, Number(e.target.value)))}
                    className={`w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl font-bold ${
                      newSpringProductId
                        ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Dispense Price ₹ {newSpringProductId ? '(From Product)' : ''}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={newSpringPrice}
                    readOnly={Boolean(newSpringProductId)}
                    disabled={Boolean(newSpringProductId)}
                    onChange={(e) => setNewSpringPrice(Number(e.target.value))}
                    className={`w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold ${
                      newSpringProductId
                        ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newSpringCapacity}
                    onChange={(e) => setNewSpringCapacity(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={newSpringCapacity}
                    value={newSpringStock}
                    onChange={(e) => setNewSpringStock(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold text-teal-600 dark:text-teal-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                    Low Stock Alert
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={newSpringCapacity}
                    value={newSpringLowStock}
                    onChange={(e) => setNewSpringLowStock(Math.max(0, Number(e.target.value)))}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-bold text-amber-600 dark:text-amber-400"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-1">
                <label className={`flex items-center gap-2 ${newSpringProductId ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                  <input
                    type="checkbox"
                    checked={Boolean(newSpringProductId) && newSpringIsEnabled}
                    disabled={!newSpringProductId}
                    onChange={(e) => setNewSpringIsEnabled(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Enable this spiral for customer vending
                  </span>
                </label>
                {!newSpringProductId && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Assign a product above before enabling this spiral.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateSpringModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSpringMutation.isPending}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold disabled:opacity-50 transition shadow cursor-pointer"
                >
                  {createSpringMutation.isPending ? 'Waiting for Board ACK...' : 'Create Spiral'}
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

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
                        className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${isSelected
                            ? 'border-teal-500 bg-teal-500/10 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${isSelected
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

      {/* Modal: Single Spiral Refill Dialog (Inventory 1509 + INV_ACK) */}
      {refillTargetSpring && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <RefreshCw className="h-5 w-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Refill Spiral #{refillTargetSpring.spring_number}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {refillTargetSpring.product?.name || 'Unassigned Product'} • Max Capacity: {refillTargetSpring.capacity}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRefillTargetSpring(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span>Current Stock: <strong className="text-slate-800 dark:text-slate-200">{refillTargetSpring.current_stock} / {refillTargetSpring.capacity}</strong></span>
                <button
                  type="button"
                  onClick={() => setRefillQuantity(refillTargetSpring.capacity)}
                  className="text-teal-600 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                >
                  Set Max ({refillTargetSpring.capacity})
                </button>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Set Stock Quantity
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRefillQuantity((q) => Math.max(0, q - 1))}
                    disabled={refillQuantity <= 0}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={refillTargetSpring.capacity}
                    value={refillQuantity}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!isNaN(val)) {
                        setRefillQuantity(Math.min(refillTargetSpring.capacity, Math.max(0, Math.round(val))));
                      }
                    }}
                    className="flex-1 text-center px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-black font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setRefillQuantity((q) => Math.min(refillTargetSpring.capacity, q + 1))}
                    disabled={refillQuantity >= refillTargetSpring.capacity}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setRefillTargetSpring(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refillSpringMutation.isPending}
                onClick={() =>
                  refillSpringMutation.mutate({
                    springId: refillTargetSpring.id,
                    quantity: refillQuantity,
                  })
                }
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold disabled:opacity-50 transition shadow cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refillSpringMutation.isPending ? 'animate-spin' : ''}`} />
                <span>{refillSpringMutation.isPending ? 'Waiting for Board ACK...' : 'Refill'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Refill All Spirals Dialog (Inventory 1509 + INV_ACK) */}
      {refillAllModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                <RefreshCw className="h-5 w-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Refill All Enabled Spirals
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRefillAllModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-semibold">
                Spirals Needing Refill:{' '}
                {
                  (machine.springs || []).filter(
                    (s) =>
                      s.spring_number >= 1 &&
                      s.is_enabled &&
                      Boolean(s.product_id || s.product) &&
                      (s.current_stock ?? 0) < (s.capacity ?? 0)
                  ).length
                }
              </span>
              <button
                type="button"
                onClick={() => {
                  const next: Record<number, number> = {};
                  for (const s of (machine.springs || []).filter(
                    (sp) =>
                      sp.spring_number >= 1 &&
                      sp.is_enabled &&
                      Boolean(sp.product_id || sp.product) &&
                      (sp.current_stock ?? 0) < (sp.capacity ?? 0)
                  )) {
                    next[s.id] = s.capacity || 10;
                  }
                  setRefillAllStocks(next);
                }}
                className="text-teal-600 dark:text-teal-400 font-bold hover:underline cursor-pointer"
              >
                Set All to Max Capacity
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {(machine.springs || [])
                .filter(
                  (s) =>
                    s.spring_number >= 1 &&
                    s.is_enabled &&
                    Boolean(s.product_id || s.product) &&
                    (s.current_stock ?? 0) < (s.capacity ?? 0)
                )
                .map((s) => {
                  const val = refillAllStocks[s.id] ?? s.current_stock ?? 0;
                  return (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span className="text-teal-600 dark:text-teal-400 font-mono">#{s.spring_number}</span>
                          <span className="truncate">{s.product?.name || 'Unassigned Product'}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          Current: {s.current_stock} / Max: {s.capacity}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setRefillAllStocks((prev) => ({
                              ...prev,
                              [s.id]: Math.max(0, (prev[s.id] ?? s.current_stock ?? 0) - 1),
                            }))
                          }
                          disabled={val <= 0}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={s.capacity}
                          value={val}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            if (!isNaN(nextVal)) {
                              setRefillAllStocks((prev) => ({
                                ...prev,
                                [s.id]: Math.min(s.capacity, Math.max(0, Math.round(nextVal))),
                              }));
                            }
                          }}
                          className="w-16 text-center px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRefillAllStocks((prev) => ({
                              ...prev,
                              [s.id]: Math.min(s.capacity, (prev[s.id] ?? s.current_stock ?? 0) + 1),
                            }))
                          }
                          disabled={val >= s.capacity}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setRefillAllModalOpen(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refillAllMutation.isPending}
                onClick={() => {
                  const items = (machine.springs || [])
                    .filter(
                      (s) =>
                        s.spring_number >= 1 &&
                        s.is_enabled &&
                        Boolean(s.product_id || s.product) &&
                        (s.current_stock ?? 0) < (s.capacity ?? 0)
                    )
                    .map((s) => ({
                      spring_id: s.id,
                      spring_number: s.spring_number,
                      current_stock: refillAllStocks[s.id] ?? s.current_stock ?? 0,
                    }));
                  refillAllMutation.mutate(items);
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold disabled:opacity-50 transition shadow cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refillAllMutation.isPending ? 'animate-spin' : ''}`} />
                <span>{refillAllMutation.isPending ? 'Waiting for Board ACK...' : 'Refill All'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Spiral Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteSpringTarget)}
        title={`Delete Spiral #${deleteSpringTarget?.spring_number ?? ''}`}
        message={`Are you sure you want to delete Spiral #${deleteSpringTarget?.spring_number ?? ''}? A single-spiral disable command will be sent to the board and removed only after board ACK.`}
        confirmText={deleteSpringMutation.isPending ? 'Waiting ACK...' : 'Delete Spiral'}
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteSpringMutation.isPending}
        onConfirm={() => {
          if (deleteSpringTarget) {
            deleteSpringMutation.mutate(deleteSpringTarget.id);
          }
        }}
        onCancel={() => setDeleteSpringTarget(null)}
      />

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

      {/* Add Current User Payment Details Modal */}
      <AddOwnPaymentModal
        isOpen={isAddPaymentModalOpen}
        onClose={() => setIsAddPaymentModalOpen(false)}
        currentUser={currentUser}
        onCreated={(createdConfig) => {
          queryClient.setQueryData<PaymentConfigItem[]>(['payment-configs-machine', id], (prev = []) => [
            createdConfig,
            ...prev.filter((item) => item.id !== createdConfig.id),
          ]);
          queryClient.invalidateQueries({ queryKey: ['payment-configs-machine', id] });
          queryClient.invalidateQueries({ queryKey: ['payment-configs'] });
          setSelectedPaymentDetailId(createdConfig.id);
          if (createdConfig.store_id && !cfgStoreId.trim()) {
            setCfgStoreId(createdConfig.store_id);
          }
          showNotice('Payment details added and selected for this machine.');
        }}
      />
    </div>
  );
}
