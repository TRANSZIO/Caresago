'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppLayout } from '../../components/layout/AppLayout';
import { apiClient } from '../../lib/axios';
import TransactionsPage from '../transactions/page';
import { Building2, Plus, Cpu, ShoppingCart, X, Trash2, Edit2, ArrowRightLeft, Search } from 'lucide-react';

interface OfficeFloor {
  id: number;
  floor_name: string;
  floor_number: number;
}

interface Office {
  id: number;
  office_name: string;
  office_code: string;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  status: string;
  floors?: OfficeFloor[];
  _count?: { floors: number; employees: number };
}

interface MachineItem {
  id: number;
  machine_id: string;
  machine_name: string;
  location?: string | null;
  floor_id?: number | null;
  office_visible?: boolean;
  status: string;
  extra_data?: { office_id?: number; office_name?: string; office_code?: string } | null;
  floor?: {
    id: number;
    floor_name: string;
    office?: { id: number; office_name: string; office_code: string };
  } | null;
}

export default function OfficesPage() {
  const [activeTab, setActiveTab] = useState<'office' | 'machines' | 'transactions'>('office');
  const [offices, setOffices] = useState<Office[]>([]);
  const [officeSearch, setOfficeSearch] = useState('');
  const [officeLocationFilter, setOfficeLocationFilter] = useState('ALL');
  const [officeStatusFilter, setOfficeStatusFilter] = useState('ALL');
  const [machineMappingFilter, setMachineMappingFilter] = useState<'ALL' | 'MAPPED' | 'UNMAPPED'>('ALL');
  const [machines, setMachines] = useState<MachineItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Move Machine Modal
  const [movingMachine, setMovingMachine] = useState<MachineItem | null>(null);
  const [destOfficeId, setDestOfficeId] = useState('');
  const [destFloorId, setDestFloorId] = useState('');
  const [destTierIds, setDestTierIds] = useState<string[]>([]);
  const [availableDestTiers, setAvailableDestTiers] = useState<Array<{ tier_id: string; role: string }>>([]);
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState('');

  // Create / Edit Office Modal (Step 3: Office ID, Office Name, City, State)
  const [showModal, setShowModal] = useState(false);
  const [editingOffice, setEditingOffice] = useState<Office | null>(null);
  const [officeCode, setOfficeCode] = useState('');
  const [officeName, setOfficeName] = useState('');
  const [officeCity, setOfficeCity] = useState('');
  const [officeState, setOfficeState] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchOffices = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/offices');
      setOffices(res.data?.data || []);
    } catch {
      setOffices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOffices();
  }, [fetchOffices]);

  const fetchMachines = useCallback(async () => {
    try {
      const res = await apiClient.get('/machines');
      const raw = res.data?.data?.items || res.data?.data?.machines || res.data?.data;
      const list = Array.isArray(raw) ? raw : [];
      setMachines(list.filter((m: MachineItem) => m.office_visible === true));
    } catch {
      setMachines([]);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'machines') {
      fetchMachines();
    }
  }, [activeTab, fetchMachines]);

  const loadDestOfficeTiers = (officeIdStr: string) => {
    if (!officeIdStr) {
      setAvailableDestTiers([]);
      return;
    }
    try {
      const saved = localStorage.getItem(`office_tiers_${officeIdStr}`);
      const parsed = saved ? JSON.parse(saved) : [];
      setAvailableDestTiers(Array.isArray(parsed) ? parsed : []);
    } catch {
      setAvailableDestTiers([]);
    }
  };

  const openMoveModal = (machine: MachineItem) => {
    setMovingMachine(machine);
    const defaultOffice = offices[0];
    setDestOfficeId(defaultOffice ? String(defaultOffice.id) : '');
    setMoveError('');
  };

  const handleMoveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingMachine || !destOfficeId) return;
    setMoving(true);
    setMoveError('');
    try {
      await apiClient.post('/offices/move-machine', {
        machine_id: movingMachine.id,
        destination_office_id: Number(destOfficeId),
      });
      setMovingMachine(null);
      await Promise.all([fetchMachines(), fetchOffices()]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to move machine';
      setMoveError(msg);
    } finally {
      setMoving(false);
    }
  };

  const openCreateModal = () => {
    setEditingOffice(null);
    let maxNum = 0;
    for (const o of offices) {
      if (/^CSO\d+$/i.test(o.office_code)) {
        const num = parseInt(o.office_code.replace(/^CSO/i, ''), 10);
        if (!Number.isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    setOfficeCode(`CSO${String(maxNum + 1).padStart(3, '0')}`);
    setOfficeName('');
    setOfficeCity('');
    setOfficeState('');
    setError('');
    setShowModal(true);
  };

  const openEditModal = (office: Office) => {
    setEditingOffice(office);
    setOfficeCode(office.office_code);
    setOfficeName(office.office_name);
    setOfficeCity(office.location || office.city || '');
    setOfficeState(office.state || '');
    setError('');
    setShowModal(true);
  };

  const handleSaveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        office_code: officeCode.trim().toUpperCase(),
        office_name: (officeName || officeCode).trim(),
        location: officeCity.trim() || null,
        status: editingOffice ? editingOffice.status : 'ACTIVE',
      };
      if (editingOffice) {
        await apiClient.put(`/offices/${editingOffice.id}`, payload);
      } else {
        await apiClient.post('/offices', payload);
      }
      setShowModal(false);
      fetchOffices();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Office ID already exists or failed to save';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleOfficeStatus = async (office: Office) => {
    const nextStatus = office.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await apiClient.put(`/offices/${office.id}`, { status: nextStatus });
      fetchOffices();
    } catch {
      showToast('Failed to update office status', 'error');
    }
  };

  const handleDeleteOffice = async (id: number) => {
    if (!confirm('Delete this office?')) return;
    await apiClient.delete(`/offices/${id}`);
    fetchOffices();
  };

  return (
    <AppLayout>
      {toast && (
        <div
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-5 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white transition-all ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}
      <div className="p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Office</h1>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 text-xs font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Office
          </button>
        </div>

        {/* Tabs: Office | Machine | Transaction */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setActiveTab('office')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition shadow-sm ${
              activeTab === 'office'
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800'
            }`}
          >
            <Building2 className="w-4 h-4" />
            Office
          </button>
          <button
            onClick={() => setActiveTab('machines')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition shadow-sm ${
              activeTab === 'machines'
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800'
            }`}
          >
            <Cpu className="w-4 h-4" />
            Machine
          </button>
          <button
            onClick={() => setActiveTab('transactions')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition shadow-sm ${
              activeTab === 'transactions'
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            Transaction
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'office' && (() => {
          const query = officeSearch.trim().toLowerCase();
          const locationOptions = Array.from(
            new Set(offices.map((o) => (o.location || o.city || '').trim()).filter(Boolean))
          ).sort();
          const filteredOffices = offices.filter((o) => {
            const matchesSearch =
              !query ||
              o.office_code?.toLowerCase().includes(query) ||
              o.office_name?.toLowerCase().includes(query);
            const loc = (o.location || o.city || '').trim();
            const matchesLocation = officeLocationFilter === 'ALL' || loc === officeLocationFilter;
            const matchesStatus = officeStatusFilter === 'ALL' || String(o.status).toUpperCase() === officeStatusFilter;
            return matchesSearch && matchesLocation && matchesStatus;
          });
          const totalOffices = offices.length;
          const totalFloors = offices.reduce((sum, o) => sum + (o._count?.floors ?? o.floors?.length ?? 0), 0);
          const totalEmployees = offices.reduce((sum, o) => sum + (o._count?.employees ?? 0), 0);
          return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <span className="text-slate-500 dark:text-slate-400">Total Offices: </span>
                <span className="font-bold text-slate-900 dark:text-white">{totalOffices}</span>
              </div>
              <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <span className="text-slate-500 dark:text-slate-400">Total Floors: </span>
                <span className="font-bold text-slate-900 dark:text-white">{totalFloors}</span>
              </div>
              <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <span className="text-slate-500 dark:text-slate-400">Total Employees: </span>
                <span className="font-bold text-slate-900 dark:text-white">{totalEmployees}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={officeSearch}
                  onChange={(e) => setOfficeSearch(e.target.value)}
                  placeholder="Search by Office ID or Office Name..."
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {officeSearch && (
                  <button
                    type="button"
                    onClick={() => setOfficeSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={officeLocationFilter}
                onChange={(e) => setOfficeLocationFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-white"
              >
                <option value="ALL">All Locations</option>
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
              <select
                value={officeStatusFilter}
                onChange={(e) => setOfficeStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-white"
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">SN</th>
                  <th className="py-2.5 px-4">Office Name</th>
                  <th className="py-2.5 px-4">Office ID</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      Loading offices...
                    </td>
                  </tr>
                ) : filteredOffices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      <Building2 className="w-6 h-6 mx-auto mb-2 text-gray-400" />
                      {offices.length === 0
                        ? 'No offices yet. Click "+ Add Office" to create one.'
                        : 'No matching offices found.'}
                    </td>
                  </tr>
                ) : (
                  filteredOffices.map((office, idx) => (
                    <tr key={office.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4 text-xs text-gray-600 dark:text-slate-300">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <Link href={`/offices/${office.id}`} className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline capitalize">
                          {office.office_name}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">{office.office_code}</td>
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-100 font-medium capitalize">{office.location || office.city || '-'}</td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => handleToggleOfficeStatus(office)}
                          className={`px-2.5 py-0.5 text-[10px] font-semibold rounded-full border transition cursor-pointer ${
                            office.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200'
                              : 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200'
                          }`}
                          title="Click to toggle Active / Inactive"
                        >
                          {office.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Link href={`/offices/${office.id}`} className="text-xs text-emerald-600 hover:underline">
                            View
                          </Link>
                          <button onClick={() => openEditModal(office)} className="text-gray-400 hover:text-emerald-600">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDeleteOffice(office.id)} className="text-gray-400 hover:text-red-600">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
          </div>
          );
        })()}

        {activeTab === 'machines' && (() => {
          const filteredMachines = machines.filter((m) => {
            const mapped = Boolean(m.floor_id || m.extra_data?.office_id);
            if (machineMappingFilter === 'MAPPED') return mapped;
            if (machineMappingFilter === 'UNMAPPED') return !mapped;
            return true;
          });
          return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={machineMappingFilter}
                onChange={(e) => setMachineMappingFilter(e.target.value as 'ALL' | 'MAPPED' | 'UNMAPPED')}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-white"
              >
                <option value="ALL">All Machines</option>
                <option value="MAPPED">Mapped</option>
                <option value="UNMAPPED">Unmapped</option>
              </select>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 align-middle">
                  <th className="py-2.5 px-4 text-left">SN</th>
                  <th className="py-2.5 px-4 text-left leading-tight">
                    <div>Machine</div>
                    <div>Machine ID</div>
                  </th>
                  <th className="py-2.5 px-4 text-left leading-tight">
                    <div>Assigned Office</div>
                    <div>Office ID</div>
                  </th>
                  <th className="py-2.5 px-4 text-left">Floor</th>
                  <th className="py-2.5 px-4 text-center">Mapping</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                  <th className="py-2.5 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                {filteredMachines.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                      <Cpu className="w-6 h-6 mx-auto mb-1 text-gray-400" />
                      No machines found.
                    </td>
                  </tr>
                ) : (
                  filteredMachines.map((m, idx) => {
                    const isMapped = Boolean(m.floor_id || m.extra_data?.office_id);
                    const assignedOfficeName = m.floor?.office?.office_name || m.extra_data?.office_name || '-';
                    const assignedOfficeCode = m.floor?.office?.office_code || m.extra_data?.office_code || '';
                    const assignedFloorLabel = m.floor?.floor_name || '-';
                    return (
                      <tr key={m.id} className="align-middle hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4 text-xs text-gray-600 dark:text-slate-300">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <Link
                            href={`/machines/${m.id}`}
                            className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                          >
                            {m.machine_name}
                          </Link>
                          <div className="text-xs text-gray-500 dark:text-slate-400">{m.machine_id}</div>
                        </td>
                        <td className="py-3 px-4">
                          {isMapped ? (
                            <>
                              <div className="text-xs font-medium text-gray-700 dark:text-gray-200">
                                {assignedOfficeName}
                              </div>
                              {assignedOfficeCode && (
                                <div className="text-xs text-gray-500">
                                  {assignedOfficeCode}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-xs text-gray-500">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-gray-600 dark:text-gray-300">
                          {assignedFloorLabel}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center justify-center px-2.5 py-0.5 text-xs font-medium rounded-full ${
                              isMapped
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                            }`}
                          >
                            {isMapped ? 'Mapped' : 'Unmapped'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-flex items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                            String(m.status || '').trim().toUpperCase() === 'ONLINE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : String(m.status || '').trim().toUpperCase() === 'OFFLINE'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-gray-100 text-gray-600'
                          }`}>
                            {String(m.status || '').trim().toUpperCase() === 'ONLINE' ? 'Online' : String(m.status || '').trim().toUpperCase() === 'OFFLINE' ? 'Offline' : m.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            disabled={isMapped}
                            onClick={() => openMoveModal(m)}
                            title={isMapped ? 'Already assigned to an office' : 'Click to assign machine to an office'}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg ${
                              isMapped
                                ? 'bg-gray-100 text-gray-500 cursor-not-allowed dark:bg-gray-800 dark:text-gray-400'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            {isMapped ? 'Assigned' : 'Assign'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>
          );
        })()}

        {activeTab === 'transactions' && (
          <TransactionsPage embedded />
        )}

        {/* Move Machine Modal */}
        {movingMachine && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Assign Machine</h2>
                <button onClick={() => setMovingMachine(null)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-900/40 text-xs">
                <p className="font-semibold text-gray-900 dark:text-white">
                  {movingMachine.machine_name} ({movingMachine.machine_id})
                </p>
                <p className="text-gray-500 mt-0.5">
                  Current:{' '}
                  {movingMachine.floor?.office
                    ? `${movingMachine.floor.office.office_name} • ${movingMachine.floor.floor_name}`
                    : 'Unmapped'}
                </p>
              </div>
              {moveError && <div className="p-2 text-xs bg-red-50 text-red-600 rounded">{moveError}</div>}
              <form onSubmit={handleMoveMachine} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Destination Office *</label>
                  <select
                    required
                    value={destOfficeId}
                    onChange={(e) => setDestOfficeId(e.target.value)}
                    className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                  >
                    <option value="">-- Select Office --</option>
                    {offices.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.office_name} ({o.office_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMovingMachine(null)}
                    className="px-4 py-1.5 text-xs border rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={moving}
                    className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {moving ? 'Assigning...' : 'Assign'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Step 3: Create Office Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">{editingOffice ? 'Edit Office' : 'Create Office'}</h2>
                <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {error && <div className="p-2 text-xs bg-red-50 text-red-600 rounded">{error}</div>}
              <form onSubmit={handleSaveOffice} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Office ID
                  </label>
                  <input
                    required
                    readOnly
                    disabled
                    value={officeCode}
                    placeholder="CSO001"
                    className="w-full px-3 py-1.5 border rounded-lg text-xs font-mono bg-gray-50 dark:bg-gray-900 dark:border-gray-700 opacity-75 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Office Name *</label>
                  <input
                    required
                    value={officeName}
                    onChange={(e) => setOfficeName(e.target.value)}
                    placeholder="e.g. Coimbatore"
                    className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Location *</label>
                  <input
                    required
                    value={officeCity}
                    onChange={(e) => setOfficeCity(e.target.value)}
                    placeholder="e.g. Coimbatore, Tamil Nadu"
                    className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Office'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
