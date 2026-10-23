'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Home } from 'lucide-react';

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0 || (segments.length === 1 && segments[0] === 'dashboard')) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <Home className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
        <span className="font-semibold text-slate-800 dark:text-slate-200">Dashboard</span>
      </div>
    );
  }

  return (
    <nav className="flex items-center space-x-1 text-xs text-slate-500 dark:text-slate-400">
      <Link href="/dashboard" className="hover:text-teal-600 dark:hover:text-teal-400 flex items-center gap-1 transition-colors">
        <Home className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
      </Link>
      {segments.map((segment, idx) => {
        const url = `/${segments.slice(0, idx + 1).join('/')}`;
        const isLast = idx === segments.length - 1;
        const isNumeric = !isNaN(Number(segment));
        const title = isNumeric
          ? `#${segment}`
          : segment.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

        return (
          <React.Fragment key={url}>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400/60 dark:text-slate-600" />
            {isLast ? (
              <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[150px] sm:max-w-xs">
                {title}
              </span>
            ) : (
              <Link href={url} className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors truncate max-w-[120px]">
                {title}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
