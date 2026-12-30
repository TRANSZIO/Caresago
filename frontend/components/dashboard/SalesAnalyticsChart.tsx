'use client';

import React, { useMemo } from 'react';
import { BarChart3, Wallet, CreditCard, Banknote } from 'lucide-react';
import { TransactionItem } from '../../types/vending';

interface SalesAnalyticsChartProps {
  transactions: TransactionItem[];
  isLoading?: boolean;
}

export function SalesAnalyticsChart({
  transactions,
  isLoading = false,
}: SalesAnalyticsChartProps) {
  const analytics = useMemo(() => {
    const successful = transactions.filter((t) => t.status === 'SUCCESS');

    // Payment mode totals
    let upiAmount = 0;
    let cashAmount = 0;
    let otherAmount = 0;

    successful.forEach((t) => {
      const amt = Number(t.amount || 0);
      const type = (t.payment_type || '').toUpperCase();
      if (type.includes('UPI') || type.includes('QR')) {
        upiAmount += amt;
      } else if (type.includes('CASH') || type.includes('COIN')) {
        cashAmount += amt;
      } else {
        otherAmount += amt;
      }
    });

    const total = upiAmount + cashAmount + otherAmount;
    const upiPct = total > 0 ? Math.round((upiAmount / total) * 100) : 0;
    const cashPct = total > 0 ? Math.round((cashAmount / total) * 100) : 0;

    // Group last 7 days
    const dayBuckets: { label: string; key: string; amount: number; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      dayBuckets.push({ label, key, amount: 0, count: 0 });
    }

    successful.forEach((t) => {
      if (!t.timestamp) return;
      const dateKey = new Date(t.timestamp).toISOString().slice(0, 10);
      const bucket = dayBuckets.find((b) => b.key === dateKey);
      if (bucket) {
        bucket.amount += Number(t.amount || 0);
        bucket.count += 1;
      }
    });

    const maxAmount = Math.max(...dayBuckets.map((b) => b.amount), 1);

    return {
      total,
      upiAmount,
      cashAmount,
      otherAmount,
      upiPct,
      cashPct,
      dayBuckets,
      maxAmount,
      successCount: successful.length,
    };
  }, [transactions]);

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Sales &amp; Payment Analytics
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              7-day dispense revenue &amp; payment channel split
            </p>
          </div>
        </div>

        {/* UPI vs Cash Pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-bold">
          <span className="flex items-center gap-1 text-teal-600 dark:text-teal-400">
            <CreditCard className="h-3.5 w-3.5" />
            UPI {analytics.upiPct}%
          </span>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <Banknote className="h-3.5 w-3.5" />
            Cash {analytics.cashPct}%
          </span>
        </div>
      </div>

      {/* 7-Day Bar Chart */}
      {isLoading ? (
        <div className="h-44 flex items-end justify-between gap-3 px-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-t-xl animate-pulse"
              style={{ height: `${35 + (idx % 4) * 18}%` }}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="h-44 flex items-end justify-between gap-2 sm:gap-4 pt-4 px-1">
            {analytics.dayBuckets.map((day) => {
              const heightPct =
                analytics.total > 0
                  ? Math.max(day.amount > 0 ? 14 : 6, Math.round((day.amount / analytics.maxAmount) * 100))
                  : 8;
              return (
                <div
                  key={day.key}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-2 group"
                >
                  <div className="relative w-full flex flex-col items-center justify-end h-full">
                    {day.amount > 0 && (
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 opacity-0 group-hover:opacity-100 transition-opacity font-mono">
                        ₹{day.amount.toFixed(0)}
                      </span>
                    )}
                    <div
                      className={`w-full max-w-[38px] rounded-t-xl transition-all duration-300 ${
                        day.amount > 0
                          ? 'bg-gradient-to-t from-teal-600 to-emerald-400 group-hover:from-teal-500 group-hover:to-emerald-300 shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800/80'
                      }`}
                      style={{ height: `${heightPct}%` }}
                      title={`${day.label}: ₹${day.amount.toFixed(2)} (${day.count} orders)`}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Payment Summary Footer */}
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                UPI / QR
              </span>
              <span className="font-black text-slate-900 dark:text-white font-mono">
                ₹{analytics.upiAmount.toFixed(2)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Cash / Coin
              </span>
              <span className="font-black text-slate-900 dark:text-white font-mono">
                ₹{analytics.cashAmount.toFixed(2)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Success
                </span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono">
                  {analytics.successCount} txns
                </span>
              </div>
              <Wallet className="h-4 w-4 text-teal-500/70 hidden sm:block" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
