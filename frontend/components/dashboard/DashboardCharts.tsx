'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  TrendingUp,
  Activity,
  Clock,
  Wifi,
  WifiOff,
  Award,
  Pause,
  Play,
} from 'lucide-react';

export function formatDurationCompact(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export interface AutoScrollRankingItem {
  id: string;
  rank: number;
  title: string;
  subtitle: string;
  primaryStat: string;
  secondaryStat: string;
  statusDot?: 'online' | 'offline';
  href?: string;
}

export function AutoScrollRankingCard({
  title,
  subtitle,
  icon,
  items,
  emptyLabel,
  isLoading = false,
  accentClass = 'text-teal-500',
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  items: AutoScrollRankingItem[];
  emptyLabel: string;
  isLoading?: boolean;
  accentClass?: string;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const shouldScroll = items.length > 3;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !shouldScroll || isPaused) return;

    const interval = setInterval(() => {
      if (!el || isPaused) return;
      const halfHeight = el.scrollHeight / 2;
      if (el.scrollTop >= halfHeight) {
        el.scrollTop = 0;
      } else {
        el.scrollTop += 1;
      }
    }, 35);

    return () => clearInterval(interval);
  }, [shouldScroll, isPaused, items.length]);

  const displayList = shouldScroll ? [...items, ...items] : items;

  return (
    <div
      className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 ${accentClass}`}>
            {icon}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              {title}
            </h3>
            <p className="text-[10px] text-slate-400">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {shouldScroll && (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 hover:text-teal-500 transition cursor-pointer"
              title={isPaused ? 'Resume auto-scroll' : 'Pause auto-scroll'}
            >
              {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              <span>{isPaused ? 'Paused' : 'Live'}</span>
            </button>
          )}
          {items.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-500/10 text-teal-600 dark:text-teal-400">
              Top {items.length}
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading real-time rankings...</div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">{emptyLabel}</div>
      ) : (
        <div
          ref={scrollRef}
          className="h-[236px] overflow-y-auto space-y-2 pr-1 scrollbar-thin"
        >
          {displayList.map((item, idx) => {
            const inner = (
              <div className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/30 hover:border-teal-500/40 transition flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-[11px] shrink-0 ${
                      item.rank === 1
                        ? 'bg-amber-500/20 text-amber-500'
                        : item.rank === 2
                          ? 'bg-slate-300/30 text-slate-600 dark:text-slate-300'
                          : item.rank === 3
                            ? 'bg-orange-500/15 text-orange-500'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    #{item.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {item.statusDot && (
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            item.statusDot === 'online' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                          }`}
                        />
                      )}
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono truncate block">
                      {item.subtitle}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="font-black text-slate-900 dark:text-white block">
                    {item.primaryStat}
                  </span>
                  <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                    {item.secondaryStat}
                  </span>
                </div>
              </div>
            );

            return item.href ? (
              <Link key={`${item.id}_${idx}`} href={item.href} className="block">
                {inner}
              </Link>
            ) : (
              <div key={`${item.id}_${idx}`}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SalesTrendGraph({
  data,
  days,
  onDaysChange,
}: {
  data: Array<{
    date: string;
    label: string;
    grossRevenue: number;
    netRevenue: number;
    refundedAmount: number;
    transactionCount: number;
  }>;
  days: number;
  onDaysChange: (days: number) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(10, ...data.map((d) => Math.max(d.grossRevenue, d.netRevenue)));
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-500">
            <TrendingUp className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Sales &amp; Revenue Graph
            </h3>
            <p className="text-[10px] text-slate-400">Daily Gross vs Net revenue trend</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 text-[10px] font-bold mr-2">
            <span className="flex items-center gap-1 text-sky-500">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" />
              Gross
            </span>
            <span className="flex items-center gap-1 text-emerald-500">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              Net
            </span>
          </div>
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-[10px] font-bold">
            {[7, 14].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onDaysChange(d)}
                className={`px-2 py-1 rounded-md transition cursor-pointer ${
                  days === d
                    ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {!data.some((d) => d.transactionCount > 0 || d.grossRevenue > 0) ? (
        <div className="h-48 flex items-center justify-center text-xs text-slate-400 text-center">
          No real sales transactions recorded in the last {days} days.
        </div>
      ) : (
        <>
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-[11px]">
              <span className="font-bold text-slate-700 dark:text-slate-200">{activePoint.label}</span>
              <div className="flex items-center gap-4 font-mono">
                <span className="text-sky-600 dark:text-sky-400 font-bold">
                  Gross: ₹{activePoint.grossRevenue.toFixed(2)}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  Net: ₹{activePoint.netRevenue.toFixed(2)}
                </span>
                <span className="text-slate-500">Orders: {activePoint.transactionCount}</span>
              </div>
            </div>
          )}

          <div className="h-48 flex items-end gap-1.5 pt-2">
            {data.map((d, i) => {
              const grossH = d.grossRevenue > 0 ? Math.max(4, Math.round((d.grossRevenue / maxVal) * 100)) : 0;
              const netH = d.netRevenue > 0 ? Math.max(4, Math.round((d.netRevenue / maxVal) * 100)) : 0;
              return (
                <div
                  key={d.date}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex-1 h-full flex flex-col justify-end items-center gap-1 group cursor-pointer"
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-0.5 px-0.5 border-b border-slate-100 dark:border-slate-800">
                    {grossH > 0 && (
                      <div
                        className="w-1/2 max-w-[12px] rounded-t bg-sky-500/80 group-hover:bg-sky-400 transition-all"
                        style={{ height: `${grossH}%` }}
                        title={`${d.label} Gross: ₹${d.grossRevenue.toFixed(2)}`}
                      />
                    )}
                    {netH > 0 && (
                      <div
                        className="w-1/2 max-w-[12px] rounded-t bg-emerald-500/85 group-hover:bg-emerald-400 transition-all"
                        style={{ height: `${netH}%` }}
                        title={`${d.label} Net: ₹${d.netRevenue.toFixed(2)}`}
                      />
                    )}
                  </div>
                  <span className="text-[9px] text-slate-400 font-mono truncate max-w-full">
                    {data.length <= 7 || i % 2 === 0 ? d.label : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function PaymentMethodBreakdownCard({
  data,
}: {
  data: Array<{
    method: string;
    count: number;
    successCount: number;
    revenue: number;
    percentage: number;
  }>;
}) {
  const totalTxns = data.reduce((acc, p) => acc + p.count, 0);
  const colorMap: Record<string, string> = {
    UPI: 'bg-teal-500',
    COIN: 'bg-amber-500',
    CASH: 'bg-emerald-500',
    RFID: 'bg-sky-500',
    FREE: 'bg-purple-500',
  };

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
            <CreditCard className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Payment Method Breakdown
            </h3>
            <p className="text-[10px] text-slate-400">Transaction count &amp; volume by channel</p>
          </div>
        </div>
        <span className="text-xs font-black text-slate-700 dark:text-slate-200 font-mono">
          {totalTxns} txns
        </span>
      </div>

      {data.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          No transactions recorded yet for your accessible machines.
        </div>
      ) : (
        <div className="space-y-3">
          {/* Proportional bar */}
          <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
            {data.map((p) => (
              <div
                key={p.method}
                className={`${colorMap[p.method] || 'bg-slate-500'} transition-all`}
                style={{ width: `${Math.max(4, p.percentage)}%` }}
                title={`${p.method}: ${p.count} (${p.percentage}%)`}
              />
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            {data.map((p) => (
              <div
                key={p.method}
                className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${colorMap[p.method] || 'bg-slate-500'}`} />
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white uppercase">
                      {p.method}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {p.successCount} successful • {p.percentage}% share
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-black text-slate-900 dark:text-white block">
                    {p.count} txns
                  </span>
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    ₹{p.revenue.toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function VennHealthDiagram({
  venn,
}: {
  venn: {
    totalMachines: number;
    salesCount: number;
    performanceCount: number;
    healthCount: number;
    regions: {
      onlySales: number;
      onlyPerformance: number;
      onlyHealth: number;
      salesAndPerformance: number;
      salesAndHealth: number;
      performanceAndHealth: number;
      allThree: number;
      inactiveCount: number;
    };
  };
}) {
  const r = venn.regions;

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-teal-500/10 text-teal-500">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Sales, Performance &amp; Machine Health
            </h3>
            <p className="text-[10px] text-slate-400">
              Venn overlap across {venn.totalMachines} accessible machines
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <Award className="h-3 w-3" />
          Optimal: {r.allThree}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        {/* 3-Circle SVG Venn Diagram */}
        <div className="md:col-span-7 flex justify-center">
          <svg viewBox="0 0 320 250" className="w-full max-w-[320px] select-none">
            {/* Sales Circle (Top Left - Sky) */}
            <circle
              cx="118"
              cy="102"
              r="72"
              fill="rgba(14, 165, 233, 0.20)"
              stroke="#0ea5e9"
              strokeWidth="2"
            />
            {/* Performance Circle (Top Right - Amber) */}
            <circle
              cx="202"
              cy="102"
              r="72"
              fill="rgba(245, 158, 11, 0.20)"
              stroke="#f59e0b"
              strokeWidth="2"
            />
            {/* Machine Health Circle (Bottom Center - Emerald) */}
            <circle
              cx="160"
              cy="164"
              r="72"
              fill="rgba(16, 185, 129, 0.20)"
              stroke="#10b981"
              strokeWidth="2"
            />

            {/* Labels */}
            <text x="64" y="34" className="fill-sky-500 text-[10px] font-bold">
              Sales ({venn.salesCount})
            </text>
            <text x="188" y="34" className="fill-amber-500 text-[10px] font-bold">
              Performance ({venn.performanceCount})
            </text>
            <text x="115" y="246" className="fill-emerald-500 text-[10px] font-bold">
              Health ({venn.healthCount})
            </text>

            {/* 7 Region Counts */}
            <text x="86" y="88" textAnchor="middle" className="fill-slate-800 dark:fill-white text-xs font-black">
              {r.onlySales}
            </text>
            <text x="234" y="88" textAnchor="middle" className="fill-slate-800 dark:fill-white text-xs font-black">
              {r.onlyPerformance}
            </text>
            <text x="160" y="205" textAnchor="middle" className="fill-slate-800 dark:fill-white text-xs font-black">
              {r.onlyHealth}
            </text>
            <text x="160" y="82" textAnchor="middle" className="fill-slate-800 dark:fill-white text-xs font-black">
              {r.salesAndPerformance}
            </text>
            <text x="116" y="148" textAnchor="middle" className="fill-slate-800 dark:fill-white text-xs font-black">
              {r.salesAndHealth}
            </text>
            <text x="204" y="148" textAnchor="middle" className="fill-slate-800 dark:fill-white text-xs font-black">
              {r.performanceAndHealth}
            </text>
            <text x="160" y="128" textAnchor="middle" className="fill-teal-600 dark:fill-teal-300 text-sm font-black">
              {r.allThree}
            </text>
          </svg>
        </div>

        {/* Venn Legend & Region Summary */}
        <div className="md:col-span-5 space-y-2 text-[11px]">
          <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-between">
            <span className="font-bold text-teal-700 dark:text-teal-300">All 3 Optimal</span>
            <span className="font-black text-teal-700 dark:text-teal-300">{r.allThree} units</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
            <span className="text-sky-600 dark:text-sky-400 font-semibold">Active Sales</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{venn.salesCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
            <span className="text-amber-600 dark:text-amber-400 font-semibold">High Performance (&ge;80%)</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{venn.performanceCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Healthy &amp; Online</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{venn.healthCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
            <span className="text-slate-500 font-medium">Offline / Idle</span>
            <span className="font-bold text-slate-600 dark:text-slate-300">{r.inactiveCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DowntimeRatioCard({
  downtime,
}: {
  downtime: {
    connectedSeconds: number;
    disconnectedSeconds: number;
    totalSeconds: number;
    uptimeRatio: number;
    downtimeRatio: number;
    machines: Array<{
      machineDbId: number;
      machineId: string;
      machineName: string;
      isOnline: boolean;
      connectedSeconds: number;
      disconnectedSeconds: number;
      uptimeRatio: number;
      downtimeRatio: number;
      hasTelemetry?: boolean;
    }>;
  };
}) {
  const hasTelemetry = downtime.totalSeconds > 0;

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-red-500/10 text-red-500">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Connected vs Disconnected Downtime Ratio
            </h3>
            <p className="text-[10px] text-slate-400">
              Calculated from connected online vs disconnected offline duration
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
            !hasTelemetry
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              : downtime.downtimeRatio <= 10
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : downtime.downtimeRatio <= 35
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
          }`}
        >
          {hasTelemetry ? `${downtime.downtimeRatio.toFixed(1)}% Downtime` : 'No Telemetry Yet'}
        </span>
      </div>

      {/* Connected vs Disconnected Summary Metrics */}
      {!hasTelemetry ? (
        <div className="py-6 text-center text-xs text-slate-400">
          No heartbeat telemetry recorded yet. Connected and disconnected duration begins tracking once a machine sends its first heartbeat.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">
                <Wifi className="h-3.5 w-3.5" />
                Connected Time ({downtime.uptimeRatio.toFixed(1)}%)
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white mt-1 font-mono">
                {formatDurationCompact(downtime.connectedSeconds)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-red-600 dark:text-red-400 uppercase">
                <WifiOff className="h-3.5 w-3.5" />
                Disconnected Time ({downtime.downtimeRatio.toFixed(1)}%)
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white mt-1 font-mono">
                {formatDurationCompact(downtime.disconnectedSeconds)}
              </div>
            </div>
          </div>

          {/* Ratio Split Bar */}
          <div className="space-y-1">
            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
              <div
                className="bg-emerald-500 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, downtime.uptimeRatio))}%` }}
                title={`Connected: ${downtime.uptimeRatio}%`}
              />
              <div
                className="bg-red-500 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, downtime.downtimeRatio))}%` }}
                title={`Disconnected: ${downtime.downtimeRatio}%`}
              />
            </div>
          </div>
        </>
      )}

      {/* Per-Machine Downtime List */}
      {downtime.machines.length > 0 && (
        <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
          {downtime.machines.map((m) => (
            <div
              key={m.machineDbId}
              className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between text-[11px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    m.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                  }`}
                />
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                  {m.machineName}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">({m.machineId})</span>
              </div>
              <div className="flex items-center gap-3 shrink-0 font-mono text-[10px]">
                {m.hasTelemetry === false ? (
                  <span className="text-slate-400 italic">Awaiting heartbeat</span>
                ) : (
                  <>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Up {formatDurationCompact(m.connectedSeconds)}
                    </span>
                    <span className="text-red-500 font-bold">
                      {m.downtimeRatio.toFixed(1)}% down
                    </span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
