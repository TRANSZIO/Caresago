'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
  icon?: React.ReactNode;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  icon,
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen || !mounted) return null;

  const colorStyles = {
    danger: {
      iconBg: 'bg-rose-500/10 text-rose-500',
      btnBg: 'bg-rose-600 hover:bg-rose-700 text-white',
      defaultIcon: <AlertTriangle className="h-5 w-5" />,
    },
    warning: {
      iconBg: 'bg-amber-500/10 text-amber-500',
      btnBg: 'bg-amber-600 hover:bg-amber-700 text-white',
      defaultIcon: <AlertTriangle className="h-5 w-5" />,
    },
    primary: {
      iconBg: 'bg-emerald-500/10 text-emerald-500',
      btnBg: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      defaultIcon: <AlertTriangle className="h-5 w-5" />,
    },
  }[variant];

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isLoading) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0c121e] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full ${colorStyles.iconBg} mb-2`}>
          {icon || colorStyles.defaultIcon}
        </div>
        <h3 className="text-center font-bold text-base text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="mt-1 text-center text-xs text-slate-500 dark:text-slate-400">
          {message}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl ${colorStyles.btnBg} py-2 text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50`}
          >
            {isLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
