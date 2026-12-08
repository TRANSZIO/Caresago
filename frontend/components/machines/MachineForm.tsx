'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../layout/AppLayout';
import { PageBreadcrumbs } from '../common/PageBreadcrumbs';
import { vendingService } from '../../services/vending.service';
import { paymentService } from '../../services/payment.service';
import { userService } from '../../services/user.service';
import { useAuth } from '../../providers/AuthProvider';
import { convertFileToWebPBase64 } from '../../lib/image-compress';
import { resolveMediaUrl } from '../../lib/media';
import { SpiralIcon } from '../common/SpiralIcon';
import { MachineIcon } from '../common/MachineIcon';
import { AddOwnPaymentModal } from '../payments/AddOwnPaymentModal';
import { UpiProtocolSelector } from '../payments/UpiProtocolSelector';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS, isMachineHeartbeatLive } from '../../lib/constants';
import { PaymentConfigItem } from '../../types/payment';
import { MachineItem } from '../../types/vending';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  MapPin,
  Sliders,
  User as UserIcon,
  Upload,
  Image as ImageIcon,
  X,
  RefreshCw,
  Eye,
  Link as LinkIcon,
  CreditCard,
  Coins,
  Banknote,
  Radio,
  Check,
  ShieldCheck,
  Building2,
  Info,
  Activity,
  Sparkles,
  Plus,
  Edit,
  Lock,
} from 'lucide-react';

type FormTab = 'overview' | 'general' | 'payment';

const SPRING_PRESETS = [1, 2, 4, 8, 12, 16, 20, 32, 40];
const HEARTBEAT_PRESETS = [10, 15, 30, 60, 120, 300];

interface MachineFormProps {
  mode: 'create' | 'edit';
  initialMachine?: MachineItem | null;
}

/**
 * Shared Create / Edit Machine workspace with identical Overview, General Config,
 * and Payment Options tabs. In Edit mode, Hardware Machine ID and Vendor ID are read-only.
 */
export function MachineForm({ mode, initialMachine }: MachineFormProps) {
  const isEdit = mode === 'edit';
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin =
    currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';
  const canCreateMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_CREATE);
  const canUpdateMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_UPDATE);
  const canAccessForm = isEdit ? canUpdateMachine : canCreateMachine;
  const canCreateOwnPayment = isSuperAdmin || hasPermission(PERMISSIONS.PAYMENT_CREATE);

  const defaultVendorId = currentUser?.employeeId?.trim() || '';

  const [activeTab, setActiveTab] = useState<FormTab>('overview');
  const [formError, setFormError] = useState('');

  // Tab 1: Overview State
  const [machineId, setMachineId] = useState('');
  const [machineName, setMachineName] = useState('');
  const [vendorId, setVendorId] = useState(isEdit ? '' : defaultVendorId);
  const [isVendorIdEdited, setIsVendorIdEdited] = useState(false);
  const [machineType, setMachineType] = useState('VNDUPI');
  const [modelType, setModelType] = useState('rental');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [connectivity, setConnectivity] = useState<'4G' | 'BLE' | 'WIFI' | 'LAN'>('WIFI');
  const [assignedUserId, setAssignedUserId] = useState<number | ''>('');

  useEffect(() => {
    if (!isEdit && !isVendorIdEdited && defaultVendorId) {
      setVendorId(defaultVendorId);
    }
  }, [isEdit, defaultVendorId, isVendorIdEdited]);

  // Tab 2: General Config State (Model 2)
  const [productMode, setProductMode] = useState<'MULTI' | 'SINGLE'>('MULTI');
  const [itemVendSelect, setItemVendSelect] = useState<number>(1);
  const [springSupport, setSpringSupport] = useState<number>(4);
  const [isCustomSpringSupport, setIsCustomSpringSupport] = useState<boolean>(false);
  const [quantityMax, setQuantityMax] = useState<number>(1);
  const [heartbeatTime, setHeartbeatTime] = useState<number>(60);
  const [isCustomHeartbeatTime, setIsCustomHeartbeatTime] = useState<boolean>(false);
  const [motorFeedback, setMotorFeedback] = useState<boolean>(true);
  const [stockVisible, setStockVisible] = useState<boolean>(true);
  const [stockCheck, setStockCheck] = useState<boolean>(true);
  const [dropSensor, setDropSensor] = useState<boolean>(true);
  const [errorAuto, setErrorAuto] = useState<boolean>(true);
  const [errorTimeout, setErrorTimeout] = useState<number>(1);

  // Tab 3: Payment Options State (Model 3)
  const [payUpi, setPayUpi] = useState<boolean>(true);
  const [payCoin, setPayCoin] = useState<boolean>(false);
  const [payCash, setPayCash] = useState<boolean>(false);
  const [payRfid, setPayRfid] = useState<boolean>(false);
  const [payFreeVend, setPayFreeVend] = useState<boolean>(false);
  const [upiCategory, setUpiCategory] = useState<number>(155);
  const [selectedPaymentDetailId, setSelectedPaymentDetailId] = useState<number | ''>('');
  const [staticQrUrl, setStaticQrUrl] = useState<string>('');
  const [qrCodeId, setQrCodeId] = useState<string>('');
  const [storeIdForStatic, setStoreIdForStatic] = useState<string>('');
  const [isStaticStoreIdEdited, setIsStaticStoreIdEdited] = useState<boolean>(false);

  // Add Current User Payment Details Modal State
  const [isAddPaymentModalOpen, setIsAddPaymentModalOpen] = useState(false);

  // Image Upload State
  const [imageUrl, setImageUrl] = useState('');
  const [imageInputMode, setImageInputMode] = useState<'upload' | 'url'>('upload');
  const [isConvertingImage, setIsConvertingImage] = useState(false);
  const [uploadSuccessInfo, setUploadSuccessInfo] = useState<{
    filename: string;
    sizeKb: number;
    savedPercent?: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedMachineIdRef = useRef<number | null>(null);

  // Hydrate all tabs once per machine record when editing
  useEffect(() => {
    if (!isEdit || !initialMachine) return;
    if (hydratedMachineIdRef.current === initialMachine.id) return;
    hydratedMachineIdRef.current = initialMachine.id;

    setMachineId(initialMachine.machine_id || '');
    setVendorId(initialMachine.vendor_id || '');
    setMachineName(initialMachine.machine_name || '');
    setMachineType(initialMachine.machine_type || 'VNDUPI');
    setModelType(initialMachine.model_type || 'rental');
    setLocation(initialMachine.location || '');
    setDescription(initialMachine.description || '');
    const rawConn = (initialMachine.connectivity || 'WIFI').toUpperCase();
    setConnectivity(
      (['4G', 'BLE', 'WIFI', 'LAN'].includes(rawConn) ? rawConn : 'WIFI') as
        | '4G'
        | 'BLE'
        | 'WIFI'
        | 'LAN'
    );
    setAssignedUserId(initialMachine.assigned_user_id || '');
    setImageUrl(initialMachine.image_url || '');

    const cfg = initialMachine.config;
    if (cfg) {
      const loadedSprings = cfg.spring_support || initialMachine.springs?.length || 4;
      const loadedHeartbeat = cfg.heartbeat_time ?? 60;

      setProductMode(cfg.product_mode || 'MULTI');
      setItemVendSelect(cfg.item_vend_select || 1);
      setSpringSupport(loadedSprings);
      setIsCustomSpringSupport(!SPRING_PRESETS.includes(loadedSprings));
      setQuantityMax(cfg.quantity_max || 1);
      setHeartbeatTime(loadedHeartbeat);
      setIsCustomHeartbeatTime(!HEARTBEAT_PRESETS.includes(loadedHeartbeat));
      setMotorFeedback(cfg.motor_feedback ?? cfg.auto_vend ?? true);
      setStockVisible(cfg.stock_visible ?? true);
      setStockCheck(cfg.stock_check ?? true);
      setDropSensor(cfg.drop_sensor ?? true);
      setErrorAuto(cfg.error_auto ?? true);
      setErrorTimeout(cfg.error_timeout ?? 1);

      const payOpts = (cfg.payment_options as any) || {};
      const hasAnyFlag = Boolean(
        payOpts.free_vend || payOpts.upi || payOpts.coin || payOpts.cash || payOpts.rfid
      );
      setPayFreeVend(Boolean(payOpts.free_vend));
      setPayUpi(hasAnyFlag ? Boolean(payOpts.upi) && !payOpts.free_vend : true);
      setPayCoin(Boolean(payOpts.coin) && !payOpts.free_vend);
      setPayCash(Boolean(payOpts.cash) && !payOpts.free_vend);
      setPayRfid(Boolean(payOpts.rfid) && !payOpts.free_vend);
      setUpiCategory(Number(payOpts.upi_category) || 155);
      setSelectedPaymentDetailId(
        payOpts.payment_detail_id ? Number(payOpts.payment_detail_id) : ''
      );
      setStaticQrUrl(payOpts.static_qr_url || initialMachine.qr_data || '');
      setQrCodeId(payOpts.qr_code_id || '');
      if (payOpts.store_id) {
        setStoreIdForStatic(payOpts.store_id);
        setIsStaticStoreIdEdited(true);
      } else {
        setStoreIdForStatic('');
        setIsStaticStoreIdEdited(false);
      }
    }
  }, [isEdit, initialMachine]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (PNG, JPG, JPEG, WEBP, GIF, BMP).');
      return;
    }

    setIsConvertingImage(true);
    setFormError('');
    try {
      const { base64, originalSize, webpSize } = await convertFileToWebPBase64(file, 400, 400, 0.85);

      const uploadResult = await vendingService.uploadMachineImage({
        image: base64,
        filename: file.name.replace(/\.[^/.]+$/, '') + '.webp',
      });

      setImageUrl(uploadResult.url);
      const savedPercent =
        originalSize > webpSize
          ? Math.round(((originalSize - webpSize) / originalSize) * 100)
          : 0;

      setUploadSuccessInfo({
        filename: uploadResult.filename,
        sizeKb: Math.round(uploadResult.size_bytes / 1024),
        savedPercent,
      });
    } catch (err: any) {
      setFormError(err.message || 'Failed to process and upload machine image.');
    } finally {
      setIsConvertingImage(false);
    }
  };

  const removeUploadedImage = () => {
    setImageUrl('');
    setUploadSuccessInfo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Fetch Users for Assignment
  const { data: usersData } = useQuery({
    queryKey: ['users-assign-list'],
    queryFn: () => userService.listUsers({ limit: 100 }),
    enabled: canAccessForm,
  });

  const paymentQueryKey = isEdit
    ? ['payment-configs-machine', initialMachine?.id]
    : ['payment-configs-create'];

  // Fetch Active Payment Configurations for Merchant Account Selector
  const { data: paymentConfigs = [] } = useQuery({
    queryKey: paymentQueryKey,
    queryFn: () => paymentService.listPaymentConfigs(),
    enabled: canAccessForm,
    retry: false,
  });

  const activePaymentConfigs = paymentConfigs.filter((c) => c.status === 'ACTIVE');

  const activePaymentNames = [
    ...(payFreeVend ? ['Free Vend'] : []),
    ...(!payFreeVend && payUpi ? ['UPI'] : []),
    ...(!payFreeVend && payCoin ? ['Coin'] : []),
    ...(!payFreeVend && payCash ? ['Cash'] : []),
    ...(!payFreeVend && payRfid ? ['RFID'] : []),
  ];

  const togglePaidChannel = (channel: 'UPI' | 'COIN' | 'CASH' | 'RFID') => {
    setPayFreeVend(false);
    if (channel === 'UPI') setPayUpi((v) => !v);
    if (channel === 'COIN') setPayCoin((v) => !v);
    if (channel === 'CASH') setPayCash((v) => !v);
    if (channel === 'RFID') setPayRfid((v) => !v);
  };

  const toggleFreeVendChannel = () => {
    setPayFreeVend((prev) => {
      const next = !prev;
      if (next) {
        setPayUpi(false);
        setPayCoin(false);
        setPayCash(false);
        setPayRfid(false);
      }
      return next;
    });
  };

  const handleAutoFillStaticQr = () => {
    if (!selectedPaymentDetailId) {
      setFormError('Please select or add a Merchant Payment Account first to generate Static QR.');
      return;
    }
    const selectedDetail = paymentConfigs.find((p) => p.id === Number(selectedPaymentDetailId));
    if (selectedDetail) {
      let vpa = selectedDetail.merchant_id;
      if (!vpa.includes('@')) vpa = `${vpa}@okaxis`;
      const name = selectedDetail.user?.full_name || selectedDetail.user?.username || 'CareSago Vending';
      setStaticQrUrl(`upi://pay?pa=${vpa}&pn=${encodeURIComponent(name)}&cu=INR`);
      setFormError('');
    }
  };

  const createMutation = useMutation({
    mutationFn: vendingService.createMachine,
    onSuccess: (newMachine) => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      router.push(`/machines/${newMachine.id}?notice=created`);
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to onboard machine.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: {
      overview: Record<string, any>;
      config: Record<string, any>;
    }) => {
      if (!initialMachine?.id) throw new Error('Machine ID missing');
      await vendingService.updateMachine(initialMachine.id, data.overview);
      return vendingService.updateMachineConfig(initialMachine.id, data.config);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      if (initialMachine?.id) {
        queryClient.invalidateQueries({ queryKey: ['machine-details', initialMachine.id] });
        router.push(`/machines/${initialMachine.id}?notice=updated`);
      }
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to update machine.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!isEdit && !machineId.trim()) {
      setActiveTab('overview');
      setFormError('Unique Machine ID and User friendly machine name are required.');
      return;
    }

    if (!machineName.trim()) {
      setActiveTab('overview');
      setFormError(
        isEdit
          ? 'User friendly machine name is required.'
          : 'Unique Machine ID and User friendly machine name are required.'
      );
      return;
    }

    if (activePaymentNames.length === 0) {
      setActiveTab('payment');
      setFormError('Please select at least one payment method in Payment Options.');
      return;
    }

    if (!payFreeVend && payUpi && (upiCategory === 156 || upiCategory === 157) && !selectedPaymentDetailId) {
      setActiveTab('payment');
      setFormError('Dynamic UPI requires selecting or adding a Merchant Payment Account.');
      return;
    }

    if (!isEdit && !payFreeVend && payUpi && (upiCategory === 155 || upiCategory === 158)) {
      if (!staticQrUrl.trim() || !qrCodeId.trim() || !storeIdForStatic.trim()) {
        setActiveTab('payment');
        setFormError('Static UPI requires QR String URL, QR Code ID, and Store ID to verify incoming payments.');
        return;
      }
    }

    const sanitizedSprings = Math.min(60, Math.max(1, Number(springSupport) || 4));
    const paymentOptionsPayload = {
      payment_type: activePaymentNames.join('+'),
      free_vend: payFreeVend,
      upi: !payFreeVend && payUpi,
      upi_category: !payFreeVend && payUpi ? Number(upiCategory) : 155,
      qr_format: upiCategory === 157 || upiCategory === 158 ? ('STRING' as const) : ('ARRAY' as const),
      coin: !payFreeVend && payCoin,
      cash: !payFreeVend && payCash,
      rfid: !payFreeVend && payRfid,
      payment_detail_id:
        !payFreeVend && payUpi && selectedPaymentDetailId ? Number(selectedPaymentDetailId) : null,
      static_qr_url: !payFreeVend && payUpi ? staticQrUrl.trim() || null : null,
      qr_code_id: !payFreeVend && payUpi ? qrCodeId.trim() || null : null,
      store_id: !payFreeVend && payUpi ? storeIdForStatic.trim() || null : null,
    };

    if (isEdit) {
      updateMutation.mutate({
        overview: {
          machine_name: machineName.trim(),
          machine_type: machineType.trim() || 'VNDUPI',
          model_type: modelType,
          location: location.trim() || null,
          description: description.trim() || null,
          connectivity,
          image_url: imageUrl.trim() || null,
          assigned_user_id: assignedUserId ? Number(assignedUserId) : null,
        },
        config: {
          model_type: 'FULL',
          product_mode: productMode,
          item_vend_select: Math.min(60, Math.max(1, Number(itemVendSelect) || 1)),
          spring_support: sanitizedSprings,
          quantity_max: Math.min(60, Math.max(1, Number(quantityMax) || 60)),
          heartbeat_time: Math.min(3600, Math.max(5, Number(heartbeatTime) || 60)),
          auto_vend: motorFeedback,
          motor_feedback: motorFeedback,
          stock_visible: stockVisible,
          stock_check: stockCheck,
          drop_sensor: dropSensor,
          error_auto: errorAuto,
          error_timeout: Math.min(60, Math.max(1, Number(errorTimeout) || 1)),
          payment_options: paymentOptionsPayload,
        },
      });
      return;
    }

    createMutation.mutate({
      machine_id: machineId.trim().toUpperCase(),
      machine_name: machineName.trim(),
      vendor_id: vendorId.trim() || defaultVendorId || undefined,
      machine_type: machineType.trim() || 'VNDUPI',
      model_type: modelType,
      location: location.trim() || undefined,
      description: description.trim() || undefined,
      connectivity,
      image_url: imageUrl.trim() || undefined,
      assigned_user_id: assignedUserId ? Number(assignedUserId) : undefined,
      product_mode: productMode,
      spring_count: sanitizedSprings,
      spring_support: sanitizedSprings,
      item_vend_select: Math.min(60, Math.max(1, Number(itemVendSelect) || 1)),
      quantity_max: Math.min(60, Math.max(1, Number(quantityMax) || 60)),
      heartbeat_time: Math.min(3600, Math.max(5, Number(heartbeatTime) || 60)),
      auto_vend: motorFeedback,
      motor_feedback: motorFeedback,
      stock_visible: stockVisible,
      stock_check: stockCheck,
      drop_sensor: dropSensor,
      error_auto: errorAuto,
      error_timeout: Math.min(60, Math.max(1, Number(errorTimeout) || 1)),
      payment_options: paymentOptionsPayload,
    });
  };

  const isPending = isEdit ? updateMutation.isPending : createMutation.isPending;
  const isSubmitDisabled = isPending || isConvertingImage;
  const backHref = isEdit && initialMachine ? `/machines/${initialMachine.id}` : '/machines';
  const isPreviewLive =
    isEdit && initialMachine
      ? isMachineHeartbeatLive(
          initialMachine.last_heartbeat,
          initialMachine.status,
          initialMachine.config?.heartbeat_time
        )
      : true;

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-6">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumbs
          items={
            isEdit && initialMachine
              ? [
                  { label: 'Machines', href: '/machines' },
                  {
                    label: initialMachine.machine_name || initialMachine.machine_id,
                    href: `/machines/${initialMachine.id}`,
                  },
                  { label: 'Edit Machine' },
                ]
              : [
                  { label: 'Machines', href: '/machines' },
                  { label: 'Onboard Machine' },
                ]
          }
        />

        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition shadow-sm"
              title={isEdit ? 'Back to Machine Details' : 'Back to Machines'}
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 m-0">
                  {isEdit ? (
                    <Edit className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                  ) : (
                    <MachineIcon className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                  )}
                  <span>
                    {isEdit
                      ? `Edit ${initialMachine?.machine_name || 'Machine'}`
                      : 'Onboard New Machine'}
                  </span>
                </h1>
                {isEdit && initialMachine?.machine_id && (
                  <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700">
                    {initialMachine.machine_id}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isEdit
                  ? 'Update machine overview, general configuration, and payment options. Machine ID and Vendor ID are locked.'
                  : 'Register hardware credentials, general settings, and multi-channel payment configuration.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
            >
              Cancel
            </Link>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitDisabled}
              className="px-6 py-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white rounded-xl font-bold text-xs transition shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>{isEdit ? 'Saving Changes...' : 'Onboarding...'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isEdit ? 'Save Changes' : 'Onboard Machine'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Info Banner */}
        <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-900 dark:text-teal-300 text-xs flex items-center gap-2.5">
          <Info className="h-4 w-4 text-teal-500 shrink-0" />
          <span>
            {isEdit
              ? 'Hardware Machine ID and Vendor ID cannot be edited. Individual spiral product mapping and stock are managed on the Machine Details page.'
              : 'Product mapping and individual spiral settings are managed in the machine\u2019s Springs tab after creation.'}
          </span>
        </div>

        {/* Error Alert */}
        {formError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 dark:border-slate-800 px-6 flex items-center gap-6 text-xs font-bold overflow-x-auto bg-slate-50/40 dark:bg-slate-900/50">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
                activeTab === 'overview'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Activity className="h-4 w-4" />
              <span>Overview</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
                activeTab === 'general'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span>General Config</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('payment')}
              className={`py-3.5 flex items-center gap-2 border-b-2 transition cursor-pointer shrink-0 ${
                activeTab === 'payment'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>Payment Options</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6">
            {/* TAB 1: OVERVIEW (Includes Machine Photo + Live Card Preview) */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 xl:col-span-8 space-y-6">
                  {/* Card 1: Machine Credential */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <QrCode className="h-4 w-4 text-teal-500" />
                        Machine Credential
                      </h3>
                      {isEdit && (
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                          <Lock className="h-3 w-3" />
                          IDs Locked
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5 flex items-center gap-1">
                          <span>Unique Machine ID *</span>
                          {isEdit && <Lock className="h-3 w-3 text-slate-400" />}
                        </label>
                        <input
                          type="text"
                          required
                          disabled={isEdit}
                          placeholder="e.g. TESTINGTZ009"
                          value={machineId}
                          onChange={(e) => {
                            if (!isEdit) setMachineId(e.target.value.toUpperCase());
                          }}
                          className={
                            isEdit
                              ? 'w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 uppercase font-mono font-bold cursor-not-allowed text-xs'
                              : 'w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-teal-500 uppercase transition text-xs'
                          }
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          {isEdit
                            ? 'Hardware Machine ID cannot be edited.'
                            : 'Unique Machine ID etched on unit.'}
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5 flex items-center gap-1">
                          <span>Vendor ID</span>
                          {isEdit && <Lock className="h-3 w-3 text-slate-400" />}
                        </label>
                        <input
                          type="text"
                          disabled={isEdit}
                          placeholder={defaultVendorId || 'Employee ID'}
                          value={vendorId}
                          onChange={(e) => {
                            if (!isEdit) {
                              setIsVendorIdEdited(true);
                              setVendorId(e.target.value);
                            }
                          }}
                          className={
                            isEdit
                              ? 'w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 font-mono cursor-not-allowed text-xs font-semibold'
                              : 'w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500 transition text-xs font-semibold'
                          }
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          {isEdit
                            ? 'Vendor ID cannot be edited.'
                            : `Defaults to your Employee ID (${defaultVendorId || 'creator employee ID'}).`}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                          Machine Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. VendSago Unit #009 - Floor 1 Lobby"
                          value={machineName}
                          onChange={(e) => setMachineName(e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition font-bold text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                          Machine Type
                        </label>
                        <input
                          type="text"
                          placeholder="VNDUPI"
                          value={machineType}
                          onChange={(e) => setMachineType(e.target.value.toUpperCase())}
                          className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono font-bold uppercase focus:outline-none focus:border-teal-500 transition text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Machine Info */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <UserIcon className="h-4 w-4 text-teal-500" />
                        Machine Info
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                          Assign To
                        </label>
                        <select
                          value={assignedUserId}
                          onChange={(e) => setAssignedUserId(e.target.value ? Number(e.target.value) : '')}
                          className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-medium text-xs"
                        >
                          <option value="">{isEdit ? 'Unassigned' : 'Assign to Me (Default)'}</option>
                          {usersData?.items?.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.full_name || u.username} ({u.roles?.join(', ') || 'User'})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                          Revenue Model
                        </label>
                        <select
                          value={modelType}
                          onChange={(e) => setModelType(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 capitalize font-medium text-xs"
                        >
                          <option value="rental">Rental</option>
                          <option value="lease">Lease</option>
                          <option value="owned">Owned</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                          Location info
                        </label>
                        <div className="relative">
                          <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            placeholder="e.g. Floor 1 Lobby"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                        Machine Description
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Machine notes, technician contacts, site instructions..."
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                        Connectivity
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {(['4G', 'BLE', 'WIFI', 'LAN'] as const).map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setConnectivity(option)}
                            className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                              connectivity === option
                                ? 'border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-2 ring-teal-500/20'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <Radio className="h-3.5 w-3.5" />
                            <span>{option}</span>
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Select machine network connectivity (4G, BLE, WIFI, or LAN).
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Column (Overview Only): Machine Photo + Live Machine Card Preview */}
                <div className="lg:col-span-5 xl:col-span-4 space-y-6">
                  {/* Card 1: Machine Photo */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ImageIcon className="h-4 w-4 text-teal-500" />
                        Machine Photo
                      </h3>
                      <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setImageInputMode('upload')}
                          className={`px-2.5 py-1 rounded-md transition ${
                            imageInputMode === 'upload'
                              ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => setImageInputMode('url')}
                          className={`px-2.5 py-1 rounded-md transition ${
                            imageInputMode === 'url'
                              ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          URL
                        </button>
                      </div>
                    </div>

                    {imageInputMode === 'upload' ? (
                      <div className="space-y-3">
                        <input
                          type="file"
                          ref={fileInputRef}
                          accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/bmp,image/svg+xml"
                          onChange={handleFileSelect}
                          className="hidden"
                        />

                        {!imageUrl ? (
                          <div
                            onClick={() => fileInputRef.current?.click()}
                            className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-teal-500 dark:hover:border-teal-500 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-50/50 dark:bg-slate-800/30 flex flex-col items-center justify-center gap-2.5 group"
                          >
                            <div className="p-3.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition">
                              {isConvertingImage ? (
                                <RefreshCw className="h-6 w-6 animate-spin" />
                              ) : (
                                <Upload className="h-6 w-6" />
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                {isConvertingImage ? 'Optimizing image...' : 'Select or drop machine photo'}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-1">
                                Recommended: Square (1:1) • Auto-optimized
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-14 h-14 rounded-lg bg-slate-200 dark:bg-slate-700 overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                                <img src={resolveMediaUrl(imageUrl)} alt="Machine Preview" className="w-full h-full object-cover" />
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate block">
                                  {uploadSuccessInfo?.filename || 'Machine Photo'}
                                </span>
                                <span className="text-[10px] text-teal-600 dark:text-teal-400 truncate block mt-0.5">
                                  Photo ready
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
                              >
                                Change
                              </button>
                              <button
                                type="button"
                                onClick={removeUploadedImage}
                                className="p-1 text-slate-400 hover:text-red-500 rounded-lg transition cursor-pointer"
                                title="Remove Image"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 text-xs">
                          Public Image URL
                        </label>
                        <div className="relative">
                          <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type="url"
                            placeholder="https://example.com/images/machine.webp"
                            value={imageUrl}
                            onChange={(e) => setImageUrl(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs transition"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card 2: Live Machine Card Preview */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Eye className="h-4 w-4 text-teal-500" />
                        Machine Card Preview
                      </h3>
                    </div>

                    <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 shadow-inner flex flex-col items-center text-center">
                      <div className="relative w-24 h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden mb-3 shadow-sm">
                        {imageUrl ? (
                          <img src={resolveMediaUrl(imageUrl)} alt="Preview" className="w-full h-full object-cover" />
                        ) : (
                          <MachineIcon className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                        )}
                        <span
                          className={`absolute bottom-1.5 right-1.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${
                            isPreviewLive ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                          }`}
                        />
                      </div>

                      <span className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-full">
                        {machineName || 'Machine Name'}
                      </span>

                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap justify-center">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                          {machineId || 'TESTINGTZXXX'}
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold">
                          {machineType || 'VNDUPI'}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium capitalize">
                          {modelType}
                        </span>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 w-full space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 flex items-center gap-1">
                            <SpiralIcon className="h-3 w-3 text-teal-500" />
                            Spring Support
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-200 font-mono">
                            {springSupport} Slots ({productMode})
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Payment</span>
                          <span className="font-semibold text-teal-600 dark:text-teal-400 truncate max-w-[150px]">
                            {activePaymentNames.length > 0 ? activePaymentNames.join(', ') : 'None'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Connectivity</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            {connectivity}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Vendor ID</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                            {vendorId || defaultVendorId || 'Default'}
                          </span>
                        </div>

                        {location && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Location</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                              {location}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: GENERAL CONFIG */}
            {activeTab === 'general' && (
              <div className="w-full space-y-5">
                <div className="p-4 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-900 dark:text-teal-300">
                  <p className="font-bold flex items-center gap-2 text-sm">
                    <Sliders className="h-4 w-4 text-teal-500" />
                    General Configuration
                  </p>
                  <p className="text-[11px] mt-0.5 text-slate-600 dark:text-slate-400">
                    Configure vend mode, spiral count, heartbeat interval, and hardware sensor behavior.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    General Vend &amp; Mechanical Parameters
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                        Select product Type
                      </label>
                      <select
                        value={productMode}
                        onChange={(e) => setProductMode(e.target.value as 'MULTI' | 'SINGLE')}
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
                        value={itemVendSelect}
                        onChange={(e) => setItemVendSelect(Number(e.target.value))}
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
                        value={quantityMax}
                        onChange={(e) => setQuantityMax(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono"
                      />
                    </div>

                    {/* Spring Support Count */}
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                        Spring Support (Number of Spirals)
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          value={isCustomSpringSupport ? 'custom' : springSupport}
                          onChange={(e) => {
                            if (e.target.value === 'custom') {
                              setIsCustomSpringSupport(true);
                            } else {
                              setIsCustomSpringSupport(false);
                              setSpringSupport(Number(e.target.value));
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
                            value={springSupport}
                            onChange={(e) => setSpringSupport(Number(e.target.value))}
                            placeholder="1 - 60"
                            className="w-1/2 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono"
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        Select a preset or choose Custom to enter spiral count (1-60).
                      </span>
                    </div>

                    {/* Heartbeat Time */}
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                        Heartbeat Time (Seconds)
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          value={isCustomHeartbeatTime ? 'custom' : heartbeatTime}
                          onChange={(e) => {
                            if (e.target.value === 'custom') {
                              setIsCustomHeartbeatTime(true);
                            } else {
                              setIsCustomHeartbeatTime(false);
                              setHeartbeatTime(Number(e.target.value));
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
                            value={heartbeatTime}
                            onChange={(e) => setHeartbeatTime(Number(e.target.value))}
                            placeholder="Seconds"
                            className="w-1/2 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono"
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        Default: 60s.
                      </span>
                    </div>
                  </div>

                  {/* Sensor & General Options Checkboxes */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={motorFeedback}
                        onChange={(e) => setMotorFeedback(e.target.checked)}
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
                        checked={stockVisible}
                        onChange={(e) => setStockVisible(e.target.checked)}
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
                        checked={stockCheck}
                        onChange={(e) => setStockCheck(e.target.checked)}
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
                        checked={dropSensor}
                        onChange={(e) => setDropSensor(e.target.checked)}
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
                        checked={errorAuto}
                        onChange={(e) => setErrorAuto(e.target.checked)}
                        className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                      />
                      <div>
                        <span className="font-bold block text-slate-900 dark:text-white">Auto Recovery</span>
                        <span className="text-[10px] text-slate-400">Automatic fault reset</span>
                      </div>
                    </label>

                    {errorAuto && (
                      <div className="p-2.5 rounded-xl border border-teal-500/30 bg-teal-50/40 dark:bg-teal-950/20">
                        <span className="font-bold block text-slate-900 dark:text-white">Error Timeout (Min)</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={errorTimeout}
                          onChange={(e) => setErrorTimeout(Number(e.target.value))}
                          className="w-full mt-1 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PAYMENT OPTIONS */}
            {activeTab === 'payment' && (
              <div className="w-full space-y-5">
                <div className="p-4 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-900 dark:text-teal-300">
                  <p className="font-bold flex items-center gap-2 text-sm">
                    <CreditCard className="h-4 w-4 text-teal-500" />
                    Payment Configuration
                  </p>
                  <p className="text-[11px] mt-0.5 text-slate-600 dark:text-slate-400">
                    Enable multiple payment channels simultaneously (UPI, Coin, Cash, RFID) or Free Vend.
                  </p>
                </div>

                {/* Multi-Select Payment Channels */}
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-teal-500" />
                        Active Payment Methods (Multi-Select)
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Select one or more paid channels, or enable Free Vend.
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
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        !payFreeVend && payUpi
                          ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-lg ${!payFreeVend && payUpi ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                          <QrCode className="h-4 w-4" />
                        </div>
                        <div className={`h-4 w-4 rounded border flex items-center justify-center ${!payFreeVend && payUpi ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                          {!payFreeVend && payUpi && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div>
                        <span className="font-bold text-xs block text-slate-900 dark:text-white">UPI Payment</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">Static or Dynamic QR</span>
                      </div>
                    </button>

                    {/* Coin */}
                    <button
                      type="button"
                      onClick={() => togglePaidChannel('COIN')}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        !payFreeVend && payCoin
                          ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-lg ${!payFreeVend && payCoin ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                          <Coins className="h-4 w-4" />
                        </div>
                        <div className={`h-4 w-4 rounded border flex items-center justify-center ${!payFreeVend && payCoin ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                          {!payFreeVend && payCoin && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div>
                        <span className="font-bold text-xs block text-slate-900 dark:text-white">Coin Acceptor</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">Electronic coin validator</span>
                      </div>
                    </button>

                    {/* Cash */}
                    <button
                      type="button"
                      onClick={() => togglePaidChannel('CASH')}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        !payFreeVend && payCash
                          ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-lg ${!payFreeVend && payCash ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                          <Banknote className="h-4 w-4" />
                        </div>
                        <div className={`h-4 w-4 rounded border flex items-center justify-center ${!payFreeVend && payCash ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                          {!payFreeVend && payCash && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div>
                        <span className="font-bold text-xs block text-slate-900 dark:text-white">Cash Validator</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">Paper note validator</span>
                      </div>
                    </button>

                    {/* RFID */}
                    <button
                      type="button"
                      onClick={() => togglePaidChannel('RFID')}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        !payFreeVend && payRfid
                          ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-lg ${!payFreeVend && payRfid ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                          <Radio className="h-4 w-4" />
                        </div>
                        <div className={`h-4 w-4 rounded border flex items-center justify-center ${!payFreeVend && payRfid ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                          {!payFreeVend && payRfid && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div>
                        <span className="font-bold text-xs block text-slate-900 dark:text-white">RFID / Badge</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">Contactless badge reader</span>
                      </div>
                    </button>

                    {/* Free Vend */}
                    <button
                      type="button"
                      onClick={toggleFreeVendChannel}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        payFreeVend
                          ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-lg ${payFreeVend ? 'bg-teal-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <div className={`h-4 w-4 rounded border flex items-center justify-center ${payFreeVend ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                          {payFreeVend && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div>
                        <span className="font-bold text-xs block text-slate-900 dark:text-white">Free Vend</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block">Zero cost vend</span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Merchant Payment Account Selector (UPI only) */}
                {!payFreeVend && payUpi && (
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-teal-500" />
                          Merchant Payment Account &amp; Credentials (UPI Only)
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Link verified merchant credentials for Dynamic QR generation and automated refunds.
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
                                if (upiCategory === 156 || upiCategory === 157) {
                                  setUpiCategory(upiCategory === 157 ? 158 : 155);
                                }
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
                                if (nextId && !isStaticStoreIdEdited) {
                                  const matched = activePaymentConfigs.find((c) => c.id === nextId);
                                  if (matched?.store_id) {
                                    setStoreIdForStatic(matched.store_id);
                                  }
                                }
                                if (!nextId && (upiCategory === 156 || upiCategory === 157)) {
                                  setUpiCategory(upiCategory === 157 ? 158 : 155);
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
                                  if (upiCategory === 156 || upiCategory === 157) {
                                    setUpiCategory(upiCategory === 157 ? 158 : 155);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 rounded-xl text-xs font-bold transition cursor-pointer shrink-0"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          {(upiCategory === 156 || upiCategory === 157) && !selectedPaymentDetailId && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5 mt-1">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              Dynamic UPI requires selecting or adding a merchant account.
                            </p>
                          )}
                        </div>

                        <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between text-xs">
                          {(() => {
                            const selectedConfig = activePaymentConfigs.find(
                              (c) => c.id === Number(selectedPaymentDetailId)
                            );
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
                                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate max-w-[160px]">
                                    {selectedConfig.merchant_id}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-400 text-[10px]">Provider</span>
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
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Card 3: UPI Protocol Mode (Static vs Dynamic Dropdown + Display Options) */}
                {!payFreeVend && payUpi && (
                  <UpiProtocolSelector
                    upiCategory={upiCategory}
                    onSelectCategory={setUpiCategory}
                    hasMerchantAccount={Boolean(selectedPaymentDetailId)}
                  />
                )}

                {/* Static UPI Verification Details (Visible for 155 & 158) */}
                {!payFreeVend && payUpi && (upiCategory === 155 || upiCategory === 158) && (
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <QrCode className="h-4 w-4 text-teal-500" />
                          Static UPI Verification Details (Required for Static Payment Check)
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          QR String URL, QR Code ID, and Store ID are verified against incoming payment gateway callbacks before dispensing.
                        </p>
                      </div>
                      {selectedPaymentDetailId && (
                        <button
                          type="button"
                          onClick={handleAutoFillStaticQr}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/20 rounded-lg text-[11px] font-bold hover:bg-teal-100 dark:hover:bg-teal-900/40 transition cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Generate URL from Merchant</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                        QR String URL *
                      </label>
                      <input
                        type="text"
                        value={staticQrUrl}
                        onChange={(e) => setStaticQrUrl(e.target.value)}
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
                          value={qrCodeId}
                          onChange={(e) => setQrCodeId(e.target.value)}
                          placeholder="e.g. QRCODE123456"
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <span className="text-[10px] text-slate-400 block">
                          Matched against transactionContext.qrCodeId in webhook responses.
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          Store ID *
                        </label>
                        <input
                          type="text"
                          value={storeIdForStatic}
                          onChange={(e) => {
                            setIsStaticStoreIdEdited(true);
                            setStoreIdForStatic(e.target.value);
                          }}
                          placeholder="e.g. STORE_001"
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <span className="text-[10px] text-slate-400 block">
                          Matched against transactionContext.storeId in webhook responses.
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Form Bottom Navigation & Submit Actions */}
            <div className="flex items-center justify-between gap-3 pt-6 mt-6 border-t border-slate-200 dark:border-slate-800 flex-wrap">
              <div className="flex items-center gap-2">
                {activeTab !== 'overview' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === 'payment' ? 'general' : 'overview')}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Previous</span>
                  </button>
                )}
                {activeTab !== 'payment' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === 'overview' ? 'general' : 'payment')}
                    className="px-4 py-2 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/20 hover:bg-teal-100 dark:hover:bg-teal-900/40 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Next: {activeTab === 'overview' ? 'General Config' : 'Payment Options'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Link
                  href={backHref}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  className="px-7 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white rounded-xl font-bold text-xs transition shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {isPending ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>{isEdit ? 'Saving Changes...' : 'Onboarding Machine...'}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isEdit ? 'Save Changes' : 'Onboard Machine'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Add Current User Payment Details Modal (Rendered outside outer machine <form>) */}
      <AddOwnPaymentModal
        isOpen={isAddPaymentModalOpen}
        onClose={() => setIsAddPaymentModalOpen(false)}
        currentUser={currentUser}
        onCreated={(createdConfig) => {
          queryClient.setQueryData<PaymentConfigItem[]>(paymentQueryKey, (prev = []) => [
            createdConfig,
            ...prev.filter((item) => item.id !== createdConfig.id),
          ]);
          queryClient.invalidateQueries({ queryKey: paymentQueryKey });
          queryClient.invalidateQueries({ queryKey: ['payment-configs'] });
          setSelectedPaymentDetailId(createdConfig.id);
          if (createdConfig.store_id && !isStaticStoreIdEdited) {
            setStoreIdForStatic(createdConfig.store_id);
          }
          setFormError('');
        }}
      />
    </AppLayout>
  );
}
