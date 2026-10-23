import React from 'react';

interface StatusBadgeProps {
  status: string | null | undefined;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  if (!status) return null;

  const upper = status.toUpperCase();

  let styles = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  let dotColor = 'bg-slate-400';

  if (upper === 'ACTIVE' || upper === 'SUCCESS' || upper === 'ALLOW') {
    styles = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/40';
    dotColor = 'bg-emerald-500';
  } else if (upper === 'SUSPENDED' || upper === 'EXPIRED' || upper === 'WARN') {
    styles = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/40';
    dotColor = 'bg-amber-500';
  } else if (upper === 'REVOKED' || upper === 'INACTIVE' || upper === 'LOGGED_OUT' || upper === 'DENY' || upper === 'ERROR' || upper === 'SECURITY') {
    styles = 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800/40';
    dotColor = 'bg-red-500';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      {upper}
    </span>
  );
}
