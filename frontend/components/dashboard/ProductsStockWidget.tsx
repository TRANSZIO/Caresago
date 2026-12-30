'use client';

import React from 'react';
import Link from 'next/link';
import { Package, AlertCircle, Plus, ChevronRight, Layers } from 'lucide-react';
import { MachineItem, ProductItem } from '../../types/vending';

interface ProductsStockWidgetProps {
  products: ProductItem[];
  totalProductsCount?: number;
  machines: MachineItem[];
  isLoading?: boolean;
}

export function ProductsStockWidget({
  products,
  totalProductsCount,
  machines,
  isLoading = false,
}: ProductsStockWidgetProps) {
  const totalProducts = totalProductsCount ?? products.length;
  const activeProducts = products.filter((p) => p.status === 'ACTIVE').length;
  const assignedSpirals = products.reduce((sum, p) => sum + (p._count?.springs ?? 0), 0);

  // Compute low-stock machines (< 30% stock)
  const lowStockMachines = machines
    .map((m) => {
      const cap = m.springs?.reduce((a, s) => a + (s.capacity || 0), 0) || 0;
      const curr = m.springs?.reduce((a, s) => a + (s.current_stock || 0), 0) || 0;
      const pct = cap > 0 ? Math.round((curr / cap) * 100) : 0;
      return {
        id: m.id,
        name: m.machine_name,
        code: m.machine_id,
        curr,
        cap,
        pct,
      };
    })
    .filter((m) => m.cap > 0 && m.pct < 35)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3);

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Package className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Products &amp; Low Stock
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Catalog &amp; spiral refill alerts
            </p>
          </div>
        </div>
        <Link
          href="/products"
          className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-0.5"
        >
          <span>Catalog</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Product Mini Stats */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Active Products
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-black text-slate-900 dark:text-white">
                {activeProducts}
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                / {totalProducts}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Assigned Spirals
            </span>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="text-xl font-black text-teal-600 dark:text-teal-400">
                {assignedSpirals}
              </span>
              <Layers className="h-3.5 w-3.5 text-teal-500" />
            </div>
          </div>
        </div>
      )}

      {/* Low Stock Machine Alerts */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          <span className="flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
            Low Stock Alerts
          </span>
          <span>{lowStockMachines.length} units</span>
        </div>

        {lowStockMachines.length === 0 ? (
          <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium text-center">
            All machine spirals are well stocked.
          </div>
        ) : (
          <div className="space-y-2">
            {lowStockMachines.map((m) => (
              <Link
                key={m.id}
                href={`/machines/${m.id}`}
                className="block p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 hover:border-amber-500/40 transition"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                    {m.name}
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-[11px]">
                    {m.curr}/{m.cap} ({m.pct}%)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      m.pct < 15 ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Quick Add Product Link */}
      <Link
        href="/products/create"
        className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-teal-500/40 bg-teal-500/5 hover:bg-teal-500/10 text-teal-700 dark:text-teal-300 text-xs font-bold transition"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>Add New Product</span>
      </Link>
    </div>
  );
}
