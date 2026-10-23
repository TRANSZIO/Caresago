'use client';

import React from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Footer } from './Footer';
import { LayoutProvider, useLayout } from './LayoutContext';
import { cn } from '../../lib/utils';

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useLayout();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-ubuntu">
      {/* Platform Navigation Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div
        className={cn(
          'flex flex-1 flex-col overflow-hidden transition-all duration-300 ease-in-out',
          isCollapsed ? 'md:pl-16' : 'md:pl-64'
        )}
      >
        {/* Top Header Bar */}
        <Header />

        {/* Scrollable Viewport Container */}
        <main className="flex-1 overflow-y-auto p-4 md:p-4 space-y-4">
          <div className="mx-auto">{children}</div>
        </main>

        {/* Fixed Footer Bar */}
        <Footer />
      </div>
    </div>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <LayoutProvider>
      <AppLayoutContent>{children}</AppLayoutContent>
    </LayoutProvider>
  );
}
