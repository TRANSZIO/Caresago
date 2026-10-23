'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { vendingService } from '../../services/vending.service';
import { MachineSpringItem, ProductItem } from '../../types/vending';
import {
  Layers,
  RefreshCw,
  Cpu,
  Package,
  PlusCircle,
  Sliders,
  Send,
  AlertTriangle,
  CheckCircle2,
  X,
  Edit,
  RotateCcw,
} from 'lucide-react';

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const [selectedMachineId, setSelectedMachineId] = useState<number | null>(null);
  const [refillConfirmOpen, setRefillConfirmOpen] = useState(false);

  // Edit spring modal
  const [editingSpring, setEditingSpring] = useState<MachineSpringItem | null>(null);
  const [editProductId, setEditProductId] = useState<number | ''>('');
  const [editCapacity, setEditCapacity] = useState<number>(10);
  const [editCurrentStock, setEditCurrentStock] = useState<number>(0);
  const [editPrice, setEditPrice] = useState<number>(5);
  const [editIsEnabled, setEditIsEnabled] = useState<boolean>(true);
  const [editError, setEditError] = useState('');

  // Refill spring modal
  const [refillingSpring, setRefillingSpring] = useState<MachineSpringItem | null>(null);
  const [refillQuantity, setRefillQuantity] = useState<number>(10);

  // Notification
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Fetch machines list
  const { data: machinesData, isLoading: loadingMachines } = useQuery({
    queryKey: ['machines-inventory-list'],
    queryFn: () => vendingService.listMachines({ limit: 100 }),
  });

  // Default select first machine when available
  React.useEffect(() => {
    if (machinesData?.items && machinesData.items.length > 0 && selectedMachineId === null) {
      setSelectedMachineId(machinesData.items[0].id);
    }
  }, [machinesData, selectedMachineId]);

  // Fetch inventory for selected machine
  const {
    data: inventoryData,
    isLoading: loadingInventory,
    refetch: refetchInventory,
  } = useQuery({
    queryKey: ['machine-inventory', selectedMachineId],
    queryFn: () => (selectedMachineId ? vendingService.getMachineInventory(selectedMachineId) : null),
    enabled: !!selectedMachineId,
  });

  // Fetch products for mapping
  const { data: productsData } = useQuery({
    queryKey: ['products-options'],
    queryFn: () => vendingService.listProducts({ limit: 100, status: 'ACTIVE' }),
  });

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4500);
  };

  const refillMutation = useMutation({
    mutationFn: ({ springId, quantity }: { springId: number; quantity?: number }) =>
      vendingService.refillSpring(springId, quantity),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      setRefillingSpring(null);
      showNotice('Spring coil stock replenished.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to refill coil.');
    },
  });

  const refillAllMutation = useMutation({
    mutationFn: (machId: number) => vendingService.refillAllSprings(machId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      showNotice('All active coils refilled to maximum capacity.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to refill all springs.');
    },
  });

  const updateSpringMutation = useMutation({
    mutationFn: ({ springId, payload }: { springId: number; payload: Partial<MachineSpringItem> }) =>
      vendingService.updateSpring(springId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      setEditingSpring(null);
      showNotice('Spring slot parameters updated.');
    },
    onError: (err: any) => {
      setEditError(err.response?.data?.message || 'Failed to update spring.');
    },
  });

  const syncMqttMutation = useMutation({
    mutationFn: (machId: number) => vendingService.syncMachineConfig(machId),
    onSuccess: () => {
      showNotice('Spring inventory matrix broadcasted to machine via MQTT (topic 1024).');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'MQTT sync request failed.');
    },
  });

  const handleOpenEdit = (spring: MachineSpringItem) => {
    setEditingSpring(spring);
    setEditProductId(spring.product_id || '');
    setEditCapacity(spring.capacity);
    setEditCurrentStock(spring.current_stock);
    setEditPrice(Number(spring.price));
    setEditIsEnabled(spring.is_enabled);
    setEditError('');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpring) return;
    updateSpringMutation.mutate({
      springId: editingSpring.id,
      payload: {
        product_id: editProductId === '' ? null : Number(editProductId),
        capacity: Number(editCapacity),
        current_stock: Number(editCurrentStock),
        price: Number(editPrice),
        is_enabled: editIsEnabled,
      },
    });
  };

  const currentMachine = machinesData?.items.find((m) => m.id === selectedMachineId);

  return (
    <AppLayout>
      <div className="space-y-4">
        {/* Top Header matching coffee_vending */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 shadow-inner">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight m-0">
                Spring Coil Inventory
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                Spiral coil telemetry, item index mapping, stock refills, and remote MQTT synchronization.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedMachineId && (
              <>
                <button
                  onClick={() => setRefillConfirmOpen(true)}
                  disabled={refillAllMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white text-xs font-bold uppercase tracking-wider shadow transition disabled:opacity-50 cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Refill All Coils</span>
                </button>
                <button
                  onClick={() => syncMqttMutation.mutate(selectedMachineId)}
                  disabled={syncMqttMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-teal-600 dark:text-teal-400 hover:border-teal-500 transition shadow-sm disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>Sync MQTT (1024)</span>
                </button>
              </>
            )}
            <button
              onClick={() => refetchInventory()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-500 hover:border-teal-500 transition-all"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Action Notice Alert */}
        {actionNotice && (
          <div className="flex items-center gap-2 p-3 bg-teal-900/30 border border-teal-500/40 rounded-xl text-teal-200 text-xs">
            <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Machine Selector Bar matching coffee_vending */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-md flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-teal-600 dark:text-teal-400 shrink-0">
              <Cpu className="h-4 w-4" />
            </div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
              Select Vending Unit:
            </label>
            <select
              value={selectedMachineId || ''}
              onChange={(e) => setSelectedMachineId(Number(e.target.value))}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 w-full sm:w-72"
            >
              {loadingMachines ? (
                <option value="">Loading machines...</option>
              ) : machinesData?.items && machinesData.items.length > 0 ? (
                machinesData.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machine_name} ({m.machine_id})
                  </option>
                ))
              ) : (
                <option value="">No machines available</option>
              )}
            </select>
          </div>

          {currentMachine && (
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono font-bold text-[11px]">
                Vendor: {currentMachine.vendor_id}
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 font-bold text-[11px]">
                Mode: {currentMachine.config?.product_mode || 'MULTI'} (
                {currentMachine.config?.product_mode === 'SINGLE' ? '151' : '150'})
              </span>
            </div>
          )}
        </div>

        {/* 4 Summary Stat Cards matching coffee_vending metrics */}
        {inventoryData?.summary && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Provisioned Springs
              </span>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                {inventoryData.summary.springCount} Slots
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                System Capacity
              </span>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                {inventoryData.summary.totalCapacity} Units
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Current In-Stock
              </span>
              <div className="text-xl font-black text-teal-600 dark:text-teal-400 mt-1">
                {inventoryData.summary.totalCurrentStock} Units
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Overall Fill Rate
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                    inventoryData.summary.stockPercentage > 50
                      ? 'bg-emerald-500/10 text-emerald-500'
                      : inventoryData.summary.stockPercentage > 20
                      ? 'bg-amber-500/10 text-amber-500'
                      : 'bg-red-500/10 text-red-500'
                  }`}
                >
                  {inventoryData.summary.stockPercentage}%
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 mt-2.5 overflow-hidden">
                <div
                  className={`h-2 rounded-full transition-all ${
                    inventoryData.summary.stockPercentage > 50
                      ? 'bg-emerald-500'
                      : inventoryData.summary.stockPercentage > 20
                      ? 'bg-amber-500'
                      : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, inventoryData.summary.stockPercentage)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Coil Slots Table View */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <div className="overflow-x-auto">
            {loadingInventory ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                <RefreshCw className="h-7 w-7 animate-spin text-teal-500" />
                <span className="text-xs font-medium">Loading spring telemetry...</span>
              </div>
            ) : !inventoryData?.springs || inventoryData.springs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
                <Layers className="h-12 w-12 text-slate-300 dark:text-slate-700" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Springs Configured</p>
                <p className="text-xs text-slate-500 max-w-sm text-center">
                  Select another machine or provision spring slots from the machines page.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 text-center w-14">COIL</th>
                    <th className="py-2.5 px-4">ASSIGNED PRODUCT</th>
                    <th className="py-2.5 px-4 text-center">VMC INDEX</th>
                    <th className="py-2.5 px-4">STOCK TELEMETRY</th>
                    <th className="py-2.5 px-4 text-right">UNIT PRICE</th>
                    <th className="py-2.5 px-4 text-center">HARDWARE</th>
                    <th className="py-2.5 px-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                  {inventoryData.springs.map((spring) => {
                    const fillPct =
                      spring.capacity > 0
                        ? Math.round((spring.current_stock / spring.capacity) * 100)
                        : 0;

                    return (
                      <tr
                        key={spring.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* Coil Number Badge */}
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 font-black text-xs border border-teal-500/20">
                            #{spring.spring_number}
                          </span>
                        </td>

                        {/* Assigned Product */}
                        <td className="py-3 px-4">
                          {spring.product ? (
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-teal-500 shrink-0">
                                <Package className="h-3.5 w-3.5" />
                              </div>
                              <div className="flex flex-col">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {spring.product.name}
                                </span>
                                <span className="text-[10px] font-mono font-bold text-slate-400">
                                  {spring.product.product_code}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Unlinked (Empty Slot)</span>
                          )}
                        </td>

                        {/* VMC Index */}
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          Item #{spring.item_number || spring.spring_number}
                        </td>

                        {/* Stock Telemetry & Progress Bar */}
                        <td className="py-3 px-4 min-w-[180px]">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-800 dark:text-slate-200">
                                {spring.current_stock} / {spring.capacity} Units
                              </span>
                              <span className="font-bold text-slate-500">{fillPct}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-1.5 rounded-full transition-all ${
                                  fillPct > 50
                                    ? 'bg-emerald-500'
                                    : fillPct > 20
                                    ? 'bg-amber-500'
                                    : 'bg-red-500'
                                }`}
                                style={{ width: `${Math.min(100, fillPct)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Unit Price */}
                        <td className="py-3 px-4 text-right">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            ₹{Number(spring.price).toFixed(2)}
                          </span>
                        </td>

                        {/* Hardware Status */}
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              spring.is_enabled
                                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {spring.is_enabled ? 'ENABLED' : 'DISABLED'}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRefillingSpring(spring);
                                setRefillQuantity(spring.capacity);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/10 hover:bg-teal-500 text-teal-600 dark:text-teal-400 hover:text-white border border-teal-500/20 text-[11px] font-bold transition"
                            >
                              <PlusCircle className="h-3 w-3" />
                              <span>Refill</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(spring)}
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                              title="Configure Slot"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Refill Single Coil Modal */}
        {refillingSpring && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl p-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-emerald-500">
                  <PlusCircle className="h-5 w-5" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Refill Coil #{refillingSpring.spring_number}
                  </h3>
                </div>
                <button onClick={() => setRefillingSpring(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                  <div>Current Stock: <span className="font-bold text-slate-900 dark:text-white">{refillingSpring.current_stock}</span></div>
                  <div>Maximum Capacity: <span className="font-bold text-slate-900 dark:text-white">{refillingSpring.capacity}</span></div>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Set Replenished Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={refillingSpring.capacity}
                    value={refillQuantity}
                    onChange={(e) => setRefillQuantity(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRefillingSpring(null)}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={refillMutation.isPending}
                    onClick={() =>
                      refillMutation.mutate({
                        springId: refillingSpring.id,
                        quantity: refillQuantity,
                      })
                    }
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold disabled:opacity-50 transition shadow"
                  >
                    {refillMutation.isPending ? 'Saving...' : 'Apply Stock'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Configure Spring Slot Modal */}
        {editingSpring && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
                  <Sliders className="h-5 w-5" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Configure Coil #{editingSpring.spring_number}
                  </h3>
                </div>
                <button onClick={() => setEditingSpring(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {editError && (
                <div className="mt-3 p-3 bg-red-900/20 border border-red-500/40 rounded-xl text-red-500 text-xs">
                  {editError}
                </div>
              )}

              <form onSubmit={handleEditSubmit} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                    Assigned Catalog Merchandise
                  </label>
                  <select
                    value={editProductId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditProductId(val === '' ? '' : Number(val));
                      if (val) {
                        const sel = productsData?.items.find((p) => p.id === Number(val));
                        if (sel) setEditPrice(Number(sel.price));
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="">-- No Product Assigned --</option>
                    {productsData?.items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.product_code}) - ₹{Number(p.price).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Max Coil Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(parseInt(e.target.value) || 1)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Current Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editCurrentStock}
                      onChange={(e) => setEditCurrentStock(parseInt(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Dispense Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      required
                      value={editPrice}
                      onChange={(e) => setEditPrice(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Hardware Enablement
                    </label>
                    <select
                      value={editIsEnabled ? '1' : '0'}
                      onChange={(e) => setEditIsEnabled(e.target.value === '1')}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    >
                      <option value="1">Enabled (Active)</option>
                      <option value="0">Disabled (Deactivated)</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditingSpring(null)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateSpringMutation.isPending}
                    className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold disabled:opacity-50 transition shadow"
                  >
                    {updateSpringMutation.isPending ? 'Updating...' : 'Update Spring'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Refill All Coils Confirmation Modal */}
      <ConfirmModal
        isOpen={refillConfirmOpen}
        title="Refill All Coils"
        message={`Are you sure you want to refill all spiral coils for machine "${currentMachine?.machine_id || ''}" to 100% capacity?`}
        confirmText="Refill 100%"
        cancelText="Cancel"
        variant="primary"
        icon={<PlusCircle className="h-5 w-5" />}
        isLoading={refillAllMutation.isPending}
        onConfirm={() => {
          if (selectedMachineId) {
            refillAllMutation.mutate(selectedMachineId, {
              onSettled: () => setRefillConfirmOpen(false),
            });
          }
        }}
        onCancel={() => setRefillConfirmOpen(false)}
      />
    </AppLayout>
  );
}
