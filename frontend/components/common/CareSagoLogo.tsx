'use client';

import React from 'react';
import { cn } from '../../lib/utils';

interface CareSagoLogoProps {
  collapsed?: boolean;
  className?: string;
}

export function CareSagoLogo({ collapsed = false, className }: CareSagoLogoProps) {
  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {/* Custom Smart Vending Dispenser SVG Emblem */}
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-emerald-600 shadow-lg shadow-teal-500/25 ring-1 ring-white/25 transition-transform duration-200 hover:scale-105">
        <svg
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-6 w-6"
          aria-hidden="true"
        >
          {/* Vending Machine Outer Frame */}
          <rect
            x="7"
            y="5"
            width="22"
            height="26"
            rx="4"
            stroke="white"
            strokeWidth="2.2"
          />
          {/* Spiral / Product Display Window */}
          <rect
            x="10.5"
            y="8.5"
            width="15"
            height="12"
            rx="2"
            fill="white"
            fillOpacity="0.18"
          />
          {/* 4 Product Dots inside window */}
          <circle cx="14.5" cy="12.5" r="1.7" fill="#CCFBF1" />
          <circle cx="21.5" cy="12.5" r="1.7" fill="#CCFBF1" />
          <circle cx="14.5" cy="17" r="1.7" fill="#A7F3D0" />
          <circle cx="21.5" cy="17" r="1.7" fill="#A7F3D0" />
          {/* Bottom Dispense Tray */}
          <rect
            x="11"
            y="24"
            width="14"
            height="3.5"
            rx="1.5"
            fill="white"
          />
        </svg>
      </div>

      {/* Larger Wordmark with '+' inside the last 'o' */}
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center tracking-tight">
            <span className="text-[26px] font-black text-slate-900 dark:text-white leading-none">
              Care
            </span>
            <span className="text-[26px] font-black bg-gradient-to-r from-teal-600 to-emerald-500 dark:from-teal-400 dark:to-emerald-300 bg-clip-text text-transparent leading-none">
              Sag
            </span>
            {/* Stylized 'o' with a '+' cross inside */}
            <span
              className="inline-flex items-center justify-center ml-[1px] translate-y-[2px]"
              aria-label="o"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="h-[21px] w-[21px]"
              >
                <defs>
                  <linearGradient id="caresagoOGrad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#0D9488" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                {/* Outer 'o' ring */}
                <circle
                  cx="12"
                  cy="12"
                  r="8.8"
                  stroke="url(#caresagoOGrad)"
                  strokeWidth="3.5"
                />
                {/* Inner '+' cross */}
                <path
                  d="M12 7.8V16.2M7.8 12H16.2"
                  stroke="url(#caresagoOGrad)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </div>
          <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500 mt-1">
            Smart Vending
          </span>
        </div>
      )}
    </div>
  );
}
