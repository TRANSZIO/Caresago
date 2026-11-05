'use client';

import React from 'react';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="h-8 shrink-0 border-t border-slate-200/80 bg-white/85 px-4 md:px-8 text-[11px] text-slate-500 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0c121e]/85 dark:text-slate-400 flex items-center justify-center transition-colors z-20">
      {/* Brand & Copyright */}
      <div className="flex items-center gap-2 truncate">
        <span className="hidden sm:inline truncate">
          Smart Vending Platform &copy; {currentYear} VendSago-Transzio. All rights reserved.
        </span>
      </div>
    </footer>
  );
}
