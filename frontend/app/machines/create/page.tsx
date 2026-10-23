'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../../components/layout/AppLayout';
import { PageBreadcrumbs } from '../../../components/common/PageBreadcrumbs';
import { vendingService } from '../../../services/vending.service';
import { userService } from '../../../services/user.service';
import { useAuth } from '../../../providers/AuthProvider';
import { convertFileToWebPBase64 } from '../../../lib/image-compress';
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
  Sparkles,
  Upload,
  Image as ImageIcon,
  X,
  RefreshCw,
  Eye,
  Link as LinkIcon,
} from 'lucide-react';

export default function CreateMachinePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';
  const isOem = currentUser?.roles?.includes('OEM');
  const isManager = currentUser?.roles?.includes('MANAGER');
  const canManageMachines = isSuperAdmin || isOem || isManager;

  // Form State
  const [machineId, setMachineId] = useState('');
  const [machineName, setMachineName] = useState('');
  const [vendorId, setVendorId] = useState('TRANSZIO2025');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [modelType, setModelType] = useState('rental');
  const [productMode, setProductMode] = useState<'MULTI' | 'SINGLE'>('MULTI');
  const [springCount, setSpringCount] = useState(4);
  const [assignedUserId, setAssignedUserId] = useState<number | ''>('');
  const [formError, setFormError] = useState('');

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

  // Client-side WebP compression and upload handler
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
      // 1. Client-side WebP compression (strictly < 500 KB input, downscaled to optimal 400x400 px)
      const { base64, originalSize, webpSize } = await convertFileToWebPBase64(file, 400, 400, 0.85);

      // 2. Upload WebP to backend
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

  // Fetch Subordinate Users / Managers for Machine Assignment
  const { data: usersData } = useQuery({
    queryKey: ['users-assign-list'],
    queryFn: () => userService.listUsers({ limit: 100 }),
    enabled: canManageMachines,
  });

  const createMutation = useMutation({
    mutationFn: vendingService.createMachine,
    onSuccess: (newMachine) => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      router.push(`/machines/${newMachine.id}?notice=created`);
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to create machine.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!machineId.trim() || !machineName.trim()) {
      setFormError('Hardware Machine ID and Machine Name are required.');
      return;
    }
    createMutation.mutate({
      machine_id: machineId.trim().toUpperCase(),
      machine_name: machineName.trim(),
      vendor_id: vendorId.trim() || 'TRANSZIO2025',
      model_type: modelType,
      location: location.trim() || undefined,
      description: description.trim() || undefined,
      image_url: imageUrl.trim() || undefined,
      product_mode: productMode,
      spring_count: Number(springCount) || 4,
      assigned_user_id: assignedUserId ? Number(assignedUserId) : undefined,
    });
  };

  const isSubmitDisabled = createMutation.isPending || isConvertingImage;

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumbs
          items={[
            { label: 'Machines', href: '/machines' },
            { label: 'Register Machine' },
          ]}
        />

        {/* Top Header & Quick Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/machines"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition shadow-sm"
              title="Back to Machines"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 m-0">
                <Cpu className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                Register Machine
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Onboard physical hardware controllers, configure initial spring coils, and deploy units.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/machines"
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
              {createMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Registering...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Register Machine</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {formError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="w-full">
          {/* Responsive Full-Width 2-Column Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (Primary Details): 8 columns on large screens */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-6">
              {/* Card 1: Machine Hardware Identity */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-teal-500" />
                    Hardware Identity & Naming
                  </h3>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800">
                    MQTT Controller
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Hardware Machine ID *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. ESP32_VND_001"
                      value={machineId}
                      onChange={(e) => setMachineId(e.target.value.toUpperCase())}
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-teal-500 uppercase transition text-xs"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Unique hardware topic identifier etched on MCU or chassis.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Vendor ID
                    </label>
                    <input
                      type="text"
                      placeholder="TRANSZIO2025"
                      value={vendorId}
                      onChange={(e) => setVendorId(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500 transition text-xs font-semibold"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Default vendor namespace tag (e.g. TRANSZIO2025).
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Machine Friendly Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CareSago Unit #009 - Floor 1 Lobby"
                    value={machineName}
                    onChange={(e) => setMachineName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition font-bold text-sm"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    User-friendly label shown across dashboards and alerts.
                  </span>
                </div>
              </div>

              {/* Card 2: Vending Architecture & Physical Coils */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-teal-500" />
                    Vending Architecture & Physical Coils
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Vending Product Mode
                    </label>
                    <select
                      value={productMode}
                      onChange={(e) => setProductMode(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold text-xs"
                    >
                      <option value="MULTI">150 - MULTI PRODUCT VEND</option>
                      <option value="SINGLE">151 - SINGLE PRODUCT VEND</option>
                    </select>
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Code 150 for multi-item snack/retail or 151 for single discrete item.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Initial Physical Coils Count
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={springCount}
                      onChange={(e) => setSpringCount(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold font-mono text-xs"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Number of physical spiral spring slots (1 to 60).
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Deployment Model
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
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Machine ownership and servicing contract.
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 3: Delegation & Deployment Location */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <UserIcon className="h-4 w-4 text-teal-500" />
                    Machine Delegation & Location
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Assign to Manager / User
                    </label>
                    <select
                      value={assignedUserId}
                      onChange={(e) => setAssignedUserId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-medium text-xs"
                    >
                      <option value="">Assign to Me (Default)</option>
                      {usersData?.items?.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name || u.username} ({u.roles?.join(', ') || 'User'})
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Designate which manager or end user has primary operational access.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Physical Deployment Location
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="e.g. Corporate HQ - Floor 1 Lobby"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition text-xs"
                      />
                    </div>
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Installation venue, room, or branch address.
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Hardware Notes & Description (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Hardware serial numbers, installation instructions, technician contacts..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Right Column (Visual Media & Live Kiosk Preview): 5 or 4 columns */}
            <div className="lg:col-span-5 xl:col-span-4 space-y-6">
              {/* Card 1: Machine Photo & Kiosk Graphic (WebP) */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-teal-500" />
                    Machine Photo & Kiosk Graphic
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
                            {isConvertingImage
                              ? 'Converting client-side to WebP...'
                              : 'Select or drop machine photo'}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-1">
                            Max 500 KB • Recommended: 300 × 300 px (1:1 square)
                          </p>
                          <span className="inline-block mt-2 px-2 py-0.5 rounded text-[9px] font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800">
                            Auto-converted to lightweight WebP (~10-25 KB)
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-14 h-14 rounded-lg bg-slate-200 dark:bg-slate-700 overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                            <img
                              src={imageUrl}
                              alt="Machine Preview"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate">
                                {uploadSuccessInfo?.filename || 'Optimized Machine Photo'}
                              </span>
                              <span className="px-1.5 py-0.2 rounded font-mono font-bold text-[9px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                WEBP
                              </span>
                            </div>
                            {uploadSuccessInfo && (
                              <span className="text-[10px] text-slate-400 block mt-0.5">
                                Size: {uploadSuccessInfo.sizeKb} KB
                                {uploadSuccessInfo.savedPercent
                                  ? ` (${uploadSuccessInfo.savedPercent}% compressed)`
                                  : ''}
                              </span>
                            )}
                            <span className="text-[10px] text-teal-600 dark:text-teal-400 truncate block max-w-xs mt-0.5">
                              {imageUrl}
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
                        placeholder="https://example.com/images/machine-unit.webp"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs transition"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Card 2: Live Machine Kiosk Card Preview */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="h-4 w-4 text-teal-500" />
                    Machine Card Preview
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">Dashboard View</span>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 shadow-inner flex flex-col items-center text-center">
                  <div className="relative w-28 h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden mb-3 shadow-sm">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Cpu className="h-12 w-12 text-slate-300 dark:text-slate-600" />
                    )}
                    <span className="absolute bottom-1.5 right-1.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 animate-pulse" />
                  </div>

                  <span className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-full">
                    {machineName || 'Machine Friendly Name'}
                  </span>

                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap justify-center">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                      {machineId || 'ESP32_VND_XXX'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium capitalize">
                      {modelType}
                    </span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 w-full flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Coils</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200 font-mono">
                      {springCount} Slots ({productMode})
                    </span>
                  </div>

                  {location && (
                    <div className="mt-1 pt-1 w-full flex items-center justify-between text-[11px]">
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

          {/* Form Bottom Actions */}
          <div className="flex items-center justify-end gap-3 pt-6 mt-6 border-t border-slate-200 dark:border-slate-800">
            <Link
              href="/machines"
              className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="px-7 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white rounded-xl font-bold text-xs transition shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {createMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Registering Machine...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Register Machine</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
