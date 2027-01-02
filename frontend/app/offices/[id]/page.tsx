'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as XLSX from 'xlsx';
import { AppLayout } from '../../../components/layout/AppLayout';
import { apiClient } from '../../../lib/axios';
import {
  ArrowLeft,
  Download,
  Upload,
  Trash2,
  Plus,
  Layers,
  Cpu,
  Users,
  Activity,
  Award,
  ShoppingCart,
  FileSpreadsheet,
  Edit2,
} from 'lucide-react';

interface FloorMachine {
  id: number;
  machine_id: string;
  machine_name: string;
  status: string;
}

interface Floor {
  id: number;
  floor_name: string;
  floor_number: number;
  status: string;
  machines?: FloorMachine[];
}

interface Employee {
  id: number;
  employee_id: string;
  employee_name: string;
  floor_id?: number | null;
  machine_id?: number | null;
  tier?: string | null;
  designation?: string | null;
  daily_limit: number;
  monthly_limit: number;
  monthly_bonus?: number;
  carried_forward_bonus?: number;
  yearly_limit: number;
}

interface OfficeDetail {
  id: number;
  office_name: string;
  office_code: string;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  status: string;
  floors?: Floor[];
  employees?: Employee[];
}

interface TierItem {
  tier: string;
  tier_id: string;
  role: string;
  daily: number;
}

interface OfficeTransaction {
  id: number;
  transaction_id?: string;
  amount?: number;
  status?: string;
  created_at?: string;
  machine?: { machine_id: string; machine_name: string };
}

const ROLE_DAILY_MAP: Record<string, number> = {
  Trainee: 1,
  Intern: 1,
  'Junior Staff': 2,
  Staff: 2,
  'Senior Staff': 3,
  'Team Lead': 4,
  'Assistant Manager': 5,
  'Deputy Manager': 6,
  Manager: 7,
  'Senior Manager': 8,
  'General Manager': 9,
  Director: 10,
  'Operations Head': 11,
  VP: 12,
  CEO: 15,
};

export default function OfficeDetailPage() {
  const params = useParams();
  const officeId = Number(params.id);

  const [office, setOffice] = useState<OfficeDetail | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [machines, setMachines] = useState<
    Array<{
      id: number;
      machine_id: string;
      machine_name: string;
      floor_id?: number | null;
      office_visible?: boolean;
      status: string;
      extra_data?: { office_id?: number; tier_ids?: string[] } | null;
    }>
  >([]);
  const [transactions, setTransactions] = useState<OfficeTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'tier' | 'floor' | 'machine' | 'employee'>('overview');

  // Tier state
  const [tiers, setTiers] = useState<TierItem[]>([]);
  const [showTierModal, setShowTierModal] = useState(false);
  const [editingTierId, setEditingTierId] = useState<string | null>(null);
  const [tierName, setTierName] = useState('Tier 1');
  const [tierRole, setTierRole] = useState('Staff');
  const [tierRoles, setTierRoles] = useState<string[]>(['Staff']);

  // Floor state
  const [showFloorModal, setShowFloorModal] = useState(false);
  const [editingFloor, setEditingFloor] = useState<Floor | null>(null);
  const [floorName, setFloorName] = useState('');
  const [selectedFloorMachines, setSelectedFloorMachines] = useState<{
    floorName: string;
    machines: Array<{ id: number; machine_id: string; machine_name: string }>;
  } | null>(null);

  // Machine state
  const [showMachineModal, setShowMachineModal] = useState(false);
  const [assignMachineIds, setAssignMachineIds] = useState<string[]>([]);
  const [assignFloorId, setAssignFloorId] = useState('');
  const [assignTierIds, setAssignTierIds] = useState<string[]>([]);
  const [editingMachine, setEditingMachine] = useState<{
    id: number;
    machine_id: string;
    machine_name: string;
    floor_id?: number | null;
    extra_data?: { tier_ids?: string[] } | null;
  } | null>(null);
  const [editingMachineFloorId, setEditingMachineFloorId] = useState('');
  const [editingMachineTierIds, setEditingMachineTierIds] = useState<string[]>([]);
  const [selectedMachineTierInfo, setSelectedMachineTierInfo] = useState<{
    machineName: string;
    machineId: string;
    tierIds: string[];
  } | null>(null);

  // Employee popup & bulk delete state
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [empTierId, setEmpTierId] = useState('');
  const [empFloorId, setEmpFloorId] = useState('');
  const [empMachineId, setEmpMachineId] = useState('');
  const [empFloorMachines, setEmpFloorMachines] = useState<Array<{ id: number; machine_id: string; machine_name: string }>>([]);
  const [empRole, setEmpRole] = useState('');
  const [dailyLimit, setDailyLimit] = useState('0');
  const [monthlyLimit, setMonthlyLimit] = useState('0');
  const [bonus, setBonus] = useState('0');
  const [carriedForwardBonus, setCarriedForwardBonus] = useState('0');
  const [yearlyLimit, setYearlyLimit] = useState('0');
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [employeeTierFilter, setEmployeeTierFilter] = useState('All');
  const [employeeRoleFilter, setEmployeeRoleFilter] = useState('All');
  const [employeeFloorFilter, setEmployeeFloorFilter] = useState('All');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [showReportFormatMenu, setShowReportFormatMenu] = useState(false);
  const [reportFormat, setReportFormat] = useState<'excel' | 'pdf'>('excel');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const calcMonthDays = () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  };
  const calcYearDays = () => {
    const y = new Date().getFullYear();
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
  };

  const fetchDetail = useCallback(async () => {
    console.log('OFFICE FETCH START:', officeId);
    try {
      setLoading(true);
      const [oRes, eRes, mRes] = await Promise.all([
        apiClient.get(`/offices/${officeId}`),
        apiClient.get('/employees', { params: { office_id: officeId } }),
        apiClient.get('/machines'),
      ]);
      const oData = oRes.data?.data || null;
      setOffice(oData);
      setEmployees(eRes.data?.data || []);
      const rawM = mRes.data?.data?.items || mRes.data?.data?.machines || mRes.data?.data;
      console.log('OFFICE MACHINE API DEBUG:', Array.isArray(rawM) ? rawM.map((m: any) => ({
        id: m.id,
        machine_name: m.machine_name,
        office_visible: m.office_visible,
        floor_id: m.floor_id,
      })) : rawM);
      setMachines(Array.isArray(rawM) ? rawM : []);

      try {
        const savedTiers = localStorage.getItem(`office_tiers_${officeId}`);
        const loadedTiers: TierItem[] = savedTiers ? JSON.parse(savedTiers) : [];

        setTiers(loadedTiers);

        // Migrate existing Tier IDs to T001, T002, T003...
        const tierIdMap: Record<string, string> = {};
        loadedTiers.forEach((tier, index) => {
          tierIdMap[tier.tier_id] = `T${String(index + 1).padStart(3, '0')}`;
        });

        const migrationNeeded = loadedTiers.some(
          (tier) => tierIdMap[tier.tier_id] !== tier.tier_id
        );

        if (migrationNeeded) {
          const migratedTiers = loadedTiers.map((tier) => ({
            ...tier,
            tier_id: tierIdMap[tier.tier_id],
          }));


          const currentEmployees = eRes.data?.data || [];
          const currentMachines = Array.isArray(rawM) ? rawM : [];

          try {
            await Promise.all([
              ...currentEmployees
                .filter((emp: any) => tierIdMap[emp.tier] && tierIdMap[emp.tier] !== emp.tier)
                .map((emp: any) =>
                  apiClient.put(`/employees/${emp.id}`, {
                    tier: tierIdMap[emp.tier],
                  })
                ),

              ...currentMachines
                .filter((machine: any) =>
                  Array.isArray(machine.extra_data?.tier_ids) &&
                  machine.extra_data.tier_ids.some(
                    (tierId: string) => tierIdMap[tierId] && tierIdMap[tierId] !== tierId
                  )
                )
                .map((machine: any) =>
                  apiClient.put(`/machines/${machine.id}`, {
                    extra_data: {
                      ...(machine.extra_data || {}),
                      tier_ids: machine.extra_data.tier_ids.map(
                        (tierId: string) => tierIdMap[tierId] || tierId
                      ),
                    },
                  })
                ),
            ]);

            localStorage.setItem(
              `office_tiers_${officeId}`,
              JSON.stringify(migratedTiers)
            );
            setTiers(migratedTiers);

            setEmployees(
              currentEmployees.map((emp: any) => ({
                ...emp,
                tier: tierIdMap[emp.tier] || emp.tier,
              }))
            );

            setMachines(
              currentMachines.map((machine: any) => ({
                ...machine,
                extra_data: machine.extra_data
                  ? {
                      ...machine.extra_data,
                      tier_ids: Array.isArray(machine.extra_data.tier_ids)
                        ? machine.extra_data.tier_ids.map(
                            (tierId: string) => tierIdMap[tierId] || tierId
                          )
                        : machine.extra_data.tier_ids,
                    }
                  : machine.extra_data,
              }))
            );

            console.log('Office Tier ID migration completed:', tierIdMap);
          } catch (migrationError) {
            console.error(
              'Tier ID migration failed. Existing local Tier data was preserved:',
              migrationError
            );
            showToast('Tier ID migration failed. Please check the console and try again.', 'error');
          }
        }
      } catch (storageError) {
        console.error('Office Tier localStorage error:', storageError);
      }
    } catch (err) {
      console.error('OFFICE FETCH ERROR:', err);
      setOffice(null);
    } finally {
      setLoading(false);
    }
  }, [officeId]);

  useEffect(() => {
    if (officeId) fetchDetail();
  }, [officeId, fetchDetail]);

  const handleToggleOfficeStatus = async () => {
    if (!office) return;
    const nextStatus = office.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await apiClient.put(`/offices/${office.id}`, { status: nextStatus });
    setOffice({ ...office, status: nextStatus });
  };

  const autoFloorNumber = (office?.floors || []).reduce(
    (max, floor) => Math.max(max, Number(floor.floor_number) || 0),
    0
  ) + 1;
  const autoFloorId = `FL${String(autoFloorNumber).padStart(3, '0')}`;

  const autoTierId = `T${String(
    tiers.reduce((max, t) => {
      const match = t.tier_id.match(/^T(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0) + 1
  ).padStart(3, '0')}`;

  const handleSaveTier = (e: React.FormEvent) => {
    e.preventDefault();
    const rolesList = tierRoles.length > 0 ? tierRoles : [tierRole];
    const rolesStr = rolesList.join(', ');
    const dailyVal = ROLE_DAILY_MAP[rolesList[0]] ?? 2;

    if (editingTierId) {
      const next = tiers.map((t) =>
        t.tier_id === editingTierId ? { ...t, tier: tierName.trim(), role: rolesStr, daily: dailyVal } : t
      );
      setTiers(next);
      localStorage.setItem(`office_tiers_${officeId}`, JSON.stringify(next));
      setEditingTierId(null);
      setShowTierModal(false);
      return;
    }
    if (tiers.some((t) => t.tier_id === autoTierId)) {
      showToast(`Tier ID ${autoTierId} already exists for this office!`, 'error');
      return;
    }
    const next = [...tiers, { tier: tierName.trim(), tier_id: autoTierId, role: rolesStr, daily: dailyVal }];
    setTiers(next);
    localStorage.setItem(`office_tiers_${officeId}`, JSON.stringify(next));
    setShowTierModal(false);
  };

  const handleSaveFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!floorName.trim()) return;

    try {
      if (editingFloor) {
        await apiClient.put(`/floors/${editingFloor.id}`, {
          floor_name: floorName.trim(),
        });
      } else {
        await apiClient.post('/floors', {
          office_id: officeId,
          floor_name: floorName.trim(),
          floor_number: autoFloorNumber,
          status: 'ACTIVE',
        });
      }

      setFloorName('');
      setEditingFloor(null);
      setShowFloorModal(false);
      await fetchDetail();
    } catch (error) {
      console.error('Floor save failed:', error);
      showToast('Unable to save floor. Please try again.', 'error');
    }
  };

  const handleAssignMachine = async (e: React.FormEvent) => {
    e.preventDefault();

    if (assignMachineIds.length === 0) {
      showToast('Please select at least one machine.', 'error');
      return;
    }

    if (!assignFloorId) {
      showToast('Please select a Floor ID.', 'error');
      return;
    }

    if (assignTierIds.length === 0) {
      showToast('Please select at least one Accessibility option.', 'error');
      return;
    }

    await Promise.all(
      assignMachineIds.map((machineIdStr) => {
        const selectedM = machines.find((m) => m.id === Number(machineIdStr));

        return apiClient.put(`/machines/${machineIdStr}`, {
          floor_id: Number(assignFloorId),
          office_visible: true,
          extra_data: {
            ...(selectedM?.extra_data || {}),
            office_id: officeId,
            tier_ids: assignTierIds,
          },
        });
      })
    );

    setAssignMachineIds([]);
    setAssignTierIds([]);
    setShowMachineModal(false);
    fetchDetail();
  };

  const handleSaveMachineTiers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMachine) return;
    await apiClient.put(`/machines/${editingMachine.id}`, {
      floor_id: editingMachineFloorId ? Number(editingMachineFloorId) : null,
      extra_data: {
        ...(editingMachine.extra_data || {}),
        tier_ids: editingMachineTierIds,
      },
    });
    setEditingMachine(null);
    fetchDetail();
  };

  const handleRemoveMachine = async (machineId: number) => {
    if (!confirm('Remove this machine from the office?')) return;

    const machine = machines.find((m) => m.id === machineId);

    try {
      const response = await apiClient.put(`/machines/${machineId}`, {
        floor_id: null,
        office_visible: true,
        extra_data: {
          ...((machine?.extra_data || {}) as Record<string, unknown>),
          office_id: null,
          office_name: null,
          office_code: null,
          tier_ids: [],
        },
      });

      console.log('REMOVE MACHINE SUCCESS:', response.status, response.data);
      showToast('Machine removed successfully.', 'success');
      await fetchDetail();
    } catch (error: unknown) {
      const err = error as {
        response?: { status?: number; data?: { message?: string } };
        message?: string;
      };

      console.error('REMOVE MACHINE FAILED:', err.response?.status, err.response?.data || err.message);

      showToast(
        err.response?.data?.message ||
        `Machine removal failed. Status: ${err.response?.status || 'Network Error'}. Check console.`,
        'error'
      );
    }
  };

  useEffect(() => {
    if (!showEmpModal || !officeId || !empFloorId) {
      setEmpFloorMachines([]);
      return;
    }
    apiClient
      .get('/employees/floor-machines', { params: { office_id: officeId, floor_id: empFloorId } })
      .then((res) => {
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setEmpFloorMachines(list);
      })
      .catch(() => {
        setEmpFloorMachines(
          officeMachines.filter((m) => m.floor_id === Number(empFloorId))
        );
      });
  }, [showEmpModal, officeId, empFloorId]);

  const handleSelectEmpTier = (tid: string) => {
    setEmpTierId(tid);
    const found = tiers.find((t) => t.tier_id === tid);
    const r = found?.role || 'Staff';
    const d = found?.daily ?? 0;
    setEmpRole(r);
    setDailyLimit(String(d));
    setMonthlyLimit(String(d * calcMonthDays()));
    setYearlyLimit(String(d * calcYearDays() + Number(bonus || 0) * 12));
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId.trim()) return;
    setSubmitting(true);
    try {
      const payload = {
        employee_id: employeeId.trim(),
        employee_name: (employeeName || employeeId).trim(),
        office_id: officeId,
        floor_id: empFloorId ? Number(empFloorId) : null,
        machine_id: empMachineId && empMachineId !== 'ALL' ? Number(empMachineId) : null,
        tier: empTierId || 'Tier 1',
        designation: empRole || 'Staff',
        daily_limit: Number(dailyLimit || 0),
        monthly_limit: Number(monthlyLimit || 0),
        monthly_bonus: Number(bonus || 0),
        yearly_limit: Number(yearlyLimit || 0),
      };
      if (editingEmp) {
        await apiClient.put(`/employees/${editingEmp.id}`, payload);
      } else {
        await apiClient.post('/employees', payload);
      }
      setShowEmpModal(false);
      setEditingEmp(null);
      setEmployeeId('');
      setEmployeeName('');
      setEmpFloorId('');
      setEmpMachineId('');
      fetchDetail();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save employee';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEmployee = async (id: number) => {
    if (!confirm('Delete this employee?')) return;
    await apiClient.delete(`/employees/${id}`);
    setSelectedEmpIds((prev) => prev.filter((x) => x !== id));
    fetchDetail();
  };

  const handleBulkDeleteEmployees = async () => {
    if (selectedEmpIds.length === 0) return;
    if (!confirm(`Delete ${selectedEmpIds.length} selected employee(s)?`)) return;
    await apiClient.post('/employees/bulk-delete', { ids: selectedEmpIds });
    setSelectedEmpIds([]);
    fetchDetail();
  };

  const handleDownloadReport = () => {
    const code = office?.office_code || 'OFF-01';
    const rows = filteredEmployees.map((emp, idx) => {
      const tier = tiers.find((t) => t.tier_id === emp.tier);
      return {
        SN: idx + 1,
        'Office ID': code,
        'Employee ID': emp.employee_id,
        'Employee Name': emp.employee_name,
        Tier: emp.tier || 'Tier 1',
        Role: tier?.role || emp.designation || 'Staff',
        'Daily Limit': emp.daily_limit ?? 0,
        'Monthly Limit': emp.monthly_limit ?? 0,
        'Monthly Bonus': emp.monthly_bonus ?? 0,
        'Yearly Limit': emp.yearly_limit ?? 0,
      };
    });

    if (reportFormat === 'excel') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Employees');
      XLSX.writeFile(wb, `${code}_employee_report.xlsx`);
      setShowReportFormatMenu(false);
      return;
    }

    const escapeHtml = (value: unknown) =>
      String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      }[char] || char));

    const columns = Object.keys(rows[0] || {
      SN: '', 'Office ID': '', 'Employee ID': '', 'Employee Name': '', Tier: '',
      Role: '', 'Daily Limit': '', 'Monthly Limit': '',
      'Monthly Bonus': '', 'Yearly Limit': '',
    });

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('Please allow pop-ups to download the PDF report.', 'error');
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${escapeHtml(code)} Employee Report</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #222; }
          h2 { margin-bottom: 6px; }
          p { color: #555; font-size: 12px; margin: 3px 0; }
          .meta { margin-bottom: 16px; }
          table { width: 100%; border-collapse: collapse; font-size: 10px; }
          th, td { border: 1px solid #ccc; padding: 7px; text-align: left; }
          th { background: #eee; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(code)} - Employee Report</h2>
        <div class="meta">
          <p><strong>Office Name:</strong> ${escapeHtml(office?.office_name || '-')} &nbsp;|&nbsp; <strong>Location:</strong> ${escapeHtml(office?.location || office?.city || '-')}</p>
          <p><strong>No. of Floors:</strong> ${office?.floors?.length ?? 0} &nbsp;|&nbsp; <strong>Machines Installed:</strong> ${officeMachines.length} &nbsp;|&nbsp; <strong>Total Employees:</strong> ${rows.length}</p>
        </div>
        <table>
          <thead><tr>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
          <tbody>
            ${rows.map((row) => `<tr>${columns.map((c) => `<td>${escapeHtml(row[c as keyof typeof row])}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    setShowReportFormatMenu(false);
  };

  const handleDownloadTemplate = async () => {
    const code = office?.office_code || 'OFF-01';
    const officeTiers = (tiers.length > 0 ? tiers : [{ tier_id: `Tier1-${code}`, role: 'Staff', daily: 2 }]).map((t) => ({
      tier_id: t.tier_id,
      role: t.role,
      daily_limit: t.daily,
      monthly_limit: t.daily * calcMonthDays(),
      yearly_limit: t.daily * calcYearDays(),
    }));
    const res = await apiClient.post('/employees/template', { tiers: officeTiers }, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${code}_employee_template.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
    const validRows = parsed.filter((r) => r.employee_id && r.employee_name);
    if (validRows.length === 0) {
      showToast('No valid rows found (employee_id and employee_name are required).', 'error');
      return;
    }
    const enriched = validRows.map((r) => {
      const tid = String(r.tier_id || r.tier || '');
      const matchedTier = tiers.find((t) => t.tier_id === tid);
      const d = matchedTier?.daily ?? Number(r.daily_limit || 2);
      const b = Number(r.bonus || r.monthly_bonus || 0);
      return {
        ...r,
        office_id: officeId,
        tier: tid || 'Tier 1',
        role: matchedTier?.role || r.role || 'Staff',
        daily_limit: d,
        monthly_limit: Number(r.monthly_limit || d * calcMonthDays()),
        monthly_bonus: b,
        yearly_limit: Number(r.yearly_limit || (d * calcYearDays() + b * 12)),
      };
    });
    await apiClient.post('/employees/bulk-import', { employees: enriched });
    fetchDetail();
  };

  const officeFloorIds = new Set((office?.floors || []).map((f) => f.id));
  const officeMachines = machines.filter(
    (m) =>
      m.office_visible === true &&
      Boolean(m.floor_id && officeFloorIds.has(m.floor_id)) &&
      (m.extra_data?.tier_ids?.length ?? 0) > 0
  );
  const availableMachines = machines.filter(
    (m) =>
      m.office_visible === true &&
      String(m.extra_data?.office_id) === String(officeId) &&
      !m.floor_id
  );

  const filteredEmployees = employees.filter((emp) => {
    const search = employeeSearch.trim().toLowerCase();
    const matchedTier = tiers.find((t) => t.tier_id === emp.tier);
    const role = matchedTier?.role || emp.designation || '';

    const matchesSearch =
      !search ||
      emp.employee_name.toLowerCase().includes(search) ||
      emp.employee_id.toLowerCase().includes(search);

    const tierConnectedFloorIds = emp.tier
      ? Array.from(
          new Set(
            officeMachines
              .filter((m) => m.floor_id && (m.extra_data?.tier_ids || []).includes(emp.tier || ''))
              .map((m) => String(m.floor_id))
          )
        )
      : [];
    const matchesFloor =
      employeeFloorFilter === 'All' ||
      (tierConnectedFloorIds.length > 0
        ? tierConnectedFloorIds.includes(employeeFloorFilter)
        : String(emp.floor_id || '') === employeeFloorFilter);

    return (
      matchesSearch &&
      (employeeTierFilter === 'All' || emp.tier === employeeTierFilter) &&
      (employeeRoleFilter === 'All' || role.split(',').map((r) => r.trim()).includes(employeeRoleFilter)) &&
      matchesFloor
    );
  });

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
        <Link href="/offices" className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-emerald-600">
          <ArrowLeft className="w-4 h-4" />
          Back to Office
        </Link>

        {loading ? (
          <div className="text-center py-10 text-sm text-gray-500">Loading...</div>
        ) : !office ? (
          <div className="text-center py-10 text-sm text-gray-500">Office not found.</div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-white capitalize">{office.office_name}</h1>
                <p className="text-xs text-gray-500">
                  Office ID: {office.office_code} • <span className="capitalize">{office.location || office.city || 'No location'}</span>
                </p>
              </div>
              <button
                onClick={handleToggleOfficeStatus}
                className={`px-3 py-1 text-xs font-semibold rounded-full border transition cursor-pointer ${
                  office.status === 'ACTIVE'
                    ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                    : 'bg-red-100 text-red-700 border-red-200'
                }`}
                title="Toggle Office Active / Inactive"
              >
                {office.status === 'ACTIVE' ? 'Active' : 'Inactive'}
              </button>
            </div>

            {/* Overview | Tier | Floor | Machine | Employee | Transactions */}
            <div className="flex items-center gap-5 border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
              {[
                { key: 'overview', label: 'Overview', icon: Activity },
                { key: 'tier', label: 'Tier', icon: Award },
                { key: 'floor', label: 'Floor', icon: Layers },
                { key: 'machine', label: 'Machine', icon: Cpu },
                { key: 'employee', label: 'Employee', icon: Users },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    onClick={() => setActiveTab(t.key as typeof activeTab)}
                    className={`inline-flex items-center gap-1.5 pb-2.5 text-sm font-medium border-b-2 transition shrink-0 ${
                      activeTab === t.key
                        ? 'border-emerald-600 text-emerald-600'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Overview */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 transition-shadow duration-200 hover:shadow-md dark:hover:shadow-slate-950/40">
                    <p className="text-xs text-gray-500">Total Floors</p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{office.floors?.length ?? 0}</p>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 transition-shadow duration-200 hover:shadow-md dark:hover:shadow-slate-950/40">
                    <p className="text-xs text-gray-500">Total Machines</p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{officeMachines.length}</p>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 transition-shadow duration-200 hover:shadow-md dark:hover:shadow-slate-950/40">
                    <p className="text-xs text-gray-500">Total Employees</p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{employees.length}</p>
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Office Details</h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                    <div className="flex justify-between py-2 border-b border-gray-100 dark:border-gray-700">
                      <span className="text-gray-500">Office Name</span>
                      <span className="font-semibold text-gray-900 dark:text-white">{office.office_name}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-gray-100 dark:border-gray-700">
                      <span className="text-gray-500">Office ID</span>
                      <span className="font-mono font-semibold text-gray-900 dark:text-white">{office.office_code}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-gray-100 dark:border-gray-700 sm:col-span-2">
                      <span className="text-gray-500">Location</span>
                      <span className="font-medium text-gray-900 dark:text-white">{office.location || office.city || '-'}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Tier Management */}
            {activeTab === 'tier' && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Office Tiers</h2>
                  <button
                    onClick={() => {
                      setEditingTierId(null);
                      setTierName('Tier 1');
                      setTierRole('Staff');
                      setTierRoles(['Staff']);
                      setShowTierModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Tier
                  </button>
                </div>
                {tiers.length === 0 ? (
                  <p className="text-xs text-gray-400">No tiers created yet. Click &quot;Add Tier&quot; to create one.</p>
                ) : (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 ">SN</th>
                          <th className="py-2.5 px-4 ">Tier ID</th>
                          <th className="py-2.5 px-4 ">Tier</th>
                          <th className="py-2.5 px-4 ">Role</th>
                          <th className="py-2.5 px-4 ">Daily Limit</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                        {tiers.map((t, idx) => (
                          <tr key={t.tier_id}>
                            <td className="py-3 px-4 text-gray-500">{idx + 1}</td>
                            <td className="py-3 px-4 font-mono font-semibold">{t.tier_id}</td>
                            <td className="py-3 px-4 ">{t.tier}</td>
                            <td className="py-3 px-4 ">{t.role}</td>
                            <td className="py-3 px-4 text-emerald-600 font-medium">{t.daily}/day</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => {
                                  setEditingTierId(t.tier_id);
                                  setTierName(t.tier);
                                  const existingRoles = t.role ? t.role.split(',').map((r) => r.trim()).filter(Boolean) : ['Staff'];
                                  setTierRoles(existingRoles);
                                  setTierRole(existingRoles[0] || 'Staff');
                                  setShowTierModal(true);
                                }}
                                className="p-1.5 text-gray-500 hover:text-emerald-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
                                title="Edit Role"
                                aria-label="Edit Role"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            

</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Floor Management (with connected machines) */}
            {activeTab === 'floor' && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Floor Management</h2>
                  <button
                    onClick={() => {
                      setEditingFloor(null);
                      setFloorName('');
                      setShowFloorModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Floor
                  </button>
                </div>
                {!office.floors?.length ? (
                  <p className="text-xs text-gray-400">No floors added yet. Click &quot;Add Floor&quot; to create one.</p>
                ) : (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 ">SN</th>
                          <th className="py-2.5 px-4 ">Floor ID</th>
                          <th className="py-2.5 px-4 ">Floor Name</th>
                          <th className="py-2.5 px-4 ">Machine</th>
                          <th className="py-2.5 px-4 ">Status</th>
                          <th className="py-2.5 px-4 ">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                        {office.floors.map((f, idx) => {
                          const floorMachines = officeMachines.filter((m) => m.floor_id === f.id);
                          return (
                            <tr key={f.id}>
                              <td className="py-3 px-4 text-gray-500">{idx + 1}</td>
                              <td className="py-3 px-4 font-mono font-semibold text-gray-600 dark:text-gray-300">
                                {`FL${String(f.floor_number).padStart(3, '0')}`}
                              </td>
                              <td className="py-3 px-4 font-semibold">
                                {f.floor_name}
                              </td>

                              <td className="py-3 px-4 ">
                                {floorMachines.length === 0 ? (
                                  <span className="text-gray-400">0</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedFloorMachines({
                                      floorName: f.floor_name,
                                      machines: floorMachines.map((m) => ({
                                        id: m.id,
                                        machine_id: m.machine_id,
                                        machine_name: m.machine_name,
                                      })),
                                    })}
                                    className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
                                  >
                                    {floorMachines.length}
                                  </button>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <button
                                    type="button"
                                    onClick={async () => {
                                      const nextStatus =
                                        String(f.status).toUpperCase() === 'ACTIVE'
                                          ? 'INACTIVE'
                                          : 'ACTIVE';

                                      try {
                                        await apiClient.put(`/floors/${f.id}`, {
                                          status: nextStatus,
                                        });
                                        await fetchDetail();
                                      } catch (error) {
                                        console.error('Floor status update failed:', error);
                                        showToast('Unable to update floor status. Please try again.', 'error');
                                      }
                                    }}
                                    className={`px-3 py-1 rounded-full text-[10px] font-bold ${
                                      String(f.status).toUpperCase() === 'ACTIVE'
                                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                        : 'bg-red-100 text-red-700 hover:bg-red-200'
                                    }`}
                                  >
                                    {String(f.status).toUpperCase() === 'ACTIVE'
                                      ? 'Active'
                                      : 'Inactive'}
                                  </button>
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  title="Edit Floor Name"
                                  onClick={() => {
                                    setEditingFloor(f);
                                    setFloorName(f.floor_name);
                                    setShowFloorModal(true);
                                  }}
                                  className="p-1 text-gray-400 hover:text-emerald-600 rounded"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </td>

                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Machine Management (Accessibility) */}
            {activeTab === 'machine' && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Machine Management</h2>
                  <button
                    onClick={() => {
                      setAssignMachineIds([]);
                      setAssignFloorId(office.floors?.[0]?.id ? String(office.floors[0].id) : '');
                      setAssignTierIds(tiers[0]?.tier_id ? [tiers[0].tier_id] : []);
                      setShowMachineModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Configure Machine
                  </button>
                </div>
                {officeMachines.length === 0 ? (
                  <p className="text-xs text-gray-400">No machines assigned to this office yet.</p>
                ) : (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 ">SN</th>
                          <th className="py-2.5 px-4 ">Machine Name</th>
                          <th className="py-2.5 px-4 ">Machine ID</th>
                          <th className="py-2.5 px-4 text-center">Accessibility</th>
                          <th className="py-2.5 px-4 ">Status</th>
                          <th className="py-2.5 px-4 ">Control</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                        {officeMachines.map((m, idx) => {
                          const assignedTiers = m.extra_data?.tier_ids || [];
                          return (
                            <tr key={m.id}>
                              <td className="py-3 px-4 text-gray-500">{idx + 1}</td>
                              <td className="py-3 px-4 font-semibold">
                                <Link href={`/machines/${m.id}`} className="text-emerald-600 hover:underline dark:text-emerald-400">
                                  {m.machine_name}
                                </Link>
                              </td>
                              <td className="py-3 px-4 font-mono text-gray-500">{m.machine_id}</td>
                              <td className="py-3 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => setSelectedMachineTierInfo({
                                    machineName: m.machine_name,
                                    machineId: m.machine_id,
                                    tierIds: assignedTiers,
                                  })}
                                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline"
                                >
                                  {assignedTiers.length}
                                </button>
                              </td>
                              <td className="py-3 px-4 text-emerald-600 font-medium">{String(m.status || '').trim().toUpperCase() === 'ONLINE' ? 'Online' : String(m.status || '').trim().toUpperCase() === 'OFFLINE' ? 'Offline' : m.status}</td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const currentActive = (m.extra_data as Record<string, unknown> | undefined)?.is_active !== false;
                                    const nextActive = !currentActive;
                                    try {
                                      await apiClient.put(`/machines/${m.id}`, {
                                        extra_data: {
                                          ...(m.extra_data || {}),
                                          is_active: nextActive,
                                        },
                                      });
                                      await fetchDetail();
                                    } catch (error) {
                                      console.error('Machine active/inactive toggle failed:', error);
                                      showToast('Unable to update machine status. Please try again.', 'error');
                                    }
                                  }}
                                  className={`px-3 py-1 rounded-full text-[10px] font-bold ${
                                    (m.extra_data as Record<string, unknown> | undefined)?.is_active !== false
                                      ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                      : 'bg-red-100 text-red-700 hover:bg-red-200'
                                  }`}
                                  title="Toggle Active / Inactive for maintenance"
                                >
                                  {(m.extra_data as Record<string, unknown> | undefined)?.is_active !== false
                                    ? 'Active'
                                    : 'Inactive'}
                                </button>
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMachine(m);
                                    setEditingMachineFloorId(m.floor_id ? String(m.floor_id) : '');
                                    setEditingMachineTierIds(assignedTiers);
                                  }}
                                  className="p-1.5 text-gray-500 hover:text-emerald-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md align-middle"
                                  title="Edit Machine Accessibility"
                                  aria-label="Edit Machine Accessibility"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleRemoveMachine(m.id)}
                                  className="p-1 text-gray-400 hover:text-red-600 align-middle"
                                  title="Remove Machine from Office"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Tab 5: Employee Management */}
            {activeTab === 'employee' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Enroll Template
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg cursor-pointer hover:bg-emerald-700">
                    <Upload className="w-3.5 h-3.5" />
                    Bulk Enroll
                    <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
                  </label>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowReportFormatMenu((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Report
                    </button>

                    {showReportFormatMenu && (
                      <div className="absolute left-0 top-full z-30 mt-2 w-52 rounded-lg border border-gray-200 bg-white p-3 shadow-xl dark:border-gray-700 dark:bg-gray-800">
                        <p className="mb-2 text-xs font-semibold">Select Report Format</p>
                        <label className="flex items-center gap-2 py-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={reportFormat === 'excel'}
                            onChange={() => setReportFormat('excel')}
                            className="rounded text-emerald-600"
                          />
                          Excel (.xlsx)
                        </label>
                        <label className="flex items-center gap-2 py-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={reportFormat === 'pdf'}
                            onChange={() => setReportFormat('pdf')}
                            className="rounded text-emerald-600"
                          />
                          PDF (.pdf)
                        </label>
                        <button
                          type="button"
                          onClick={handleDownloadReport}
                          className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Download
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setEditingEmp(null);
                      setEmployeeId('');
                      setEmployeeName('');
                      setEmpFloorId('');
                      setEmpMachineId('');
                      setEmpTierId('');
                      setEmpRole('');
                      setDailyLimit('0');
                      setMonthlyLimit('0');
                      setBonus('0');
                      setCarriedForwardBonus('0');
                      setYearlyLimit('0');
                      setShowEmpModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Single Enroll
                  </button>

                  {selectedEmpIds.length > 0 && (
                    <button
                      onClick={handleBulkDeleteEmployees}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Selected ({selectedEmpIds.length})
                    </button>
                  )}
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800 space-y-3">
                  <div className="relative">
                    <input
                      type="text"
                      value={employeeSearch}
                      onChange={(e) => setEmployeeSearch(e.target.value)}
                      placeholder="Search employee name or employee ID..."
                      className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-3 pr-3 text-xs dark:border-gray-700 dark:bg-gray-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={employeeTierFilter}
                      onChange={(e) => setEmployeeTierFilter(e.target.value)}
                      className="rounded-lg border px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="All">All Tiers</option>
                      {tiers.map((t) => <option key={t.tier_id} value={t.tier_id}>{t.tier_id}</option>)}
                    </select>

                    <select
                      value={employeeRoleFilter}
                      onChange={(e) => setEmployeeRoleFilter(e.target.value)}
                      className="rounded-lg border px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="All">All Roles</option>
                      {[...new Set(tiers.flatMap((t) => t.role.split(',').map((r) => r.trim())).concat(employees.map((e) => e.designation || '').filter(Boolean)))].sort().map((role) => (
                        <option key={role} value={role}>{role}</option>
                      ))}
                    </select>

                    <select
                      value={employeeFloorFilter}
                      onChange={(e) => setEmployeeFloorFilter(e.target.value)}
                      className="rounded-lg border px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="All">All Floors</option>
                      {(office.floors || []).map((floor) => (
                        <option key={floor.id} value={String(floor.id)}>{floor.floor_name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                    <span>Showing {filteredEmployees.length} of {employees.length} employees</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmployeeSearch('');
                        setEmployeeTierFilter('All');
                        setEmployeeRoleFilter('All');
                        setEmployeeFloorFilter('All');
                      }}
                      className="font-semibold text-emerald-600 hover:underline"
                    >
                      Clear Filters
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden overflow-x-auto">
                  {filteredEmployees.length === 0 ? (
                    <div className="p-6 text-center text-xs text-gray-500">{employees.length === 0 ? "No employees added yet." : "No employees found for the selected search and filters."}</div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 ">
                            <input
                              type="checkbox"
                              checked={filteredEmployees.length > 0 && filteredEmployees.every((emp) => selectedEmpIds.includes(emp.id))}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedEmpIds((prev) => [...new Set([...prev, ...filteredEmployees.map((emp) => emp.id)])]);
                                } else {
                                  const visibleEmployees = employeeTierFilter === 'All' ? employees : employees.filter((emp) => emp.tier === employeeTierFilter);
                                  setSelectedEmpIds((prev) => prev.filter((id) => !visibleEmployees.some((emp) => emp.id === id)));
                                }
                              }}
                              className="rounded text-emerald-600"
                            />
                          </th>
                          <th className="py-2.5 px-4 whitespace-nowrap">SN</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Office Name</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Employee Name</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Employee ID</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Tier ID</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Role</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Day</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Month</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Bonus</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Year</th>
                          <th className="py-2.5 px-4 whitespace-nowrap text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
                        {filteredEmployees.map((emp, idx) => {
                          const matchedTier = tiers.find((t) => t.tier_id === emp.tier);
                          const matchedFloor =
                            emp.floor_id
                              ? (office.floors || []).find((f) => f.id === emp.floor_id)
                              : undefined;
                          const matchedMachine =
                            (emp.machine_id ? officeMachines.find((m) => m.id === emp.machine_id) : undefined) ||
                            (matchedFloor ? officeMachines.find((m) => m.floor_id === matchedFloor.id) : undefined);
                          const tierConnectedFloorNames = emp.tier
                            ? Array.from(
                                new Set(
                                  officeMachines
                                    .filter((m) => m.floor_id && (m.extra_data?.tier_ids || []).includes(emp.tier || ''))
                                    .map((m) => (office.floors || []).find((f) => f.id === m.floor_id)?.floor_name)
                                    .filter((name): name is string => Boolean(name))
                                )
                              )
                            : [];
                          const displayFloorName =
                            (tierConnectedFloorNames.length > 0 ? tierConnectedFloorNames.join(', ') : '') ||
                            matchedFloor?.floor_name ||
                            (matchedMachine?.floor_id
                              ? (office.floors || []).find((f) => f.id === matchedMachine.floor_id)?.floor_name
                              : undefined) ||
                            '-';
                          return (
                            <tr key={emp.id}>
                              <td className="py-3 px-4 ">
                                <input
                                  type="checkbox"
                                  checked={selectedEmpIds.includes(emp.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedEmpIds((prev) => [...prev, emp.id]);
                                    } else {
                                      setSelectedEmpIds((prev) => prev.filter((id) => id !== emp.id));
                                    }
                                  }}
                                  className="rounded text-emerald-600"
                                />
                              </td>
                              <td className="py-3 px-4 text-gray-600 dark:text-slate-300">{idx + 1}</td>
                              <td className="py-3 px-4 font-medium text-gray-900 dark:text-white whitespace-nowrap capitalize">
                                {office.office_name}
                              </td>
                              <td className="py-3 px-4 font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                                {emp.employee_name}
                              </td>
                              <td className="py-3 px-4 font-mono text-gray-600 dark:text-slate-200 whitespace-nowrap">{emp.employee_id}</td>
                              <td className="py-3 px-4 font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{emp.tier || 'Tier 1'}</td>
                              <td className="py-3 px-4 text-gray-700 dark:text-slate-200 whitespace-nowrap">
                                {matchedTier?.role || emp.designation || '-'}
                              </td>
                              <td className="py-3 px-4 font-medium">{emp.daily_limit}</td>
                              <td className="py-3 px-4 font-medium">{emp.monthly_limit}</td>
                              <td className="py-3 px-4 font-medium">{emp.monthly_bonus ?? 0}</td>
                              <td className="py-3 px-4 font-medium">{emp.yearly_limit}</td>
                              <td className="py-3 px-4 text-right space-x-1.5">
                                <button
                                  onClick={() => {
                                    setEditingEmp(emp);
                                    setEmployeeId(emp.employee_id);
                                    setEmployeeName(emp.employee_name);
                                    setEmpTierId(emp.tier || '');
                                    setEmpFloorId(
                                      emp.floor_id
                                        ? String(emp.floor_id)
                                        : matchedFloor?.id
                                        ? String(matchedFloor.id)
                                        : ''
                                    );
                                    setEmpMachineId(emp.machine_id ? String(emp.machine_id) : '');
                                    setEmpRole(emp.designation || 'Staff');
                                    setDailyLimit(String(emp.daily_limit ?? 0));
                                    setMonthlyLimit(String(emp.monthly_limit ?? 0));
                                    setBonus(String(emp.monthly_bonus ?? 0));
                                    setYearlyLimit(String(emp.yearly_limit ?? 0));
                                    setShowEmpModal(true);
                                  }}
                                  className="p-1 text-gray-400 hover:text-emerald-600 align-middle"
                                  title="Edit Employee"
                                >
                                  <Edit2 className="w-3.5 h-3.5 inline" />
                                </button>
                                <button
                                  onClick={() => handleDeleteEmployee(emp.id)}
                                  className="p-1 text-gray-400 hover:text-red-600 align-middle"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* Modal: Add / Edit Tier Role */}
        {showTierModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <h2 className="text-base font-semibold">{editingTierId ? 'Edit Tier' : 'Add Tier'}</h2>
              <form onSubmit={handleSaveTier} className="space-y-3">
                <div>
                    <label className="block text-xs font-medium mb-1">Tier Name</label>
                    <input
                      type="text"
                      list="tier-name-options"
                      value={tierName}
                      onChange={(e) => setTierName(e.target.value)}
                      placeholder="Select or type tier name"
                      required
                      className="w-full px-3 py-2 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                    />
                    <datalist id="tier-name-options">
                      {Array.from({ length: 10 }, (_, i) => `Tier ${i + 1}`).map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tier ID</label>
                  <input readOnly disabled value={editingTierId || autoTierId} title="Tier ID cannot be changed" className="w-full px-3 py-2 border rounded-lg text-xs bg-gray-100 dark:bg-gray-900 font-mono cursor-not-allowed opacity-75" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Role</label>
                  <div className="flex gap-2">
                    <input
                      list="tier-role-options"
                      value={tierRole}
                      onChange={(e) => setTierRole(e.target.value)}
                      placeholder="Select or type a new role..."
                      className="flex-1 px-3 py-2 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                    />
                    <datalist id="tier-role-options">
                      {Object.keys(ROLE_DAILY_MAP).map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                    <button
                      type="button"
                      onClick={() => {
                        const clean = tierRole.trim();
                        if (clean && !tierRoles.includes(clean)) setTierRoles((prev) => [...prev, clean]);
                      }}
                      className="px-3 py-2 text-xs font-medium border border-emerald-500 text-emerald-600 rounded-lg hover:bg-emerald-50"
                    >
                      + Add Role
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tierRoles.map((r) => (
                      <span key={r} className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-emerald-100 text-emerald-700 rounded-full">
                        {r}
                        <button
                          type="button"
                          onClick={() => setTierRoles((prev) => prev.filter((x) => x !== r))}
                          className="hover:text-red-600"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setShowTierModal(false)} className="px-4 py-1.5 text-xs border rounded-lg">Cancel</button>
                  <button type="submit" className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700">{editingTierId ? 'Update' : 'Save'}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup: Connected Machines */}
        {selectedFloorMachines && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
            onClick={() => setSelectedFloorMachines(null)}
          >
            <div
              className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">
                  Connected Machines - {selectedFloorMachines.floorName}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedFloorMachines(null)}
                  className="text-xl text-gray-500 hover:text-gray-800 dark:hover:text-white"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {selectedFloorMachines.machines.map((m) => (
                  <div key={m.id} className="rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
                    <p className="text-xs font-semibold">{m.machine_name}</p>
                    <p className="text-[11px] text-gray-500 font-mono">{m.machine_id}</p>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedFloorMachines(null)}
                  className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Add / Edit Floor */}
        {showFloorModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <h2 className="text-base font-semibold">
                {editingFloor ? 'Edit Floor' : 'Add Floor'}
              </h2>
              <form onSubmit={handleSaveFloor} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Floor ID</label>
                  <input
                    readOnly
                    disabled
                    tabIndex={-1}
                    value={editingFloor
                      ? `FL${String(editingFloor.floor_number).padStart(3, '0')}`
                      : autoFloorId}
                    className="w-full px-3 py-2 border rounded-lg text-xs bg-gray-100 text-gray-500 dark:bg-gray-900 dark:border-gray-700 font-mono cursor-not-allowed opacity-75 pointer-events-none select-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Floor Name *</label>
                  <input required value={floorName} onChange={(e) => setFloorName(e.target.value)} placeholder="e.g. Floor 1" className="w-full px-3 py-2 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700" />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => {
                    setShowFloorModal(false);
                    setEditingFloor(null);
                    setFloorName('');
                  }} className="px-4 py-1.5 text-xs border rounded-lg">Cancel</button>
                  <button type="submit" className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700">{editingFloor ? "Update" : "Save"}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Add Machine */}
        {showMachineModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <h2 className="text-base font-semibold">Configure Machine</h2>
              <form onSubmit={handleAssignMachine} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Machine *</label>
                  <div className="h-16 overflow-y-auto border rounded-lg p-2.5 pr-1 space-y-1.5 dark:border-gray-700">
                    {availableMachines.length === 0 ? (
                      <p className="text-xs text-gray-400">No unassigned machines available in this office.</p>
                    ) : (
                      availableMachines.map((m) => (
                        <label key={m.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={assignMachineIds.includes(String(m.id))}
                            onChange={(e) => {
                              const idStr = String(m.id);
                              if (e.target.checked) {
                                setAssignMachineIds((prev) => [...prev, idStr]);
                              } else {
                                setAssignMachineIds((prev) => prev.filter((id) => id !== idStr));
                              }
                            }}
                            className="rounded text-emerald-600"
                          />
                          <span className="font-medium">{m.machine_name}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Floor ID *</label>
                  <select required value={assignFloorId} onChange={(e) => setAssignFloorId(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700">
                    <option value="">-- Select Floor ID --</option>
                    {(office?.floors || []).map((f) => (
                      <option key={f.id} value={f.id}>
                        FL{String(f.floor_number).padStart(3, '0')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Accessibility *</label>
                  <div className="max-h-36 overflow-y-auto border rounded-lg p-2.5 space-y-1.5 dark:border-gray-700">
                    {tiers.length === 0 ? (
                      <p className="text-xs text-gray-400">No tiers created in this office yet.</p>
                    ) : (
                      tiers.map((t) => (
                        <label key={t.tier_id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={assignTierIds.includes(t.tier_id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setAssignTierIds((prev) => [...prev, t.tier_id]);
                              } else {
                                setAssignTierIds((prev) => prev.filter((id) => id !== t.tier_id));
                              }
                            }}
                            className="rounded text-emerald-600"
                          />
                          <span className="font-mono font-semibold">{t.tier_id}</span>
                          <span className="text-gray-500">({t.role})</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setShowMachineModal(false)} className="px-4 py-1.5 text-xs border rounded-lg">Cancel</button>
                  <button type="submit" className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700">Save</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup: View Machine Assigned Tier IDs */}
        {selectedMachineTierInfo && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
            onClick={() => setSelectedMachineTierInfo(null)}
          >
            <div
              className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">Assigned Tier IDs</h2>
                  <p className="text-xs text-gray-500 mt-1">
                    {selectedMachineTierInfo.machineName}
                  </p>
                  <p className="text-xs font-mono text-gray-400">
                    {selectedMachineTierInfo.machineId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMachineTierInfo(null)}
                  className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 text-lg"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>

              {selectedMachineTierInfo.tierIds.length === 0 ? (
                <p className="text-sm text-gray-400 py-3">
                  No Tier IDs assigned to this machine.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedMachineTierInfo.tierIds.map((tierId) => (
                    <span
                      key={tierId}
                      className="px-3 py-1.5 text-xs font-mono font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 rounded-lg"
                    >
                      {tierId}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedMachineTierInfo(null)}
                  className="px-4 py-1.5 text-xs border rounded-lg dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Edit Machine Accessibility (Multiple Tier IDs) */}
        {editingMachine && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <h2 className="text-base font-semibold">
                Edit Machine
              </h2>
              <form onSubmit={handleSaveMachineTiers} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Machine</label>
                  <input
                    disabled
                    value={editingMachine.machine_name}
                    className="w-full px-3 py-1.5 border rounded-lg text-xs bg-gray-100 dark:bg-gray-900 font-mono cursor-not-allowed opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Floor</label>
                  <select
                    value={editingMachineFloorId}
                    onChange={(e) => setEditingMachineFloorId(e.target.value)}
                    className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                  >
                    <option value="">-- Unassigned --</option>
                    {(office?.floors || []).map((f) => (
                      <option key={f.id} value={f.id}>{f.floor_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Accessibility</label>
                  <div className="max-h-40 overflow-y-auto border rounded-lg p-2.5 space-y-2 dark:border-gray-700">
                  {tiers.length === 0 ? (
                    <p className="text-xs text-gray-400">No tiers created in this office yet.</p>
                  ) : (
                    tiers.map((t) => (
                      <label key={t.tier_id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingMachineTierIds.includes(t.tier_id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingMachineTierIds((prev) => [...prev, t.tier_id]);
                            } else {
                              setEditingMachineTierIds((prev) => prev.filter((id) => id !== t.tier_id));
                            }
                          }}
                          className="rounded text-emerald-600"
                        />
                        <span className="font-mono font-semibold">{t.tier_id}</span>
                        <span className="text-gray-500">({t.role})</span>
                      </label>
                    ))
                  )}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingMachine(null)}
                    className="px-4 py-1.5 text-xs border rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700"
                  >
                    Save
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup: Add Employee */}
        {showEmpModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-sm p-5 space-y-3">
              <h2 className="text-base font-semibold">{editingEmp ? 'Edit Employee' : 'Add Employee'}</h2>
              <form onSubmit={handleAddEmployee} className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Employee ID *
                  </label>
                  <input
                    required
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="e.g. EMP-01"
                    className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Employee Name *</label>
                  <input required value={employeeName} onChange={(e) => setEmployeeName(e.target.value)} placeholder="Employee Name" className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tier ID *</label>
                  <select required value={empTierId} onChange={(e) => handleSelectEmpTier(e.target.value)} className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700">
                    <option value="">-- Select Tier ID --</option>
                    {tiers.map((t) => (
                      <option key={t.tier_id} value={t.tier_id}>{t.tier_id}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Role (Auto)</label>
                  <input readOnly value={empRole} placeholder="Select Tier ID to load role" className="w-full px-3 py-1.5 border rounded-lg text-xs bg-gray-50 dark:bg-gray-900 dark:border-gray-700" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium mb-1">Daily Limit</label>
                    <input
                      type="number"
                      min="0"
                      value={dailyLimit}
                      onChange={(e) => {
                        const daily = Number(e.target.value || 0);
                        setDailyLimit(e.target.value);
                        setMonthlyLimit(String(daily * calcMonthDays()));
                        setYearlyLimit(String(daily * calcYearDays() + Number(bonus || 0) * 12));
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Monthly Limit</label>
                    <input
                      type="number"
                      min="0"
                      value={monthlyLimit}
                      readOnly
                      className="w-full px-3 py-1.5 border rounded-lg text-xs bg-gray-50 dark:bg-gray-900 dark:border-gray-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Monthly Bonus</label>
                    <input
                      type="number"
                      min="0"
                      value={bonus}
                      onChange={(e) => {
                        setBonus(e.target.value);
                        setYearlyLimit(
                          String(Number(dailyLimit || 0) * calcYearDays() + Number(e.target.value || 0) * 12)
                        );
                      }}
                      className="w-full px-3 py-1.5 border rounded-lg text-xs dark:bg-gray-900 dark:border-gray-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Yearly Limit</label>
                    <input
                      type="number"
                      min="0"
                      value={yearlyLimit}
                      readOnly
                      className="w-full px-3 py-1.5 border rounded-lg text-xs bg-gray-50 dark:bg-gray-900 dark:border-gray-700"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowEmpModal(false)} className="px-4 py-1.5 text-xs border rounded-lg">Cancel</button>
                  <button type="submit" disabled={submitting} className="px-4 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700">
                    {submitting ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
