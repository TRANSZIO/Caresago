'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MoreVertical,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';

interface SpiralRowActionsProps {
  springNumber: number;
  hasError: boolean;
  isEnabledAndConfigured: boolean;
  canReset?: boolean;
  canRefill?: boolean;
  canConfigure?: boolean;
  canDelete?: boolean;
  isResetting?: boolean;
  isRefilling?: boolean;
  isDeleting?: boolean;
  onReset?: () => void;
  onRefill?: () => void;
  onConfigure?: () => void;
  onDelete?: () => void;
  align?: 'center' | 'right';
}

type ActionKey = 'reset' | 'refill' | 'configure' | 'delete';

interface MenuPosition {
  top: number;
  left: number;
}

/**
 * Compact row actions for Product & Spiral tables: displays one contextual
 * primary pill (Reset > Refill > Configure) plus a portal-rendered overflow
 * menu for secondary actions so table overflow wrappers never clip dropdowns.
 */
export function SpiralRowActions({
  springNumber,
  hasError,
  isEnabledAndConfigured,
  canReset = false,
  canRefill = false,
  canConfigure = false,
  canDelete = false,
  isResetting = false,
  isRefilling = false,
  isDeleting = false,
  onReset,
  onRefill,
  onConfigure,
  onDelete,
  align = 'center',
}: SpiralRowActionsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const allowReset = Boolean(canReset && hasError && onReset);
  const allowRefill = Boolean(canRefill && isEnabledAndConfigured && onRefill);
  const allowConfigure = Boolean(canConfigure && onConfigure);
  const allowDelete = Boolean(canDelete && onDelete);

  let primaryKey: ActionKey | null = null;
  if (allowReset) {
    primaryKey = 'reset';
  } else if (allowRefill) {
    primaryKey = 'refill';
  } else if (allowConfigure) {
    primaryKey = 'configure';
  }

  const secondaryActions: Array<{
    key: ActionKey;
    label: string;
    disabled: boolean;
    danger?: boolean;
    onClick: () => void;
    icon: React.ReactNode;
  }> = [];

  if (allowRefill && primaryKey !== 'refill' && onRefill) {
    secondaryActions.push({
      key: 'refill',
      label: 'Refill Stock',
      disabled: isRefilling,
      onClick: onRefill,
      icon: <RefreshCw className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />,
    });
  }

  if (allowConfigure && primaryKey !== 'configure' && onConfigure) {
    secondaryActions.push({
      key: 'configure',
      label: 'Configure Spiral',
      disabled: false,
      onClick: onConfigure,
      icon: <Sliders className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />,
    });
  }

  if (allowReset && primaryKey !== 'reset' && onReset) {
    secondaryActions.push({
      key: 'reset',
      label: 'Reset Error',
      disabled: isResetting,
      onClick: onReset,
      icon: <RotateCcw className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />,
    });
  }

  if (allowDelete && onDelete) {
    secondaryActions.push({
      key: 'delete',
      label: 'Delete Spiral',
      disabled: isDeleting,
      danger: true,
      onClick: onDelete,
      icon: <Trash2 className="h-3.5 w-3.5 text-red-500" />,
    });
  }

  const openMenu = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 176;
    const hasDangerDivider =
      secondaryActions.some((a) => a.danger) && secondaryActions.some((a) => !a.danger);
    const estimatedHeight = secondaryActions.length * 34 + (hasDangerDivider ? 17 : 12);
    const openUpward = rect.bottom + 6 + estimatedHeight > window.innerHeight - 12;
    const top = openUpward
      ? Math.max(8, rect.top - estimatedHeight - 6)
      : rect.bottom + 6;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    setMenuPos({ top, left });
    setMenuOpen(true);
  };

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    const handleViewportChange = () => {
      setMenuOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [menuOpen]);

  if (!primaryKey && secondaryActions.length === 0) {
    return <span className="text-[11px] text-slate-400">—</span>;
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${
        align === 'right' ? 'justify-end' : 'justify-center'
      }`}
    >
      {primaryKey === 'reset' && onReset && (
        <button
          type="button"
          onClick={onReset}
          disabled={isResetting}
          className="h-7 min-w-[78px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-600 text-red-600 dark:text-red-400 hover:text-white border border-red-500/25 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
          title={`Reset Spiral #${springNumber}`}
        >
          <RotateCcw className="h-3 w-3 shrink-0" />
          <span>Reset</span>
        </button>
      )}

      {primaryKey === 'refill' && onRefill && (
        <button
          type="button"
          onClick={onRefill}
          disabled={isRefilling}
          className="h-7 min-w-[78px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-400 hover:text-white border border-emerald-500/25 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50"
          title={`Refill Spiral #${springNumber}`}
        >
          <RefreshCw className="h-3 w-3 shrink-0" />
          <span>Refill</span>
        </button>
      )}

      {primaryKey === 'configure' && onConfigure && (
        <button
          type="button"
          onClick={onConfigure}
          className="h-7 min-w-[78px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-600 text-slate-700 dark:text-slate-200 hover:text-white border border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
          title={`Configure Spiral #${springNumber}`}
        >
          <Sliders className="h-3 w-3 shrink-0" />
          <span>Configure</span>
        </button>
      )}

      {secondaryActions.length > 0 && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => (menuOpen ? setMenuOpen(false) : openMenu())}
          aria-label={`More actions for Spiral #${springNumber}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border transition cursor-pointer ${
            menuOpen
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
          title="More actions"
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </button>
      )}

      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[9999] w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-xs"
          >
            {secondaryActions.map((action, index) => {
              const showDivider = action.danger && index > 0;
              return (
                <React.Fragment key={action.key}>
                  {showDivider && (
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={action.disabled}
                    onClick={() => {
                      setMenuOpen(false);
                      action.onClick();
                    }}
                    className={`w-full px-3 py-1.5 flex items-center gap-2 text-left font-medium transition cursor-pointer disabled:opacity-50 ${
                      action.danger
                        ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {action.icon}
                    <span>{action.label}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
