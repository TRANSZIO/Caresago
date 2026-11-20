'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../../components/layout/AppLayout';
import { PageBreadcrumbs } from '../../../components/common/PageBreadcrumbs';
import { vendingService } from '../../../services/vending.service';
import { convertFileToWebPBase64 } from '../../../lib/image-compress';
import { useAuth } from '../../../providers/AuthProvider';
import { usePermission } from '../../../hooks/usePermission';
import { PERMISSIONS } from '../../../lib/constants';
import {
  Package,
  ArrowLeft,
  AlertTriangle,
  Tag,
  Image as ImageIcon,
  FileText,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  XCircle,
  Upload,
  Link as LinkIcon,
  X,
  Info,
  Eye,
  Sliders,
} from 'lucide-react';

const CATEGORY_OPTIONS = [
  'Hygiene',
  'Sanitary',
  'Beverages',
  'Snacks',
  'Healthcare',
  'Personal Care',
  'Other',
];

/**
 * Generate a clean, structured product code from the product name
 * Example: "Care Sanitary Pad" -> "CSP-4912"
 */
function generateCodeFromName(name: string): string {
  if (!name || !name.trim()) return '';
  const cleaned = name.trim().toUpperCase().replace(/[^A-Z0-9\s]/g, '');
  const words = cleaned.split(/\s+/).filter(Boolean);

  let prefix = '';
  if (words.length === 1) {
    prefix = words[0].slice(0, 4);
  } else if (words.length === 2) {
    prefix = words[0].slice(0, 3) + words[1].slice(0, 2);
  } else {
    prefix = words.map((w) => w[0]).slice(0, 4).join('');
  }

  if (prefix.length < 2) prefix = 'PRD';
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${randomSuffix}`;
}

export default function CreateProductPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin =
    currentUser?.roles?.includes('SUPER_ADMIN') ||
    currentUser?.username?.toLowerCase() === 'superadmin';
  const canCreateProduct = isSuperAdmin || hasPermission(PERMISSIONS.PRODUCT_CREATE);

  // Form State
  const [name, setName] = useState('');
  const [productCode, setProductCode] = useState('');
  const [isManualCode, setIsManualCode] = useState(false);
  const [category, setCategory] = useState('Hygiene');
  const [customCategory, setCustomCategory] = useState('');
  const [defaultPrice, setDefaultPrice] = useState<number | ''>(10);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [formError, setFormError] = useState('');

  // Image Upload & WebP State
  const [imageInputMode, setImageInputMode] = useState<'upload' | 'url'>('upload');
  const [isConvertingImage, setIsConvertingImage] = useState(false);
  const [uploadSuccessInfo, setUploadSuccessInfo] = useState<{
    filename: string;
    sizeKb: number;
    savedPercent?: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Code Verification State
  const [isCheckingCode, setIsCheckingCode] = useState(false);
  const [codeAvailability, setCodeAvailability] = useState<{
    checked: boolean;
    available: boolean;
    message?: string;
  }>({ checked: false, available: true });

  const verifyTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Live verification of product code
  const verifyCode = async (codeToVerify: string) => {
    const trimmed = codeToVerify.trim().toUpperCase();
    if (!trimmed || trimmed.length < 2) {
      setCodeAvailability({ checked: false, available: false });
      return;
    }

    setIsCheckingCode(true);
    try {
      const result = await vendingService.verifyProductCode(trimmed);
      setCodeAvailability({
        checked: true,
        available: result.available,
        message: result.message,
      });
    } catch {
      setCodeAvailability({ checked: false, available: true });
    } finally {
      setIsCheckingCode(false);
    }
  };

  // Debounce code verification on change
  useEffect(() => {
    if (!productCode.trim()) {
      setCodeAvailability({ checked: false, available: false });
      return;
    }

    if (verifyTimeoutRef.current) {
      clearTimeout(verifyTimeoutRef.current);
    }

    verifyTimeoutRef.current = setTimeout(() => {
      verifyCode(productCode);
    }, 400);

    return () => {
      if (verifyTimeoutRef.current) clearTimeout(verifyTimeoutRef.current);
    };
  }, [productCode]);

  // Handle Name Change & Auto-generation of code
  const handleNameChange = (val: string) => {
    setName(val);
    if (formError) setFormError('');

    if (!isManualCode) {
      const newCode = generateCodeFromName(val);
      setProductCode(newCode);
    }
  };

  // Manual regenerate button
  const handleRegenerateCode = () => {
    const newCode = generateCodeFromName(name || 'PRD');
    setProductCode(newCode);
    setIsManualCode(false);
  };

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
      const uploadResult = await vendingService.uploadProductImage({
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
      setFormError(err.message || 'Failed to process and upload image.');
    } finally {
      setIsConvertingImage(false);
    }
  };

  const removeUploadedImage = () => {
    setImageUrl('');
    setUploadSuccessInfo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const createMutation = useMutation({
    mutationFn: vendingService.createProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      router.push('/products?notice=created');
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to create product catalog item.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Product Name is required.');
      return;
    }
    if (!productCode.trim()) {
      setFormError('Product Code is required.');
      return;
    }

    if (codeAvailability.checked && !codeAvailability.available) {
      setFormError('Product code is already in use. Please generate or enter a unique code.');
      return;
    }

    const finalCategory =
      category === 'Other' && customCategory.trim()
        ? customCategory.trim()
        : category;

    createMutation.mutate({
      product_code: productCode.trim().toUpperCase(),
      name: name.trim(),
      category: finalCategory || undefined,
      image_url: imageUrl.trim() || undefined,
      description: description.trim() || undefined,
      price: Number(defaultPrice) || 0,
    });
  };

  const isSubmitDisabled =
    createMutation.isPending ||
    isCheckingCode ||
    isConvertingImage ||
    (codeAvailability.checked && !codeAvailability.available);

  if (!canCreateProduct) {
    return (
      <AppLayout>
        <div className="p-8 max-w-lg mx-auto text-center space-y-4 mt-12">
          <div className="p-4 bg-red-500/10 text-red-500 rounded-2xl inline-block">
            <AlertTriangle className="h-10 w-10 mx-auto" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Access Denied</h2>
          <p className="text-xs text-slate-500">
            You do not have the required &lsquo;PRODUCT_CREATE&rsquo; permission to register new merchandise items.
          </p>
          <div>
            <Link
              href="/products"
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Products Catalog
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumbs
          items={[
            { label: 'Products', href: '/products' },
            { label: 'Add Product' },
          ]}
        />

        {/* Top Header & Quick Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/products"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-teal-600 dark:hover:text-teal-400 transition shadow-sm"
              title="Back to Products"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 m-0">
                <Package className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                Add Product
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Register product information and default pricing.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/products"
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
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Save Product</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Form Error Banner */}
        {formError && (
          <div className="p-4 bg-red-900/20 border border-red-500/40 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="w-full">
          {/* Responsive Full-Width 2-Column Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (Primary Details): 7 or 8 columns on large screens */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-6">
              {/* Card 1: Product Identification */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Package className="h-4 w-4 text-teal-500" />
                    Product Specifications
                  </h3>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800">
                    Master Catalog Item
                  </span>
                </div>

                {/* Product Name */}
                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Care Sanitary Pad - Regular Flow"
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition font-bold text-sm"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Product label as displayed on the kiosk touchscreen and receipt.
                  </span>
                </div>

                {/* Product Code with Auto-generation & Live Verification */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold">
                      Unique Product Code (SKU) *
                    </label>
                    <button
                      type="button"
                      onClick={handleRegenerateCode}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Regenerate from Name
                    </button>
                  </div>

                  <div className="relative">
                    <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. CSP-4819"
                      value={productCode}
                      onChange={(e) => {
                        setProductCode(e.target.value.toUpperCase());
                        setIsManualCode(true);
                        if (formError) setFormError('');
                      }}
                      className={`w-full pl-10 pr-28 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white uppercase font-mono font-bold focus:outline-none transition ${
                        codeAvailability.checked
                          ? codeAvailability.available
                            ? 'border-emerald-500/60 focus:border-emerald-500'
                            : 'border-red-500/60 focus:border-red-500'
                          : 'border-slate-200 dark:border-slate-700 focus:border-teal-500'
                      }`}
                    />

                    {/* Verification Badge */}
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-[11px] font-bold">
                      {isCheckingCode ? (
                        <span className="text-slate-400 flex items-center gap-1">
                          <RefreshCw className="h-3 w-3 animate-spin text-teal-500" />
                          Checking
                        </span>
                      ) : codeAvailability.checked ? (
                        codeAvailability.available ? (
                          <span className="text-emerald-500 flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Available
                          </span>
                        ) : (
                          <span className="text-red-500 flex items-center gap-1 bg-red-500/10 px-2 py-0.5 rounded-md border border-red-500/20">
                            <XCircle className="h-3.5 w-3.5" />
                            In Use
                          </span>
                        )
                      ) : null}
                    </div>
                  </div>

                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Auto-generated from product name. Must be globally unique across catalog items.
                  </span>
                </div>

                {/* Category Selection */}
                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Category Taxonomy
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-semibold text-xs"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  {category === 'Other' && (
                    <input
                      type="text"
                      placeholder="Enter custom category name..."
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      className="mt-2 w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs"
                    />
                  )}
                </div>

                {/* Default Price Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs text-slate-700 dark:text-slate-300 font-bold">
                      Default Price (₹)
                    </label>
                    <span className="text-[11px] text-slate-400">Can be customized per machine</span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                      ₹
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="e.g. 10"
                      value={defaultPrice}
                      onChange={(e) => setDefaultPrice(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full pl-8 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-bold text-sm focus:outline-none focus:border-teal-500 transition"
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                    Here the default price can be set and each machine they adjust as per machines and users.
                  </span>
                </div>

                {/* Packaging & Description */}
                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Description & Packaging Specifications (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Physical dimensions, package weight, barcode info, or dispenser spiral sizing notes..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition text-xs"
                  />
                </div>
              </div>

              {/* Card 2: Dynamic Location-Based Pricing Architecture */}
              <div className="p-5 rounded-2xl border border-teal-200/60 dark:border-teal-900/40 bg-teal-50/40 dark:bg-teal-950/20 shadow-sm flex items-start gap-3.5">
                <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 shrink-0">
                  <Sliders className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    Machine & User Pricing Customization
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    VendSago merchandise items are centrally created in this catalog with a default price.
                    Here the default price can be set and each machine they adjust as per machines and users.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column (Visual Media & Live Screen Preview): 5 or 4 columns */}
            <div className="lg:col-span-5 xl:col-span-4 space-y-6">
              {/* Card 1: Visual Image Upload (WebP) */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-teal-500" />
                    Product Artwork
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
                              : 'Select or drop product image'}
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
                              alt="Product Preview"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate">
                                {uploadSuccessInfo?.filename || 'Optimized Artwork'}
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
                        placeholder="https://example.com/images/sanitary-pad.webp"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs transition"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Card 2: Live Consumer Screen Preview */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="h-4 w-4 text-teal-500" />
                    Live Touchscreen Preview
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">1:1 Card Ratio</span>
                </div>

                <div className="max-w-xs mx-auto p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 shadow-inner flex flex-col items-center text-center">
                  <div className="w-28 h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden mb-3 shadow-sm">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="h-12 w-12 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>

                  <span className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-full">
                    {name || 'Product Friendly Name'}
                  </span>

                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap justify-center">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                      {productCode || 'PRD-XXXX'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                      {category}
                    </span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 w-full flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Default Price</span>
                    <span className="font-bold text-teal-600 dark:text-teal-400">₹{defaultPrice !== '' ? defaultPrice : 0}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Form Bottom Actions */}
          <div className="flex items-center justify-end gap-3 pt-6">
            <Link
              href="/products"
              className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="px-7 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white rounded-xl font-bold text-xs transition shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              <Package className="h-4 w-4" />
              <span>{createMutation.isPending ? 'Saving Product...' : 'Save Product'}</span>
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
