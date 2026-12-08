'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { cn } from '../../lib/utils';
import { usePermission } from '../../hooks/usePermission';
import { useLayout } from './LayoutContext';
import { PERMISSIONS } from '../../lib/constants';
import { MachineIcon } from '../common/MachineIcon';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Key,
  Laptop,
  FileText,
  ChevronLeft,
  ChevronRight,
  Package,
  ShoppingCart,
  AlertTriangle,
  X,
} from 'lucide-react';

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  permission?: string;
}

const navItems: NavItem[] = [
  { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { title: 'Machines', href: '/machines', icon: MachineIcon, permission: PERMISSIONS.MACHINE_VIEW },
  { title: 'Products', href: '/products', icon: Package, permission: PERMISSIONS.PRODUCT_VIEW },
  { title: 'Transactions', href: '/transactions', icon: ShoppingCart, permission: PERMISSIONS.TRANSACTION_VIEW },
  { title: 'Alarms - Warnings', href: '/errors', icon: AlertTriangle, permission: PERMISSIONS.ERROR_VIEW },
  { title: 'Users', href: '/users', icon: Users, permission: PERMISSIONS.USER_VIEW },
  { title: 'Roles', href: '/roles', icon: ShieldCheck, permission: PERMISSIONS.ROLE_VIEW },
  { title: 'Permissions', href: '/permissions', icon: Key, permission: PERMISSIONS.PERMISSION_VIEW },
  { title: 'Active Sessions', href: '/sessions', icon: Laptop, permission: PERMISSIONS.SESSION_VIEW },
  { title: 'Audit Logs', href: '/audit-logs', icon: FileText, permission: PERMISSIONS.LOG_VIEW },
];

export function Sidebar() {
  const pathname = usePathname();
  const { isCollapsed, toggleCollapse, isMobileOpen, setIsMobileOpen } = useLayout();
  const { hasPermission } = usePermission();

  // Floating Tooltip state for Collapsed Sidebar
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    title: string;
    badge?: string;
    top: number;
  } | null>(null);

  const handleMouseEnter = (
    e: React.MouseEvent<HTMLElement>,
    title: string,
    badge?: string
  ) => {
    if (!isCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({
      title,
      badge,
      top: rect.top + rect.height / 2,
    });
  };

  const handleMouseLeave = () => {
    setHoveredTooltip(null);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity md:hidden"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Element */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200/80 bg-white/95 dark:border-slate-800/80 dark:bg-[#0c121e]/95 backdrop-blur-xl transition-all duration-300 ease-in-out',
          isCollapsed ? 'w-16' : 'w-64',
          isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        )}
      >
        {/* Floating Circle Collapse/Expand Button (Exact CPIP Style) */}
        <button
          onClick={toggleCollapse}
          className="absolute -right-3 top-5 z-40 hidden md:flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0c121e] dark:text-slate-200 dark:hover:bg-slate-800 transition-all duration-200"
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>

        {/* Brand Header */}
        <div
          className={cn(
            'flex h-16 items-center border-b border-slate-200/80 dark:border-slate-800/80 transition-all duration-300',
            isCollapsed ? 'justify-center px-0' : 'justify-between px-4'
          )}
        >
          <Link
            href="/dashboard"
            onClick={() => setIsMobileOpen(false)}
            className="flex items-center gap-2.5 overflow-hidden transition-all duration-200 hover:opacity-90"
            title="VendSago Vending"
          >
            {/* VendSago Square Icon Mark */}
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-slate-800 p-1 border border-slate-200/80 dark:border-slate-700/80 shadow-sm transition-transform duration-200 hover:scale-105">
              <Image
                src="/logo/vendsago-icon.png"
                alt="VendSago Icon"
                width={32}
                height={32}
                unoptimized
                priority
                className="h-full w-full object-contain"
              />
            </div>

            {/* VendSago Brand Text Logo for Expanded State */}
            {!isCollapsed && (
              <div className="relative h-10 w-46 flex items-center">
                {/* Light mode brand name */}
                <Image
                  src="/logo/vendsago-name.png"
                  alt="VendSago"
                  width={130}
                  height={28}
                  unoptimized
                  priority
                  className="h-full w-auto object-contain object-left dark:hidden"
                />
                {/* Dark mode brand name */}
                <Image
                  src="/logo/vendsago-white-name.png"
                  alt="VendSago"
                  width={130}
                  height={28}
                  unoptimized
                  priority
                  className="h-full w-auto object-contain object-left hidden dark:block"
                />
              </div>
            )}
          </Link>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="flex md:hidden h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close Sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Direct Navigation List (No Titles) */}
        <nav
          onScroll={() => setHoveredTooltip(null)}
          className="flex-1 overflow-y-auto px-2 py-4 space-y-1.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {navItems.map((item) => {
            if (item.permission && !hasPermission(item.permission)) return null;
            const isActive =
              item.href === '/dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsMobileOpen(false)}
                title={isCollapsed ? item.title : undefined}
                onMouseEnter={(e) => handleMouseEnter(e, item.title, item.badge)}
                onMouseLeave={handleMouseLeave}
                className={cn(
                  'flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-150 group relative',
                  isCollapsed ? 'justify-center h-10 w-10 mx-auto py-0' : 'px-3 py-2.5',
                  isActive
                    ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors duration-150',
                    isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white'
                  )}
                />
                {!isCollapsed && <span className="truncate flex-1">{item.title}</span>}
                {!isCollapsed && item.badge && (
                  <span
                    className={cn(
                      'text-[10px] font-bold px-1.5 py-0.5 rounded-full',
                      isActive
                        ? 'bg-white text-emerald-600'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Floating Tooltip in Collapsed Mode (Anchored dynamically to exact icon vertical center - Exact CPIP Style) */}
        {isCollapsed && hoveredTooltip && (
          <div
            style={{ top: `${hoveredTooltip.top}px` }}
            className="fixed left-16 ml-2 -translate-y-1/2 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl border border-slate-800 whitespace-nowrap z-50 pointer-events-none flex items-center gap-2 animate-in fade-in zoom-in-95 duration-100"
          >
            <span>{hoveredTooltip.title}</span>
            {hoveredTooltip.badge && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                {hoveredTooltip.badge}
              </span>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
