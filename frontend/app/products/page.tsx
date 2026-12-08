'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppLayout } from '../../components/layout/AppLayout';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { PageBreadcrumbs } from '../../components/common/PageBreadcrumbs';
import { vendingService } from '../../services/vending.service';
import { useAuth } from '../../providers/AuthProvider';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../lib/constants';
import { resolveMediaUrl } from '../../lib/media';
import {
  Package,
  Plus,
  Search,
  Edit,
  Trash2,
  Tag,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  User,
  ShieldCheck,
} from 'lucide-react';

export default function ProductsPage() {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center">
            <RefreshCw className="h-8 w-8 animate-spin text-teal-500" />
          </div>
        }
      >
        <ProductsContent />
      </Suspense>
    </AppLayout>
  );
}

function ProductsContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();

  const isSuperAdmin =
    currentUser?.roles?.includes('SUPER_ADMIN') ||
    currentUser?.username?.toLowerCase() === 'superadmin';

  const canCreateProduct = isSuperAdmin || hasPermission(PERMISSIONS.PRODUCT_CREATE);
  const canUpdateProduct = isSuperAdmin || hasPermission(PERMISSIONS.PRODUCT_UPDATE);
  const canDeleteProduct = isSuperAdmin || hasPermission(PERMISSIONS.PRODUCT_DELETE);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Delete Confirm Modal State
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    productId: number | null;
    productName: string;
  }>({
    isOpen: false,
    productId: null,
    productName: '',
  });

  // Action Notice
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Check URL query parameters for notices after creation or updating
  useEffect(() => {
    const notice = searchParams.get('notice');
    if (notice === 'created') {
      showNotice('Product catalog item added successfully.');
    } else if (notice === 'updated') {
      showNotice('Product catalog item updated successfully.');
    }
  }, [searchParams]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['products', { page, pageSize, search: debouncedSearch, categoryFilter, statusFilter }],
    queryFn: () =>
      vendingService.listProducts({
        page,
        limit: pageSize,
        search: debouncedSearch.trim() || undefined,
        category: categoryFilter || undefined,
        status: (statusFilter as 'ACTIVE' | 'INACTIVE') || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: vendingService.deleteProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showNotice('Product removed from catalog.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to delete product.');
    },
  });

  const isFilterActive = search !== '' || categoryFilter !== '' || statusFilter !== '';

  return (
    <div className="w-full space-y-4 pb-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 shadow-inner">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight m-0">
                Products
              </h1>
              {isSuperAdmin ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                  <ShieldCheck className="h-3 w-3" />
                  All Organizations
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  Organization Catalog
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Manage the products
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canCreateProduct && (
            <Link
              href="/products/create"
              className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </Link>
          )}
        </div>
      </div>

      {/* Action Notice Alert */}
      {actionNotice && (
        <div className="flex items-center justify-between p-3 bg-teal-900/30 border border-teal-500/40 rounded-xl text-teal-200 text-xs animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button
            onClick={() => setActionNotice(null)}
            className="text-teal-400 hover:text-white transition px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Card Container */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-3 items-start md:items-center justify-between bg-slate-50/50 dark:bg-slate-800/20 backdrop-blur-md">
          <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto">
            <div className="relative w-full md:w-80 group">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-teal-500 transition-colors" />
              <input
                type="text"
                placeholder="Search code, product name or description..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 pl-9 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-teal-500 transition-all shadow-inner"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
            >
              <option value="">All Categories</option>
              <option value="Hygiene">Hygiene</option>
              <option value="Sanitary">Sanitary</option>
              <option value="Beverages">Beverages</option>
              <option value="Snacks">Snacks</option>
              <option value="Healthcare">Healthcare</option>
              <option value="Personal Care">Personal Care</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>

            {isFilterActive && (
              <button
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('');
                  setStatusFilter('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Reset Filters"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <button
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 hover:border-teal-500 transition-all cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
              <RefreshCw className="h-7 w-7 animate-spin text-teal-500" />
              <span className="text-xs font-medium">Loading catalog products...</span>
            </div>
          ) : !data?.items || data.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
              <Package className="h-12 w-12 text-slate-300 dark:text-slate-700" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Products Found</p>
              <p className="text-xs text-slate-500 max-w-sm text-center">
                Add your first dispensable merchandise item or adjust your search filters.
              </p>
              {canCreateProduct && (
                <Link
                  href="/products/create"
                  className="inline-flex items-center gap-2 px-4 py-2 mt-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-500 hover:to-teal-600 text-white text-xs font-bold rounded-xl shadow transition"
                >
                  <Plus className="h-4 w-4" />
                  Add Product
                </Link>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black tracking-widest text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 text-center w-14">SN</th>
                  <th className="py-2.5 px-4">Product Name</th>
                  <th className="py-2.5 px-4 text-right">Price (₹)</th>
                  <th className="py-2.5 px-4 text-center">Mapped Spiral</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Created By</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                  {(canUpdateProduct || canDeleteProduct) && <th className="py-2.5 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                {data.items.map((prod, index) => (
                  <tr
                    key={prod.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* SN */}
                    <td className="py-3 px-4 text-center font-bold text-slate-400 dark:text-slate-500">
                      {(page - 1) * pageSize + index + 1}
                    </td>

                    {/* Product Name */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0 overflow-hidden">
                          {prod.image_url ? (
                            <img
                              src={resolveMediaUrl(prod.image_url)}
                              alt={prod.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <Package className="h-4 w-4" />
                          )}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <Link
                            href={`/products/${prod.id}/edit`}
                            className="font-bold text-slate-900 dark:text-white truncate hover:text-teal-600 dark:hover:text-teal-400 transition"
                          >
                            {prod.name.charAt(0).toUpperCase() + prod.name.slice(1)}
                          </Link>
                          <span className="text-[11px] font-mono font-bold text-slate-500">
                            {prod.product_code}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Default Price */}
                    <td className="py-3 px-4 text-right">
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        {Number(prod.price || 0).toFixed(2)}
                      </span>
                    </td>

                    {/* Stock */}
                    <td className="py-3 px-4 text-center font-bold text-slate-700 dark:text-slate-300">
                      {prod._count?.springs ? `${prod._count.springs} Spirals` : 'Catalog'}
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {prod.category || 'Standard'}
                      </span>
                    </td>

                    {/* Created By */}
                    <td className="py-3 px-4">
                      {prod.creator ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          <User className="h-3 w-3 text-teal-500" />
                          {prod.creator.full_name || prod.creator.username}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-mono italic">
                          Platform
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider ${
                          prod.status === 'ACTIVE'
                            ? 'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'
                            : 'text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {prod.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    {/* Actions */}
                    {(canUpdateProduct || canDeleteProduct) && (
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canUpdateProduct && (
                            <Link
                              href={`/products/${prod.id}/edit`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition inline-flex items-center justify-center cursor-pointer"
                              title="Edit Product"
                            >
                              <Edit className="h-4 w-4" />
                            </Link>
                          )}
                          {canDeleteProduct && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteConfirmModal({
                                  isOpen: true,
                                  productId: prod.id,
                                  productName: prod.name,
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Delete Product"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Table Bottom Pagination Bar */}
        {data?.pagination && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="text-slate-500 font-medium">
              Showing{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {(page - 1) * pageSize + 1}
              </span>{' '}
              -{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {Math.min(page * pageSize, data.pagination.total)}
              </span>{' '}
              of{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {data.pagination.total}
              </span>{' '}
              products
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>

              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2 font-bold text-slate-800 dark:text-slate-200">{page}</span>
              <button
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Product Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteConfirmModal.isOpen}
        title="Remove Product"
        message={`Are you sure you want to remove "${deleteConfirmModal.productName}" from the catalog? This will prevent it from being vended.`}
        confirmText="Remove Product"
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteConfirmModal.productId) {
            deleteMutation.mutate(deleteConfirmModal.productId, {
              onSettled: () => {
                setDeleteConfirmModal({ isOpen: false, productId: null, productName: '' });
              },
            });
          }
        }}
        onCancel={() => setDeleteConfirmModal({ isOpen: false, productId: null, productName: '' })}
      />
    </div>
  );
}
