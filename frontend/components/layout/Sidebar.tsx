'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '../../lib/utils';
import { usePermission } from '../../hooks/usePermission';
import { useLayout } from './LayoutContext';
import { PERMISSIONS } from '../../lib/constants';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Key,
  CreditCard,
  Laptop,
  FileText,
  History,
  Coffee,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Activity,
  Sliders,
  Cpu,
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

interface NavSection {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
}

const mainNavItems: NavItem[] = [
  { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
];

const navSections: NavSection[] = [
  {
    title: 'Vending Operations',
    icon: Cpu,
    items: [
      { title: 'Machines', href: '/machines', icon: Cpu, permission: PERMISSIONS.MACHINE_VIEW },
      { title: 'Products', href: '/products', icon: Package, permission: PERMISSIONS.PRODUCT_VIEW },
      { title: 'Transactions', href: '/transactions', icon: ShoppingCart, permission: PERMISSIONS.TRANSACTION_VIEW },
      { title: 'Hardware Alarms', href: '/errors', icon: AlertTriangle, permission: PERMISSIONS.ERROR_VIEW },
    ],
  },
  {
    title: 'Administration',
    icon: Users,
    items: [
      { title: 'Users', href: '/users', icon: Users, permission: PERMISSIONS.USER_VIEW },
      { title: 'Roles', href: '/roles', icon: ShieldCheck, permission: PERMISSIONS.ROLE_VIEW },
      { title: 'Permissions', href: '/permissions', icon: Key, permission: PERMISSIONS.PERMISSION_VIEW },
    ],
  },
  {
    title: 'Monitoring & Audit',
    icon: Activity,
    items: [
      { title: 'Active Sessions', href: '/sessions', icon: Laptop, permission: PERMISSIONS.SESSION_VIEW },
      { title: 'Audit Logs', href: '/logs', icon: FileText, permission: PERMISSIONS.LOG_VIEW },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { isCollapsed, toggleCollapse, isMobileOpen, setIsMobileOpen } = useLayout();
  const { hasPermission } = usePermission();

  // Accordion open/close state for sections (CPIP style)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  // Floating Tooltip state for Collapsed Sidebar
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    title: string;
    badge?: string;
    top: number;
  } | null>(null);

  // Auto-expand section containing active route on load or route change
  useEffect(() => {
    const updated: Record<string, boolean> = { ...openSections };
    navSections.forEach((section) => {
      const isChildActive = section.items.some((item) =>
        item.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(item.href)
      );
      if (isChildActive) {
        updated[section.title] = true;
      }
    });
    setOpenSections(updated);
  }, [pathname]);

  const toggleSection = (title: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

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
            className="flex items-center gap-3 overflow-hidden"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-md transition-transform duration-200 hover:scale-105">
              <Coffee className="h-5 w-5" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col leading-none">
                <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
                  CareSago
                </span>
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

        {/* Navigation Sections */}
        <nav
          onScroll={() => setHoveredTooltip(null)}
          className="flex-1 overflow-y-auto px-2 py-4 space-y-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* Main standalone items (Dashboard) */}
          {mainNavItems.map((item) => {
            if (item.permission && !hasPermission(item.permission)) return null;
            const isActive = pathname === item.href;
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
                  'flex items-center gap-3 rounded-lg text-xs font-medium transition-all duration-150 group relative',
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
              </Link>
            );
          })}

          {/* Accordion Dropdown Sections (CPIP Style) */}
          {navSections.map((section) => {
            const visibleItems = section.items.filter(
              (item) => !item.permission || hasPermission(item.permission)
            );

            if (visibleItems.length === 0) return null;

            const isAnyChildActive = visibleItems.some((item) =>
              item.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(item.href)
            );
            const isOpen = openSections[section.title] ?? isAnyChildActive;
            const SectionIcon = section.icon;

            return (
              <div key={section.title} className="space-y-1">
                {/* Section Header Button (Expanded Mode Only) */}
                {!isCollapsed && (
                  <button
                    onClick={() => toggleSection(section.title)}
                    className={cn(
                      'flex w-full items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg transition-colors group',
                      isAnyChildActive
                        ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/5'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60'
                    )}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <SectionIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{section.title}</span>
                    </div>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 transition-transform duration-200 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200',
                        isOpen ? 'rotate-180' : 'rotate-0'
                      )}
                    />
                  </button>
                )}

                {/* Module Items */}
                {(isOpen || isCollapsed) && (
                  <div className={cn('space-y-1', !isCollapsed && 'pl-4 border-l border-slate-200 dark:border-slate-800 ml-4 my-1')}>
                    {visibleItems.map((item) => {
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
                            'flex items-center gap-2.5 rounded-lg text-xs font-medium transition-all duration-150 group relative',
                            isCollapsed ? 'justify-center h-10 w-10 mx-auto py-0' : 'px-2.5 py-2',
                            isActive
                              ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0 transition-colors duration-150',
                              isActive
                                ? 'text-white'
                                : 'text-slate-500 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white'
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
                  </div>
                )}
              </div>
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
