'use client';

import React, { useState, useEffect } from 'react';
import { Breadcrumbs } from './Breadcrumbs';
import { UserMenu } from './UserMenu';
import { ThemeToggle } from './ThemeToggle';
import { LiveStreamBadge } from './LiveStreamBadge';
import { ErrorNotifications } from './ErrorNotifications';
import { Calendar, Clock, Menu } from 'lucide-react';
import { useLayout } from './LayoutContext';

export function Header() {
  const { toggleMobile } = useLayout();
  const [time, setTime] = useState<Date | null>(null);

  useEffect(() => {
    setTime(new Date());
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = time
    ? time.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  const formattedTime = time
    ? time.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
    : '';

  return (
    <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/80 px-4 md:px-6 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0c121e]/80 transition-colors">
      <div className="flex items-center gap-3">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={toggleMobile}
          className="flex md:hidden h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Open sidebar"
        >
          <Menu className="h-4 w-4" />
        </button>
        <Breadcrumbs />
      </div>

      <div className="flex items-center gap-3">
        {/* Live WebSocket Stream Indicator */}
        <LiveStreamBadge />

        {/* Modern Live Date & Time Display (CPIP Style) */}
        {time && (
          <div className="hidden md:flex items-center gap-2.5 rounded-xl bg-slate-100/60 dark:bg-slate-800/40 px-3 py-1.5 border border-slate-200/60 dark:border-slate-800/60 text-sm font-medium transition-all hover:bg-slate-100 dark:hover:bg-slate-800/60">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5 text-emerald-500" />
              <span>{formattedDate}</span>
            </div>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <div className="flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-100 font-semibold">
              <Clock className="h-3.5 w-3.5 text-emerald-500" />
              <span>{formattedTime}</span>
            </div>
          </div>
        )}

        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

        <div className="flex items-center gap-1">
          <ErrorNotifications />
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
