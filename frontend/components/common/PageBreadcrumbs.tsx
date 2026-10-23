'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, Home } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageBreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

/**
 * Standardized PageBreadcrumbs Component
 * Provides a unified, consistent breadcrumb trail across all CareSago pages.
 * Always originates at Dashboard -> Section -> Resource -> Action.
 */
export function PageBreadcrumbs({ items, className = '' }: PageBreadcrumbsProps) {
  return (
    <nav
      className={`flex items-center gap-1.5 text-xs text-slate-500 font-medium ${className}`}
      aria-label="Breadcrumb"
    >
      <Link
        href="/dashboard"
        className="flex items-center gap-1 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
      >
        <Home className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
        <span>Dashboard</span>
      </Link>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${index}`}>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400/80 dark:text-slate-600 shrink-0" />
            {item.href && !isLast ? (
              <Link
                href={item.href}
                className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors truncate max-w-[160px] sm:max-w-xs"
              >
                {item.label}
              </Link>
            ) : (
              <span className="text-slate-800 dark:text-slate-200 font-bold truncate max-w-[200px] sm:max-w-sm">
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
