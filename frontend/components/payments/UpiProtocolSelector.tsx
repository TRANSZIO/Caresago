'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, Check, Info, QrCode } from 'lucide-react';

interface UpiProtocolSelectorProps {
  upiCategory: number;
  onSelectCategory: (category: number) => void;
  hasMerchantAccount: boolean;
}

const STATIC_OPTIONS = [
  { id: 155, label: 'Static Mono' },
  { id: 158, label: 'Static Color' },
];

const DYNAMIC_OPTIONS = [
  { id: 156, label: 'Dynamic Mono' },
  { id: 157, label: 'Dynamic Color' },
];

/**
 * Shared Card 3 component for UPI Protocol selection:
 * Dropdown chooses Static vs Dynamic mode (Dynamic is selectable only when merchant details
 * are selected), then displays the matching content notice and Mono/Color options.
 */
export function UpiProtocolSelector({
  upiCategory,
  onSelectCategory,
  hasMerchantAccount,
}: UpiProtocolSelectorProps) {
  const isDynamicCategory = upiCategory === 156 || upiCategory === 157;
  const upiMode: 'STATIC' | 'DYNAMIC' = hasMerchantAccount && isDynamicCategory ? 'DYNAMIC' : 'STATIC';

  useEffect(() => {
    if (!hasMerchantAccount && isDynamicCategory) {
      onSelectCategory(upiCategory === 157 ? 158 : 155);
    }
  }, [hasMerchantAccount, isDynamicCategory, upiCategory, onSelectCategory]);

  const options = upiMode === 'STATIC' ? STATIC_OPTIONS : DYNAMIC_OPTIONS;

  const handleModeChange = (nextMode: 'STATIC' | 'DYNAMIC') => {
    if (nextMode === 'DYNAMIC' && !hasMerchantAccount) return;
    if (nextMode === 'STATIC') {
      const isColor = upiCategory === 157 || upiCategory === 158;
      onSelectCategory(isColor ? 158 : 155);
    } else {
      const isColor = upiCategory === 157 || upiCategory === 158;
      onSelectCategory(isColor ? 157 : 156);
    }
  };

  return (
    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <QrCode className="h-4 w-4 text-teal-500" />
            UPI Protocol Mode
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Choose Static or Dynamic mode and select the display type.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
            Mode
          </label>
          <select
            value={upiMode}
            onChange={(e) => handleModeChange(e.target.value as 'STATIC' | 'DYNAMIC')}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer"
          >
            <option value="STATIC">Static</option>
            <option value="DYNAMIC" disabled={!hasMerchantAccount}>
              {hasMerchantAccount ? 'Dynamic' : 'Dynamic (Select Merchant First)'}
            </option>
          </select>
          {!hasMerchantAccount && (
            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-1 flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Select or add merchant details above to enable Dynamic mode.</span>
            </p>
          )}
        </div>
      </div>

      {/* Mode Description Callout */}
      <div className="px-3.5 py-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-500/20 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-2">
          <Info className="h-4 w-4 text-teal-500 shrink-0" />
          <span>
            {upiMode === 'STATIC'
              ? 'Common QR code for all vending; QR code will be displayed on Screen'
              : 'Unique QR code for every single vending; QR code will be displayed on Screen'}
          </span>
        </p>
      </div>

      {/* 2 Display Type Options for Selected Mode */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {options.map((opt) => {
          const isSelected = upiCategory === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectCategory(opt.id)}
              className={`p-4 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                isSelected
                  ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span className="font-bold text-xs text-slate-900 dark:text-white">
                {opt.label}
              </span>
              <div
                className={`h-4 w-4 rounded-full border shrink-0 flex items-center justify-center ${
                  isSelected
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
