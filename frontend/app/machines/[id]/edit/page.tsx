'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../../../components/layout/AppLayout';
import { PageBreadcrumbs } from '../../../../components/common/PageBreadcrumbs';
import { vendingService } from '../../../../services/vending.service';
import { userService } from '../../../../services/user.service';
import { useAuth } from '../../../../providers/AuthProvider';
import { usePermission } from '../../../../hooks/usePermission';
import { PERMISSIONS, isMachineHeartbeatLive } from '../../../../lib/constants';
import { convertFileToWebPBase64 } from '../../../../lib/image-compress';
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
  RefreshCw,
  Edit,
  Upload,
  Image as ImageIcon,
  X,
  Lock,
  Eye,
  Link as LinkIcon,
} from 'lucide-react';

export default function EditMachinePage() {
  const params = useParams();
  const machineIdParam = params?.id as string;
  const id = parseInt(machineIdParam, 10);

  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN') || currentUser?.username === 'superadmin';
  const canUpdateMachine = isSuperAdmin || hasPermission(PERMISSIONS.MACHINE_UPDATE);

  // Form State
  const [machineName, setMachineName] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [modelType, setModelType] = useState('rental');
  const [assignedUserId, setAssignedUserId] = useState<number | ''>('');
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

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

  // Fetch Existing Machine
  const { data: machine, isLoading, isError } = useQuery({
    queryKey: ['machine-details', id],
    queryFn: () => vendingService.getMachineById(id),
    enabled: !!id && !isNaN(id),
  });

  // Fetch Subordinate Users / Managers for Machine Assignment
  const { data: usersData } = useQuery({
    queryKey: ['users-assign-list'],
    queryFn: () => userService.listUsers({ limit: 100 }),
    enabled: canUpdateMachine,
  });

  // Pre-fill form when machine data arrives
  useEffect(() => {
    if (machine) {
      setMachineName(machine.machine_name || '');
      setLocation(machine.location || '');
      setStatus(machine.status || 'ACTIVE');
      setModelType(machine.model_type || 'rental');
      setAssignedUserId(machine.assigned_user_id || '');
      setImageUrl(machine.image_url || '');
    }
  }, [machine]);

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

  const updateMutation = useMutation({
    mutationFn: (payload: any) => vendingService.updateMachine(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', id] });
      router.push(`/machines/${id}?notice=updated`);
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to update machine.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!machineName.trim()) {
      setFormError('Machine Name is required.');
      return;
    }
    updateMutation.mutate({
      machine_name: machineName.trim(),
      location: location.trim() || null,
      image_url: imageUrl.trim() || null,
      status: status as any,
      model_type: modelType,
      assigned_user_id: assignedUserId ? Number(assignedUserId) : null,
    });
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
          <RefreshCw className="h-8 w-8 animate-spin text-teal-500" />
          <span className="text-xs font-semibold">Loading machine parameters...</span>
        </div>
      </AppLayout>
    );
  }

  if (isError || !machine) {
    return (
      <AppLayout>
        <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Machine Not Found</h2>
          <p className="text-xs text-slate-500">
            The machine hardware unit does not exist or you do not have authorization to edit it.
          </p>
          <Link
            href="/machines"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-300 dark:hover:bg-slate-700 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Machines
          </Link>
        </div>
      </AppLayout>
    );
  }

  const isSubmitDisabled = updateMutation.isPending || isConvertingImage;

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumbs
          items={[
            { label: 'Machines', href: '/machines' },
            { label: machine.machine_name || machine.machine_id, href: `/machines/${id}` },
            { label: 'Edit Machine' },
          ]}
        />

        {/* Top Header & Quick Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/machines/${id}`}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition shadow-sm"
              title="Back to Machine Details"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 m-0">
                  <Edit className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                  Edit {machine.machine_name}
                </h1>
                <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700">
                  {machine.machine_id}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    status === 'ACTIVE' || status === 'ONLINE'
                      ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                      : 'text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Update operational status, hardware location, image artwork, and manager delegation.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={`/machines/${id}`}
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
              {updateMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Alerts */}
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
              {/* Card 1: Hardware Identity (Read-Only) & Name */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-teal-500" />
                    Hardware Identity
                  </h3>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    Immutable Hardware
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5 flex items-center gap-1">
                      <span>Hardware Machine ID</span>
                      <Lock className="h-3 w-3 text-slate-400" />
                    </label>
                    <input
                      type="text"
                      disabled
                      value={machine.machine_id}
                      className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 uppercase font-mono font-bold cursor-not-allowed text-xs"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">Hardware board MAC / ID is immutable.</span>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5 flex items-center gap-1">
                      <span>Vendor ID</span>
                      <Lock className="h-3 w-3 text-slate-400" />
                    </label>
                    <input
                      type="text"
                      disabled
                      value={machine.vendor_id}
                      className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 font-mono cursor-not-allowed text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Machine Friendly Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={machineName}
                    onChange={(e) => setMachineName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition font-bold text-sm"
                  />
                </div>
              </div>

              {/* Card 2: Status, Model & Location */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-teal-500" />
                    Operational Parameters & Ownership
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                      Operating Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold text-xs"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="ONLINE">ONLINE</option>
                      <option value="INACTIVE">INACTIVE</option>
                      <option value="MAINTENANCE">MAINTENANCE</option>
                    </select>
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
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Deployment Location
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
                </div>

                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Assigned Manager / User
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <select
                      value={assignedUserId}
                      onChange={(e) => setAssignedUserId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition font-medium text-xs"
                    >
                      <option value="">Unassigned</option>
                      {usersData?.items?.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name || u.username} ({u.roles?.join(', ') || 'User'})
                        </option>
                      ))}
                    </select>
                  </div>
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

                {(() => {
                  const isPreviewLive = isMachineHeartbeatLive(
                    machine.last_heartbeat,
                    status,
                    machine.config?.heartbeat_time,
                    currentTime
                  );
                  return (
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
                        <span
                          className={`absolute bottom-1.5 right-1.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${
                            isPreviewLive ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                          }`}
                          title={isPreviewLive ? 'Online' : 'Offline'}
                        />
                      </div>

                      <span className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-full">
                        {machineName || 'Machine Friendly Name'}
                      </span>

                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap justify-center">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                          {machine.machine_id}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium capitalize">
                          {modelType}
                        </span>
                      </div>

                      {location && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 w-full flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Location</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                            {location}
                          </span>
                        </div>
                      )}

                      <div className="mt-1 pt-1 w-full flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Status</span>
                        <span
                          className={`font-bold ${
                            isPreviewLive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-500 dark:text-red-400'
                          }`}
                        >
                          {status === 'INACTIVE' || status === 'DISABLED'
                            ? status
                            : isPreviewLive
                              ? 'ONLINE'
                              : 'OFFLINE'}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Form Bottom Actions */}
          <div className="flex items-center justify-end gap-3 pt-6 mt-6 border-t border-slate-200 dark:border-slate-800">
            <Link
              href={`/machines/${id}`}
              className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="px-7 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white rounded-xl font-bold text-xs transition shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {updateMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
