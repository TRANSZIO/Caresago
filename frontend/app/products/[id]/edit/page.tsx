'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { AppLayout } from '../../../../components/layout/AppLayout';
import { PageBreadcrumbs } from '../../../../components/common/PageBreadcrumbs';
import { vendingService } from '../../../../services/vending.service';
import { convertFileToWebPBase64 } from '../../../../lib/image-compress';
import { useAuth } from '../../../../providers/AuthProvider';
import { usePermission } from '../../../../hooks/usePermission';
import { PERMISSIONS } from '../../../../lib/constants';
import {
  Package,
  ArrowLeft,
  AlertTriangle,
  Image as ImageIcon,
  FileText,
  Lock,
  RefreshCw,
  Cpu,
  Edit,
  Tag,
  Upload,
  Link as LinkIcon,
  X,
  Info,
  CheckCircle2,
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

export default function EditProductPage() {
  const params = useParams();
  const productIdParam = params?.id as string;
  const id = parseInt(productIdParam, 10);

  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin =
    currentUser?.roles?.includes('SUPER_ADMIN') ||
    currentUser?.username?.toLowerCase() === 'superadmin';
  const canUpdateProduct = isSuperAdmin || hasPermission(PERMISSIONS.PRODUCT_UPDATE);

  // Form State
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Hygiene');
  const [customCategory, setCustomCategory] = useState('');
  const [defaultPrice, setDefaultPrice] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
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

  // Fetch Existing Product
  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['product-details', id],
    queryFn: () => vendingService.getProductById(id),
    enabled: !!id && !isNaN(id),
  });

  // Pre-fill form when product data arrives
  useEffect(() => {
    if (product) {
      setName(product.name || '');
      setDefaultPrice(product.price !== undefined && product.price !== null ? Number(product.price) : '');
      setDescription(product.description || '');
      setImageUrl(product.image_url || '');
      setStatus(product.status || 'ACTIVE');

      const existingCat = product.category || 'Hygiene';
      if (CATEGORY_OPTIONS.includes(existingCat)) {
        setCategory(existingCat);
        setCustomCategory('');
      } else {
        setCategory('Other');
        setCustomCategory(existingCat);
      }
    }
  }, [product]);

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

  const updateMutation = useMutation({
    mutationFn: (payload: any) => vendingService.updateProduct(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product-details', id] });
      router.push('/products?notice=updated');
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to update product.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Product Name is required.');
      return;
    }

    const finalCategory =
      category === 'Other' && customCategory.trim()
        ? customCategory.trim()
        : category;

    updateMutation.mutate({
      name: name.trim(),
      category: finalCategory || null,
      price: defaultPrice === '' ? 0 : Number(defaultPrice),
      description: description.trim() || null,
      image_url: imageUrl.trim() || null,
      status,
    });
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3 text-slate-400">
          <RefreshCw className="h-8 w-8 animate-spin text-teal-500" />
          <span className="text-xs font-semibold">Loading product specifications...</span>
        </div>
      </AppLayout>
    );
  }

  if (isError || !product) {
    return (
      <AppLayout>
        <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Product Not Found</h2>
          <p className="text-xs text-slate-500">
            The merchandise item you are looking for does not exist or has been removed from the catalog.
          </p>
          <Link
            href="/products"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-300 dark:hover:bg-slate-700 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Products Catalog
          </Link>
        </div>
      </AppLayout>
    );
  }

  if (!canUpdateProduct) {
    return (
      <AppLayout>
        <div className="p-8 max-w-lg mx-auto text-center space-y-4 mt-12">
          <div className="p-4 bg-red-500/10 text-red-500 rounded-2xl inline-block">
            <AlertTriangle className="h-10 w-10 mx-auto" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Access Denied</h2>
          <p className="text-xs text-slate-500">
            You do not have the required &lsquo;PRODUCT_UPDATE&rsquo; permission to modify merchandise catalog details.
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

  const isSubmitDisabled = updateMutation.isPending || isConvertingImage;

  return (
    <AppLayout>
      <div className="w-full space-y-4 pb-4">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumbs
          items={[
            { label: 'Products', href: '/products' },
            { label: product.name || product.product_code },
            { label: 'Edit' },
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
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 m-0">
                  <Edit className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                  Edit {product.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {product.product_code}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    status === 'ACTIVE'
                      ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                      : 'text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Update product details and active availability.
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
              {updateMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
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
            {/* Left Column (Primary Details): 7 or 8 columns */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-6">
              {/* Card 1: Product Identification */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Package className="h-4 w-4 text-teal-500" />
                    Product Specifications
                  </h3>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    ID #{product.id}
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
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition font-bold text-sm"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Customer-facing merchandise title on displays and mobile apps.
                  </span>
                </div>

                {/* Immutable Product Code */}
                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <span>Unique Product Code (SKU)</span>
                    <Lock className="h-3 w-3 text-slate-400" />
                  </label>
                  <div className="relative">
                    <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      disabled
                      value={product.product_code}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 uppercase font-mono font-bold cursor-not-allowed text-xs"
                    />
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Product SKU code is immutable after creation to maintain vending machine coil mapping integrity.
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
                    <span className="text-[11px] text-slate-400">Can be customized per spiral</span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                      ₹
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      placeholder="e.g. 10"
                      value={defaultPrice}
                      onChange={(e) => setDefaultPrice(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full pl-8 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-bold text-sm focus:outline-none focus:border-teal-500 transition"
                    />
                  </div>
                </div>

                {/* Description & Dispenser Notes */}
                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Description & Packaging Specifications (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition text-xs"
                  />
                </div>
              </div>

              {/* Card 2: Operational Status & Pricing Architecture */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <Sliders className="h-4 w-4 text-teal-500" />
                  Catalog Availability
                </h3>

                <div>
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                    Catalog Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-bold text-xs"
                  >
                    <option value="ACTIVE">ACTIVE (Available for Machine Inventory)</option>
                    <option value="INACTIVE">INACTIVE (Archived from new assignments)</option>
                  </select>
                </div>

                <div className="p-4 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-900/40 flex items-start gap-3 text-[11px] text-teal-800 dark:text-teal-300">
                  <Info className="h-4 w-4 shrink-0 mt-0.5 text-teal-600 dark:text-teal-400" />
                  <span>
                    <strong>Dynamic Machine Pricing:</strong> Vending machine prices for this product are configured per physical spring coil slot on each machine to support location-based price variation.
                  </span>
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
                      {product.product_code}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                      {category}
                    </span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 w-full flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Coil Pricing</span>
                    <span className="font-bold text-teal-600 dark:text-teal-400">Set per machine</span>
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
              <span>{updateMutation.isPending ? 'Saving Changes...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
