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
  Layers,
  User as UserIcon,
  UserPlus,
  Search,
  RefreshCw,
  Edit,
  Send,
  Trash2,
  Activity,
  CreditCard,
  ShieldAlert,
  ExternalLink,
  Package,
  X,
} from 'lucide-react';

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

  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';
  const isOem = currentUser?.roles?.includes('OEM');
  const isManager = currentUser?.roles?.includes('MANAGER');
  const canManageMachines = isSuperAdmin || isOem || isManager;

  const initialTab = (searchParams.get('tab') as 'overview' | 'config' | 'springs' | 'alarms') || 'overview';
  const [activeTab, setActiveTab] = useState<'overview' | 'config' | 'springs' | 'alarms'>(initialTab);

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

  // Config Form State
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
  const [cfgFreeVend, setCfgFreeVend] = useState<boolean>(false);
  const [cfgUpi, setCfgUpi] = useState<boolean>(true);
  const [cfgUpiCategory, setCfgUpiCategory] = useState<number>(155);
  const [cfgQrFormat, setCfgQrFormat] = useState<'STRING' | 'ARRAY'>('ARRAY');
  const [cfgCoin, setCfgCoin] = useState<boolean>(false);
  const [cfgCash, setCfgCash] = useState<boolean>(false);
  const [cfgRfid, setCfgRfid] = useState<boolean>(false);

  // Fetch Single Machine Details
  const { data: machine, isLoading, isError, refetch } = useQuery({
    queryKey: ['machine-details', id],
    queryFn: () => vendingService.getMachineById(id),
    enabled: !!id && !isNaN(id),
  });

  // Fetch Products Catalog for Spring Assignment
  const { data: productsData } = useQuery({
    queryKey: ['products-catalog-list'],
    queryFn: () => vendingService.listProducts({ limit: 100, status: 'ACTIVE' }),
  });

  // Fetch Subordinate Users / Managers for Machine Assignment
  const { data: usersData, isLoading: isLoadingUsers } = useQuery({
    queryKey: ['assignable-users-list'],
    queryFn: () => userService.listUsers({ limit: 100 }),
    enabled: canManageMachines,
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

      const payOpts = cfg.payment_options || {};
      setCfgFreeVend(payOpts.free_vend ?? false);
      setCfgUpi(payOpts.upi ?? true);
      setCfgUpiCategory(payOpts.upi_category || 155);
      setCfgQrFormat(payOpts.qr_format || 'ARRAY');
      setCfgCoin(payOpts.coin ?? false);
      setCfgCash(payOpts.cash ?? false);
      setCfgRfid(payOpts.rfid ?? false);
    }
  }, [machine]);

  // Mutations
  const updateConfigMutation = useMutation({
    mutationFn: (payload: any) => vendingService.updateMachineConfig(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      showNotice('CareSago 2.0 configuration saved & broadcasted over MQTT (Tags 1032 & 1005).');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to save configuration.');
    },
  });

  const updateSpringMutation = useMutation({
    mutationFn: ({ springId, payload }: { springId: number; payload: Partial<MachineSpringItem> }) =>
      vendingService.updateSpring(springId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      setEditingSpring(null);
      showNotice('Coil product assignment & inventory updated and synced via MQTT (Topic 1024).');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to update spring coil.');
    },
  });

  const refillAllMutation = useMutation({
    mutationFn: () => vendingService.refillAllSprings(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      showNotice('All spring coils refilled to 100% capacity and broadcasted to machine.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to refill coils.');
    },
  });

  const syncConfigMutation = useMutation({
    mutationFn: () => vendingService.syncMachineConfig(id),
    onSuccess: () => {
      showNotice('Remote hardware configuration pushed to machine over MQTT (Topic 1024/1032).');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Configuration sync failed.');
    },
  });

  const updateStaticQrMutation = useMutation({
    mutationFn: () => vendingService.updateStaticQr(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['machine', id] });
      showNotice(`Static QR code synced to machine and verified in database! (${res.qr_url || 'Active'})`);
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to sync static QR to machine.');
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

  const handleSaveConfig = () => {
    updateConfigMutation.mutate({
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
      payment_options: {
        free_vend: cfgFreeVend,
        upi: cfgUpi,
        upi_category: Number(cfgUpiCategory) || 155,
        qr_format: cfgQrFormat,
        coin: cfgCoin,
        cash: cfgCash,
        rfid: cfgRfid,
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
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  isOnline
                    ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                    : 'text-red-500 bg-red-500/10 border border-red-500/20'
                }`}
              >
                {isOnline ? 'ONLINE' : 'OFFLINE'}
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
                onClick={() => canManageMachines && setAssignModalOpen(true)}
                className={`flex items-center gap-1 text-xs transition ${
                  canManageMachines ? 'hover:text-teal-500 cursor-pointer' : ''
                }`}
                title={canManageMachines ? 'Click to assign or reassign user' : undefined}
              >
                <UserIcon className="h-3 w-3 text-slate-400" />
                <span className={machine.assigned_user ? 'font-semibold text-slate-700 dark:text-slate-300' : 'text-amber-500 font-bold underline decoration-dashed'}>
                  {machine.assigned_user?.full_name || machine.assigned_user?.username || 'Unassigned (Assign User)'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Action Buttons in Banner */}
        <div className="flex items-center gap-2 flex-wrap">
          {canManageMachines && (
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer border border-emerald-500/20"
              title="Assign this machine to a manager, operator, or user"
            >
              <UserPlus className="h-3.5 w-3.5 text-emerald-500" />
              <span>{machine.assigned_user ? 'Change User' : 'Assign User'}</span>
            </button>
          )}

          <button
            onClick={() => syncConfigMutation.mutate()}
            disabled={syncConfigMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-teal-600 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
            title="Push 1024 & 1032 remote config over MQTT"
          >
            <Sliders className={`h-3.5 w-3.5 ${syncConfigMutation.isPending ? 'animate-spin' : ''}`} />
            <span>Push to MQTT</span>
          </button>

          <button
            onClick={() => updateStaticQrMutation.mutate()}
            disabled={updateStaticQrMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50 border border-teal-500/20"
            title="Push Static QR code to machine and verify in database"
          >
            <QrCode className={`h-3.5 w-3.5 ${updateStaticQrMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{updateStaticQrMutation.isPending ? 'Syncing QR...' : 'Update Static QR'}</span>
          </button>

          {canManageMachines && (
            <Link
              href={`/machines/${id}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Edit Machine</span>
            </Link>
          )}

          {canManageMachines && (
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
            <span>Overview & Live Status</span>
          </button>

          <button
            onClick={() => setActiveTab('config')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'config'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span>CareSago 2.0 Hardware Config</span>
          </button>

          <button
            onClick={() => setActiveTab('springs')}
            className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
              activeTab === 'springs'
                ? 'border-teal-500 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Springs & Product Coils</span>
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
            <span>Hardware Alarms & Faults</span>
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
                    Hardware Status
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`h-2.5 w-2.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      {isOnline ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Last ping: {machine.last_heartbeat ? new Date(machine.last_heartbeat).toLocaleTimeString() : 'Never'}
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Product Coils
                  </span>
                  <div className="text-base font-black text-slate-900 dark:text-white mt-1">
                    {machine.springs?.length || 0} Springs
                  </div>
                  <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-1 block">
                    Mode: {machine.config?.product_mode || 'MULTI'}
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Stock Capacity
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
                    Active Alarms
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
                    <span>View Alarms</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Machine Specs Card */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Hardware & Deployment Specifications
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Machine Hardware ID</span>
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
                      <span className="text-slate-400">Ownership Model</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                        {machine.model_type || 'rental'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Assigned Manager / User</span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-teal-600 dark:text-teal-400">
                          {machine.assigned_user?.full_name || machine.assigned_user?.username || 'Unassigned'}
                        </span>
                        {canManageMachines && (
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
                      <span className="text-slate-400">Deployment Location</span>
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

              {/* Payment & Static QR Verification Card */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-teal-500" />
                    <span>Payment & Static QR Telemetry Verification</span>
                  </h4>
                  <button
                    onClick={() => updateStaticQrMutation.mutate()}
                    disabled={updateStaticQrMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${updateStaticQrMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>Verify & Sync to Hardware</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Payment Channel</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {machine.config?.payment_options?.upi !== false ? 'UPI Enabled' : 'Cash / Coin'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">UPI Mode</span>
                      <span className="font-semibold text-teal-600 dark:text-teal-400">
                        {machine.config?.payment_options?.upi_category === 155
                          ? 'Static QR'
                          : machine.config?.payment_options?.upi_category === 156
                          ? 'Dynamic M1'
                          : machine.config?.payment_options?.upi_category === 157
                          ? 'Dynamic M2'
                          : 'Standard UPI'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Hardware Static QR Status</span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        machine.qr_data
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                      }`}>
                        {machine.qr_data ? 'Verified & Stored on Machine' : 'Not Yet Synced'}
                      </span>
                    </div>
                    {machine.qr_data && (
                      <div className="py-1">
                        <span className="text-slate-400 block text-[10px]">Verified UPI Link:</span>
                        <code className="font-mono text-[10px] text-slate-700 dark:text-slate-300 break-all bg-slate-50 dark:bg-slate-800 p-1.5 rounded block mt-0.5">
                          {machine.qr_data}
                        </code>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CARE SAGO 2.0 HARDWARE CONFIG */}
          {activeTab === 'config' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-900 dark:text-teal-300">
                <p className="font-bold flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-teal-500" />
                  CareSago Protocol Version 2.0 (Tags 1032 & 1005)
                </p>
                <p className="text-[11px] mt-1 text-slate-600 dark:text-slate-400">
                  Configure vending mode (150 Multi vs 151 Single), sensor flags, and active payment
                  channels. Saving automatically formats payload into numeric protocol arrays and broadcasts
                  to topic <code className="font-mono text-teal-600 dark:text-teal-400">caresago/vmcpub/{machine.machine_id}</code>.
                </p>
              </div>

              {/* Mode and General Controls */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  General Hardware Controls (Tag 1032)
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Vending Product Mode
                    </label>
                    <select
                      value={cfgProductMode}
                      onChange={(e) => setCfgProductMode(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold"
                    >
                      <option value="MULTI">150 - MULTI PRODUCT VEND</option>
                      <option value="SINGLE">151 - SINGLE PRODUCT VEND</option>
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
                      Max Dispense Quantity (qty_max)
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

                {/* Sensor & Firmware Flags */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgDropSensor}
                      onChange={(e) => setCfgDropSensor(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Drop Sensor</span>
                      <span className="text-[10px] text-slate-400">
                        {cfgDropSensor ? '152 (Enabled)' : '153 (Disabled)'}
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgAutoVend}
                      onChange={(e) => setCfgAutoVend(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Auto Vend</span>
                      <span className="text-[10px] text-slate-400">
                        {cfgAutoVend ? '152 (Enabled)' : '153 (Disabled)'}
                      </span>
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
                      <span className="text-[10px] text-slate-400">
                        {cfgStockVisible ? '152 (Enabled)' : '153 (Disabled)'}
                      </span>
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
                      <span className="text-[10px] text-slate-400">
                        {cfgStockCheck ? '152 (Enabled)' : '153 (Disabled)'}
                      </span>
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
                      <span className="font-bold block text-slate-900 dark:text-white">Error Auto</span>
                      <span className="text-[10px] text-slate-400">
                        {cfgErrorAuto ? '152 (Enabled)' : '153 (Disabled)'}
                      </span>
                    </div>
                  </label>

                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <span className="font-bold block text-slate-900 dark:text-white">Error Timeout</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={cfgErrorTimeout}
                      onChange={(e) => setCfgErrorTimeout(Number(e.target.value))}
                      className="w-full mt-1 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Configuration Card */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-teal-500" />
                  Payment Protocol Channels (Tag 1005)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {/* UPI */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-bold text-slate-900 dark:text-white">UPI QR Dynamic Vend</span>
                      <input
                        type="checkbox"
                        checked={cfgUpi}
                        onChange={(e) => setCfgUpi(e.target.checked)}
                        className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                      />
                    </label>
                    {cfgUpi && (
                      <div className="space-y-2 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                        <div>
                          <label className="text-[10px] text-slate-400 font-semibold block mb-1">
                            UPI Protocol Mode (Tag 1005 / Sheet 1)
                          </label>
                          <select
                            value={cfgUpiCategory}
                            onChange={(e) => setCfgUpiCategory(Number(e.target.value))}
                            className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white"
                          >
                            <option value={155}>155 - Static QR (Fixed Merchant VPA)</option>
                            <option value={156}>156 - Dynamic M1 (Unique Txn Order)</option>
                            <option value={157}>157 - Dynamic M2 (Dynamic Amount)</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-400 font-semibold block mb-1">
                            QR Transmission Format (Tag 1057)
                          </label>
                          <select
                            value={cfgQrFormat}
                            onChange={(e) => setCfgQrFormat(e.target.value as 'STRING' | 'ARRAY')}
                            className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            <option value="ARRAY">Option 2: Byte Array ([117, 112, 105, ...] - Recommended for LCD)</option>
                            <option value="STRING">Option 1: Plain URL String ("upi://pay?...")</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Free Vend */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Free Vend</span>
                      <span className="text-[10px] text-slate-400">Zero-cost dispense</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={cfgFreeVend}
                      onChange={(e) => setCfgFreeVend(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                  </div>

                  {/* Coin */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Coin Acceptor</span>
                      <span className="text-[10px] text-slate-400">Mechanical coin slot</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={cfgCoin}
                      onChange={(e) => setCfgCoin(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                  </div>

                  {/* Cash */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Cash / Note</span>
                      <span className="text-[10px] text-slate-400">Currency note validator</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={cfgCash}
                      onChange={(e) => setCfgCash(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                  </div>

                  {/* RFID */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">RFID Card</span>
                      <span className="text-[10px] text-slate-400">Smartcard / badge pass</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={cfgRfid}
                      onChange={(e) => setCfgRfid(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                  </div>
                </div>
              </div>

              {/* Save Config Button */}
              {canManageMachines && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    disabled={updateConfigMutation.isPending}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white font-bold rounded-xl shadow transition cursor-pointer disabled:opacity-50"
                  >
                    <Sliders className="h-4 w-4" />
                    <span>
                      {updateConfigMutation.isPending
                        ? 'Broadcasting to MQTT...'
                        : 'Save & Push Configuration over MQTT'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SPRINGS & PRODUCT COILS */}
          {activeTab === 'springs' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Spring Coils & Product Mapping (Tag 1024)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Assign inventory products to physical coils, set unit prices, stock limits, and refill status.
                  </p>
                </div>

                {canManageMachines && (
                  <button
                    onClick={() => refillAllMutation.mutate()}
                    disabled={refillAllMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 shadow"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refillAllMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>Refill All Springs to 100%</span>
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-center">SPRING #</th>
                      <th className="py-2.5 px-3">ASSIGNED PRODUCT</th>
                      <th className="py-2.5 px-3 text-center">ITEM NO</th>
                      <th className="py-2.5 px-3">STOCK LEVEL</th>
                      <th className="py-2.5 px-3">PRICE (₹)</th>
                      <th className="py-2.5 px-3 text-center">ENABLED</th>
                      <th className="py-2.5 px-3 text-center">STATUS</th>
                      {canManageMachines && <th className="py-2.5 px-3 text-center">ACTIONS</th>}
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
                              {spring.is_enabled ? '152 (YES)' : '153 (NO)'}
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
                              {spring.status}
                            </span>
                          </td>
                          {canManageMachines && (
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => openSpringEditModal(spring)}
                                className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-teal-500 hover:text-white text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition cursor-pointer"
                              >
                                Configure Slot
                              </button>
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

          {/* TAB 4: HARDWARE ALARMS & FAULTS */}
          {activeTab === 'alarms' && (
            <div className="space-y-6">
              {/* Active Hardware Alarms */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                    Active Hardware Alarms & Notifications
                  </h4>
                  <Link
                    href="/errors"
                    className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1"
                  >
                    <span>View Full Alarms Log</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {!machine.errors || machine.errors.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center gap-2 text-xs">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>No active hardware faults reported. Machine is operating normally.</span>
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
                            {err.error_code || 'HARDWARE_FAULT'}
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

      {/* Modal: Edit Spring Product & Stock Slot */}
      {editingSpring && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
                <Package className="h-5 w-5" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Configure Coil #{editingSpring.spring_number}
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
                    Max Rack Capacity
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
                    Enable this spring coil for customer vending (Flag 152)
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
                  {updateSpringMutation.isPending ? 'Syncing to Hardware...' : 'Save & Sync Coil'}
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
