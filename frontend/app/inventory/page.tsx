'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { MachineIcon } from '../../components/common/MachineIcon';
import { SpiralRowActions } from '../../components/common/SpiralRowActions';
import { vendingService } from '../../services/vending.service';
import {
  isMachineHeartbeatLive,
  isSpringErrorStatus,
  getSpringErrorLabel,
} from '../../lib/constants';
import { MachineSpringItem, ProductItem } from '../../types/vending';
import {
  Layers,
  RefreshCw,
  Package,
  PlusCircle,
  Sliders,
  Send,
  AlertTriangle,
  CheckCircle2,
  X,
  Edit,
  RotateCcw,
  Plus,
  Trash2,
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
  const [editLowStock, setEditLowStock] = useState<number>(2);
  const [editItemNumber, setEditItemNumber] = useState<number>(1);
  const [editPrice, setEditPrice] = useState<number>(5);
  const [editIsEnabled, setEditIsEnabled] = useState<boolean>(true);
  const [editError, setEditError] = useState('');

  // Create & Delete Spiral Modal
  const [createSpringModalOpen, setCreateSpringModalOpen] = useState(false);
  const [newSpringNumber, setNewSpringNumber] = useState<number>(1);
  const [newProductId, setNewProductId] = useState<number | ''>('');
  const [newCapacity, setNewCapacity] = useState<number>(10);
  const [newCurrentStock, setNewCurrentStock] = useState<number>(10);
  const [newLowStock, setNewLowStock] = useState<number>(2);
  const [newItemNumber, setNewItemNumber] = useState<number>(1);
  const [newPrice, setNewPrice] = useState<number>(5);
  const [newIsEnabled, setNewIsEnabled] = useState<boolean>(true);
  const [deleteSpringTarget, setDeleteSpringTarget] = useState<MachineSpringItem | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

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
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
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
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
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

  const resetSpringErrorMutation = useMutation({
    mutationFn: (springId: number) => vendingService.resetSpringError(springId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      showNotice(`Spiral #${updated.spring_number} reset command sent (102).`);
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to reset spiral error.');
    },
  });

  const resetAllErrorsMutation = useMutation({
    mutationFn: (machId: number) => vendingService.resetAllSpringErrors(machId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      showNotice('Reset All command sent (1022: 0). All spirals restored to ready.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Failed to reset all spiral errors.');
    },
  });

  const createSpringMutation = useMutation({
    mutationFn: (payload: Partial<MachineSpringItem>) =>
      vendingService.createSpring(selectedMachineId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', selectedMachineId] });
      setCreateSpringModalOpen(false);
      showNotice('Spiral created after board ACK.');
    },
    onError: (err: any) => {
      setEditError(err.response?.data?.message || 'Board ACK not received. Spiral was not created.');
    },
  });

  const deleteSpringMutation = useMutation({
    mutationFn: (springId: number) => vendingService.deleteSpring(springId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-inventory', selectedMachineId] });
      queryClient.invalidateQueries({ queryKey: ['machine-details', selectedMachineId] });
      setDeleteSpringTarget(null);
      showNotice('Spiral deleted after board ACK.');
    },
    onError: (err: any) => {
      showNotice(err.response?.data?.message || 'Board ACK not received. Spiral was not deleted.');
    },
  });

  const handleOpenEdit = (spring: MachineSpringItem) => {
    setEditingSpring(spring);
    setEditProductId(spring.product_id || '');
    setEditCapacity(spring.capacity);
    setEditCurrentStock(spring.current_stock);
    setEditLowStock(spring.low_stock ?? 2);
    setEditItemNumber(spring.item_number || Math.max(1, spring.spring_number));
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
        low_stock: Number(editLowStock),
        item_number: Number(editItemNumber),
        price: Number(editPrice),
        is_enabled: editIsEnabled,
      },
    });
  };

  const extractItemNumberFromCode = (productCode?: string | null, fallback = 1): number => {
    const digits = String(productCode || '').replace(/\D/g, '');
    if (digits) {
      const parsed = parseInt(digits, 10);
      if (!isNaN(parsed) && parsed >= 1) return parsed;
    }
    return fallback >= 1 ? fallback : 1;
  };

  const currentMachine = machinesData?.items.find((m) => m.id === selectedMachineId);
  const isSingleMode = (inventoryData?.machine?.product_mode || currentMachine?.config?.product_mode) === 'SINGLE';
  const validSprings = (inventoryData?.springs || []).filter((s) => s.spring_number >= 1);
  const errorSprings = validSprings.filter((s) => isSpringErrorStatus(s.status));
  const masterSpiral = validSprings.find((s) => s.spring_number === 1);
  const singleModeHasProduct = Boolean(masterSpiral?.product_id || masterSpiral?.product);

  const isSelectedMachineOnline = Boolean(
    currentMachine &&
      isMachineHeartbeatLive(
        currentMachine.last_heartbeat,
        currentMachine.status,
        currentMachine.config?.heartbeat_time,
        currentTime
      )
  );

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
            {selectedMachineId && isSelectedMachineOnline && (
              <>
                {errorSprings.length > 1 && (
                  <button
                    type="button"
                    onClick={() => resetAllErrorsMutation.mutate(selectedMachineId)}
                    disabled={resetAllErrorsMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider shadow transition disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className={`h-4 w-4 ${resetAllErrorsMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>{resetAllErrorsMutation.isPending ? 'Resetting...' : 'Reset All'}</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    const nextNo = Math.max(0, ...validSprings.map((s) => s.spring_number)) + 1;
                    setNewSpringNumber(nextNo);
                    setNewCapacity(10);
                    setNewCurrentStock(10);
                    setNewLowStock(2);
                    if (isSingleMode && masterSpiral?.product_id) {
                      setNewProductId(masterSpiral.product_id);
                      setNewPrice(Number(masterSpiral.product?.price ?? masterSpiral.price ?? 0));
                      setNewItemNumber(
                        masterSpiral.product?.item_number ??
                          extractItemNumberFromCode(masterSpiral.product?.product_code, nextNo)
                      );
                      setNewIsEnabled(true);
                    } else {
                      setNewProductId('');
                      setNewItemNumber(nextNo);
                      setNewPrice(0);
                      setNewIsEnabled(false);
                    }
                    setEditError('');
                    setCreateSpringModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold uppercase tracking-wider shadow transition cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Spiral</span>
                </button>
                {validSprings.some(
                  (s) =>
                    s.is_enabled &&
                    Boolean(s.product_id || s.product) &&
                    (s.current_stock ?? 0) < (s.capacity ?? 0)
                ) && (
                  <button
                    onClick={() => setRefillConfirmOpen(true)}
                    disabled={refillAllMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white text-xs font-bold uppercase tracking-wider shadow transition disabled:opacity-50 cursor-pointer"
                  >
                    <PlusCircle className="h-4 w-4" />
                    <span>{refillAllMutation.isPending ? 'Waiting ACK...' : 'Refill All Coils'}</span>
                  </button>
                )}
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

        {/* Offline Notice Alert */}
        {currentMachine && !isSelectedMachineOnline && (
          <div className="flex items-center gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-700 dark:text-amber-300 text-xs font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            <span>
              Machine {currentMachine.machine_id} is currently Offline. Add, Configure, Delete, and Refill update actions are only shown when the machine is Online and can acknowledge board commands.
            </span>
          </div>
        )}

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
              <MachineIcon className="h-4 w-4" />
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
                    <th className="py-2.5 px-4 text-center">LOW STOCK</th>
                    <th className="py-2.5 px-4 text-right">UNIT PRICE</th>
                    <th className="py-2.5 px-4 text-center">HARDWARE</th>
                    {isSelectedMachineOnline && <th className="py-2.5 px-4 text-right">ACTIONS</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                  {inventoryData.springs.filter((s) => s.spring_number >= 1).map((spring) => {
                    const fillPct =
                      spring.capacity > 0
                        ? Math.min(100, Math.round((spring.current_stock / spring.capacity) * 100))
                        : 0;
                    const lowThreshold = spring.low_stock ?? 2;
                    const isLowStock = spring.current_stock <= lowThreshold;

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

                        {/* Low Stock Threshold */}
                        <td className="py-3 px-4 text-center font-mono font-bold">
                          <span className={isLowStock ? 'text-red-500' : 'text-amber-600 dark:text-amber-400'}>
                            &le; {lowThreshold} {isLowStock ? '(Low)' : ''}
                          </span>
                        </td>

                        {/* Unit Price */}
                        <td className="py-3 px-4 text-right">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            ₹{Number(spring.price).toFixed(2)}
                          </span>
                        </td>

                        {/* Hardware Status */}
                        <td className="py-3 px-4 text-center">
                          {isSpringErrorStatus(spring.status) ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                              {getSpringErrorLabel(spring.status)}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                spring.is_enabled
                                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {spring.is_enabled ? 'ENABLED' : 'DISABLED'}
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        {isSelectedMachineOnline && (
                          <td className="py-3 px-4 text-right">
                            <SpiralRowActions
                              springNumber={spring.spring_number}
                              hasError={isSpringErrorStatus(spring.status)}
                              isEnabledAndConfigured={Boolean(
                                spring.is_enabled && (spring.product_id || spring.product)
                              )}
                              canReset={true}
                              canRefill={(spring.current_stock ?? 0) < (spring.capacity ?? 0)}
                              canConfigure={
                                !isSingleMode || spring.spring_number === 1 || singleModeHasProduct
                              }
                              canDelete={!isSingleMode || spring.spring_number > 1}
                              isResetting={resetSpringErrorMutation.isPending}
                              isRefilling={refillMutation.isPending}
                              isDeleting={deleteSpringMutation.isPending}
                              onReset={() => resetSpringErrorMutation.mutate(spring.id)}
                              onRefill={() => {
                                setRefillingSpring(spring);
                                setRefillQuantity(spring.current_stock ?? 0);
                              }}
                              onConfigure={() => handleOpenEdit(spring)}
                              onDelete={() => setDeleteSpringTarget(spring)}
                              align="right"
                            />
                          </td>
                        )}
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
                    Assigned Catalog Merchandise {isSingleMode && editingSpring.spring_number > 1 ? '(Synced from Spiral #1)' : ''}
                  </label>
                  <select
                    value={editProductId}
                    disabled={isSingleMode && editingSpring.spring_number > 1}
                    onChange={(e) => {
                      if (isSingleMode && editingSpring.spring_number > 1) return;
                      const val = e.target.value;
                      setEditProductId(val === '' ? '' : Number(val));
                      if (val) {
                        const sel = productsData?.items.find((p) => p.id === Number(val));
                        if (sel) {
                          setEditPrice(Number(sel.price));
                          setEditItemNumber(
                            extractItemNumberFromCode(sel.product_code, editingSpring.spring_number)
                          );
                        }
                      }
                    }}
                    className={`w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl ${
                      isSingleMode && editingSpring.spring_number > 1
                        ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500'
                    }`}
                  >
                    <option value="">-- No Product Assigned --</option>
                    {productsData?.items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.product_code}) - ₹{Number(p.price).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                      Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(parseInt(e.target.value) || 1)}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                      Current Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editCurrentStock}
                      onChange={(e) => setEditCurrentStock(parseInt(e.target.value) || 0)}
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
                      required
                      value={editLowStock}
                      onChange={(e) => setEditLowStock(parseInt(e.target.value) || 0)}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                      Item Number
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={editItemNumber}
                      onChange={(e) => setEditItemNumber(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      required
                      value={editPrice}
                      onChange={(e) => setEditPrice(parseFloat(e.target.value) || 0)}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1.5 whitespace-nowrap">
                      Status
                    </label>
                    <select
                      value={editIsEnabled ? '1' : '0'}
                      onChange={(e) => setEditIsEnabled(e.target.value === '1')}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    >
                      <option value="1">Enabled</option>
                      <option value="0">Disabled</option>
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
                    {updateSpringMutation.isPending ? 'Waiting for Board ACK...' : 'Update Spring'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Create New Spiral Modal */}
        {createSpringModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
                  <Plus className="h-5 w-5" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">Add New Spiral</h3>
                </div>
                <button onClick={() => setCreateSpringModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {editError && (
                <div className="mt-3 p-3 bg-red-900/20 border border-red-500/40 rounded-xl text-red-500 text-xs">
                  {editError}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createSpringMutation.mutate({
                    spring_number: Math.max(1, newSpringNumber),
                    product_id: newProductId === '' ? null : Number(newProductId),
                    capacity: Math.max(1, newCapacity),
                    current_stock: Math.min(newCapacity, Math.max(0, newCurrentStock)),
                    low_stock: Math.max(0, newLowStock),
                    item_number: Math.max(1, newItemNumber),
                    price: Math.max(0, newPrice),
                    is_enabled: newIsEnabled,
                  });
                }}
                className="mt-4 space-y-4 text-xs"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Spiral # (&ge; 1)</label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      required
                      value={newSpringNumber}
                      onChange={(e) => setNewSpringNumber(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">
                      Assigned Product {isSingleMode ? '(From Spiral #1)' : ''}
                    </label>
                    <select
                      value={newProductId}
                      disabled={isSingleMode}
                      onChange={(e) => {
                        if (isSingleMode) return;
                        const val = e.target.value;
                        setNewProductId(val === '' ? '' : Number(val));
                        if (val) {
                          const sel = productsData?.items.find((p) => p.id === Number(val));
                          if (sel) {
                            setNewPrice(Number(sel.price));
                            setNewItemNumber(extractItemNumberFromCode(sel.product_code, newSpringNumber));
                          }
                        }
                      }}
                      className={`w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl ${
                        isSingleMode
                          ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold cursor-not-allowed'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500'
                      }`}
                    >
                      <option value="">
                        {isSingleMode ? '-- Configure Product on Spiral #1 First --' : '-- No Product --'}
                      </option>
                      {productsData?.items.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.product_code}) - ₹{Number(p.price).toFixed(2)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Capacity</label>
                    <input type="number" min={1} required value={newCapacity} onChange={(e) => setNewCapacity(parseInt(e.target.value) || 1)} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Stock</label>
                    <input type="number" min={0} max={newCapacity} required value={newCurrentStock} onChange={(e) => setNewCurrentStock(parseInt(e.target.value) || 0)} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Low Alert</label>
                    <input type="number" min={0} required value={newLowStock} onChange={(e) => setNewLowStock(parseInt(e.target.value) || 0)} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Item Number</label>
                    <input type="number" min={1} required value={newItemNumber} onChange={(e) => setNewItemNumber(Math.max(1, parseInt(e.target.value) || 1))} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Price (₹)</label>
                    <input type="number" step="0.5" min={0} required value={newPrice} onChange={(e) => setNewPrice(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white" />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button type="button" onClick={() => setCreateSpringModalOpen(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-semibold">Cancel</button>
                  <button type="submit" disabled={createSpringMutation.isPending} className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold disabled:opacity-50">
                    {createSpringMutation.isPending ? 'Waiting for Board ACK...' : 'Create Spiral'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Delete Spiral Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteSpringTarget)}
        title={`Delete Spiral #${deleteSpringTarget?.spring_number ?? ''}`}
        message={`Are you sure you want to delete Spiral #${deleteSpringTarget?.spring_number ?? ''}?`}
        confirmText={deleteSpringMutation.isPending ? 'Waiting ACK...' : 'Delete'}
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 className="h-5 w-5" />}
        isLoading={deleteSpringMutation.isPending}
        onConfirm={() => {
          if (deleteSpringTarget) deleteSpringMutation.mutate(deleteSpringTarget.id);
        }}
        onCancel={() => setDeleteSpringTarget(null)}
      />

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
