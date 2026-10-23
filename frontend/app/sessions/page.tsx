'use client';

import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../../components/layout/AppLayout';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { sessionService } from '../../services/session.service';
import { historyService } from '../../services/history.service';
import { useSession } from '../../hooks/useSession';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../lib/constants';
import { formatDate } from '../../lib/utils';
import {
  Laptop,
  Ban,
  History,
  RefreshCw,
  Search,
  XCircle,
  LogOut,
  LogIn,
  Users,
} from 'lucide-react';
interface LoginHistoryItem {
  id: number;
  user_id?: number | null;
  login_time: string;
  logout_time?: string | null;
  login_status: 'SUCCESS' | 'FAILED' | 'LOGOUT';
  login_method?: string;
  logout_reason?: 'MANUAL' | 'TOKEN_EXPIRED' | 'FORCE_LOGOUT' | 'ADMIN_LOGOUT' | null;
  ip_address?: string | null;
  browser?: string | null;
  device?: string | null;
  operating_system?: string | null;
  user_agent?: string | null;
  remarks?: string | null;
  jwt_id?: string | null;
  user?: {
    id: number;
    username: string;
    employee_id?: string;
    full_name?: string;
    email?: string;
  } | null;
}

function parseClientDetails(userAgent?: string | null, browser?: string | null, os?: string | null) {
  let b = browser || 'Browser';
  let o = os || 'Desktop';
  const ua = userAgent || '';

  if (ua.includes('Edg/')) b = 'Edge';
  else if (ua.includes('Chrome/')) b = 'Chrome';
  else if (ua.includes('Firefox/')) b = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) b = 'Safari';

  if (ua.includes('Windows NT 10.0')) o = 'Windows 11/10';
  else if (ua.includes('Windows')) o = 'Windows';
  else if (ua.includes('Macintosh') || ua.includes('Mac OS')) o = 'macOS';
  else if (ua.includes('Linux') && !ua.includes('Android')) o = 'Linux';
  else if (ua.includes('Android')) o = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) o = 'iOS';

  return { browser: b, os: o };
}

export default function SessionsPage() {
  const queryClient = useQueryClient();
  const { sessionId: currentSessionId } = useSession();
  const { hasPermission } = usePermission();

  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'HISTORY'>('ACTIVE');
  const [searchTerm, setSearchTerm] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [confirmRevokeModal, setConfirmRevokeModal] = useState<{
    isOpen: boolean;
    sessionId: string;
    targetLabel: string;
  }>({
    isOpen: false,
    sessionId: '',
    targetLabel: '',
  });

  // 1. Fetch Active Sessions
  const {
    data: sessionsData,
    isLoading: isLoadingSessions,
    isRefetching: isRefetchingSessions,
  } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => sessionService.listSessions({ page: 1, limit: 50, status: 'ACTIVE' }),
    refetchInterval: 15000, // automatic background refresh every 15s
  });

  // 2. Fetch Login & Logout History
  const {
    data: loginHistoryData,
    isLoading: isLoadingHistory,
    isRefetching: isRefetchingHistory,
  } = useQuery({
    queryKey: ['login-history', historyPage],
    queryFn: () => historyService.listLoginHistory({ page: historyPage, limit: 15 }),
    refetchInterval: 30000,
  });

  // Revoke session mutation
  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => sessionService.revokeSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['login-history'] });
    },
  });

  // Active sessions count from pagination or items
  const activeSessionsCount = useMemo(() => {
    return sessionsData?.pagination?.total ?? sessionsData?.items?.length ?? 0;
  }, [sessionsData]);

  // Total recorded logins count from pagination or items
  const totalLoginsCount = useMemo(() => {
    return loginHistoryData?.pagination?.total ?? loginHistoryData?.items?.length ?? 0;
  }, [loginHistoryData]);

  // Filter Active Sessions by Search
  const filteredSessions = useMemo(() => {
    if (!sessionsData?.items) return [];
    if (!searchTerm.trim()) return sessionsData.items;
    const term = searchTerm.toLowerCase();
    return sessionsData.items.filter((s: any) => {
      const user = s.user?.username || s.user?.full_name || '';
      const emp = s.user?.employee_id || '';
      const browser = s.browser || s.browser_id || '';
      const os = s.operating_system || '';
      const device = s.device || '';
      return (
        user.toLowerCase().includes(term) ||
        emp.toLowerCase().includes(term) ||
        browser.toLowerCase().includes(term) ||
        os.toLowerCase().includes(term) ||
        device.toLowerCase().includes(term)
      );
    });
  }, [sessionsData, searchTerm]);

  // Filter Login & Logout History by Search
  const filteredHistory = useMemo(() => {
    if (!loginHistoryData?.items) return [];
    if (!searchTerm.trim()) return loginHistoryData.items;
    const term = searchTerm.toLowerCase();
    return loginHistoryData.items.filter((item: LoginHistoryItem) => {
      const user = item.user?.username || item.user?.full_name || '';
      const emp = item.user?.employee_id || '';
      const browser = item.browser || '';
      const os = item.operating_system || '';
      const device = item.device || '';
      const remarks = item.remarks || '';
      const reason = item.logout_reason || '';
      return (
        user.toLowerCase().includes(term) ||
        emp.toLowerCase().includes(term) ||
        browser.toLowerCase().includes(term) ||
        os.toLowerCase().includes(term) ||
        device.toLowerCase().includes(term) ||
        remarks.toLowerCase().includes(term) ||
        reason.toLowerCase().includes(term)
      );
    });
  }, [loginHistoryData, searchTerm]);

  // Unique active users count
  const uniqueUsersCount = useMemo(() => {
    if (!sessionsData?.items) return 0;
    const ids = new Set(sessionsData.items.map((s: any) => s.user_id));
    return ids.size;
  }, [sessionsData]);

  return (
    <AppLayout>
      <PageHeader
        className="border-none mb-0"
        title="Active Sessions & Login History"
        description="Monitor active user sessions in real-time, inspect login/logout activity, and terminate sessions."
      />

      {/* Top Metric Cards (Compact & Modern) */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Active Sessions</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold text-slate-900 dark:text-white">
                {activeSessionsCount}
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Laptop className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Online Users</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold text-slate-900 dark:text-white">
                {uniqueUsersCount}
              </span>
              <span className="text-[11px] text-slate-400">Authenticated</span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Recorded Logins</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold text-slate-900 dark:text-white">
                {isLoadingHistory && !loginHistoryData ? '...' : totalLoginsCount}
              </span>
              <span className="text-[11px] text-slate-400">Audit Events</span>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <History className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Modern Compact Tabs & Search Toolbar */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Tab Buttons */}
        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60">
          <button
            onClick={() => setActiveTab('ACTIVE')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
              activeTab === 'ACTIVE'
                ? 'bg-white text-emerald-600 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Laptop className="h-3.5 w-3.5" />
            <span>Active Sessions</span>
            {activeSessionsCount > 0 && (
              <span className="ml-1 rounded-full bg-emerald-500/15 px-1.5 py-0.2 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                {activeSessionsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('HISTORY')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
              activeTab === 'HISTORY'
                ? 'bg-white text-emerald-600 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Login & Logout History</span>
          </button>
        </div>

        {/* Search & Refresh Actions */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search user, device, client..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-emerald-500 focus:outline-hidden focus:ring-1 focus:ring-emerald-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:placeholder-slate-500"
            />
          </div>

          <button
            onClick={() => {
              if (activeTab === 'ACTIVE') queryClient.invalidateQueries({ queryKey: ['sessions'] });
              else queryClient.invalidateQueries({ queryKey: ['login-history'] });
            }}
            title="Refresh list"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                (isRefetchingSessions || isRefetchingHistory) ? 'animate-spin text-emerald-500' : ''
              }`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* TAB 1: ACTIVE SESSIONS */}
      {activeTab === 'ACTIVE' && (
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/75 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Device & Browser</th>
                  <th className="px-4 py-3">Login / Last Activity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {isLoadingSessions ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-500">
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                        <span>Loading active sessions...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      {searchTerm ? 'No sessions match your search criteria.' : 'No active sessions found.'}
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((s: any) => {
                    const sid = s.session_id || s.jwt_id;
                    const isCurrent = sid === currentSessionId;
                    const client = parseClientDetails(s.user_agent, s.browser, s.operating_system);
                    const loginTime = s.login_at || s.login_time;
                    const lastActivity = s.last_activity_at || s.last_access_time || loginTime;

                    return (
                      <tr
                        key={s.id}
                        className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                          isCurrent ? 'bg-emerald-50/30 dark:bg-emerald-950/10' : ''
                        }`}
                      >
                        {/* User Column */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase">
                              {(s.user?.username || 'U').charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {s.user?.username || s.user?.full_name || 'User'}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400">
                                {s.user?.employee_id || s.user?.email || `ID: #${s.user_id}`}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Device & Browser Column */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Laptop className="h-4 w-4 shrink-0 text-slate-400" />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {client.browser}
                                </span>
                                <span className="text-slate-400">on</span>
                                <span className="text-slate-600 dark:text-slate-400">
                                  {client.os}
                                </span>
                                {isCurrent && (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-300/40 dark:border-emerald-800/50">
                                    Current Tab
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-[10px] text-slate-400 truncate max-w-[200px]" title={s.browser_id || sid}>
                                ID: {s.browser_id || sid?.slice(0, 16) || 'active-session'}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Timing */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="space-y-0.5">
                            <p className="text-slate-800 dark:text-slate-200 font-medium">
                              {formatDate(loginTime)}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Active: {formatDate(lastActivity)}
                            </p>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-3">
                          <StatusBadge status={s.status || 'ACTIVE'} />
                        </td>

                        {/* Revoke Action */}
                        <td className="px-4 py-3 text-right">
                          {s.status === 'ACTIVE' && hasPermission(PERMISSIONS.SESSION_REVOKE) && (
                            <button
                              onClick={() => {
                                setConfirmRevokeModal({
                                  isOpen: true,
                                  sessionId: sid,
                                  targetLabel: `${s.user?.username || 'user'} (${client.browser})`,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200/90 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/30 transition cursor-pointer"
                            >
                              <Ban className="h-3 w-3" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: LOGIN & LOGOUT HISTORY */}
      {activeTab === 'HISTORY' && (
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/75 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Activity Status</th>
                  <th className="px-4 py-3">Login Time</th>
                  <th className="px-4 py-3">Logout Time</th>
                  <th className="px-4 py-3">Client & Device</th>
                  <th className="px-4 py-3">Reason / Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {isLoadingHistory ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                        <span>Loading login and logout history...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      {searchTerm ? 'No history records match your search criteria.' : 'No login or logout records found.'}
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((item: LoginHistoryItem) => {
                    const client = parseClientDetails(item.user_agent, item.browser, item.operating_system);
                    const isSuccess = item.login_status === 'SUCCESS';
                    const isLogout = item.login_status === 'LOGOUT';
                    const isFailed = item.login_status === 'FAILED';

                    return (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        {/* User */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-bold text-xs uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {(item.user?.username || 'U').charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {item.user?.username || 'Anonymous / Unauth'}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400">
                                {item.user?.employee_id || item.user?.email || (item.user_id ? `ID: #${item.user_id}` : '-')}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Activity Status Badge */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isSuccess && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40">
                              <LogIn className="h-3 w-3" />
                              <span>Logged In</span>
                            </span>
                          )}
                          {isLogout && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              <LogOut className="h-3 w-3" />
                              <span>Logged Out</span>
                            </span>
                          )}
                          {isFailed && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40">
                              <XCircle className="h-3 w-3" />
                              <span>Failed Login</span>
                            </span>
                          )}
                        </td>

                        {/* Login Time */}
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {formatDate(item.login_time)}
                        </td>

                        {/* Logout Time */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {item.logout_time ? (
                            <span className="text-slate-700 dark:text-slate-300">
                              {formatDate(item.logout_time)}
                            </span>
                          ) : isSuccess ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active Session
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* Client / Browser / OS */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                            <Laptop className="h-3.5 w-3.5 text-slate-400" />
                            <span>{client.browser}</span>
                            <span className="text-slate-400 text-[10px]">({client.os})</span>
                          </div>
                        </td>

                        {/* Reason / Remarks */}
                        <td className="px-4 py-3 text-slate-500 max-w-[200px] truncate" title={item.remarks || item.logout_reason || ''}>
                          {item.logout_reason === 'MANUAL' && (
                            <span className="text-slate-600 dark:text-slate-300">Manual Logout</span>
                          )}
                          {item.logout_reason === 'ADMIN_LOGOUT' && (
                            <span className="text-rose-600 dark:text-rose-400 font-medium">Revoked by Admin</span>
                          )}
                          {item.logout_reason === 'FORCE_LOGOUT' && (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">New Device Login</span>
                          )}
                          {item.logout_reason === 'TOKEN_EXPIRED' && (
                            <span className="text-slate-500">Session Expired</span>
                          )}
                          {item.remarks && (
                            <span className="text-slate-500">{item.remarks}</span>
                          )}
                          {!item.logout_reason && !item.remarks && (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Compact Pagination Controls */}
          {loginHistoryData?.pagination && loginHistoryData.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200/80 px-4 py-2.5 dark:border-slate-800">
              <span className="text-xs text-slate-500">
                Page {historyPage} of {loginHistoryData.pagination.totalPages} ({totalLoginsCount} records)
              </span>
              <div className="flex gap-1.5">
                <button
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Previous
                </button>
                <button
                  disabled={historyPage >= loginHistoryData.pagination.totalPages}
                  onClick={() => setHistoryPage((p) => p + 1)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Revoke Session Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmRevokeModal.isOpen}
        title="Revoke Active Session"
        message={`Are you sure you want to terminate the active session for ${confirmRevokeModal.targetLabel}? This browser will be logged out immediately.`}
        confirmText="Revoke Session"
        cancelText="Cancel"
        variant="danger"
        icon={<Ban className="h-5 w-5" />}
        isLoading={revokeSessionMutation.isPending}
        onConfirm={() => {
          if (confirmRevokeModal.sessionId) {
            revokeSessionMutation.mutate(confirmRevokeModal.sessionId, {
              onSettled: () => {
                setConfirmRevokeModal({ isOpen: false, sessionId: '', targetLabel: '' });
              },
            });
          }
        }}
        onCancel={() => setConfirmRevokeModal({ isOpen: false, sessionId: '', targetLabel: '' })}
      />
    </AppLayout>
  );
}
