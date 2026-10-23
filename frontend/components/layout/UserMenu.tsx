/**
 * @file UserMenu.tsx
 * @description Header User Profile Dropdown & Logout Confirmation Dialog (CPIP Design).
 *
 * @developer_reference
 * - Displays active user avatar, name, email, and primary RBAC role badge in the top navigation bar.
 * - Provides direct links to `/profile` (Profile Settings).
 * - Manages the logout confirmation dialog flow before session invalidation.
 */

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../providers/AuthProvider';
import { LogOut, ShieldCheck, Settings, AlertTriangle } from 'lucide-react';
import { ConfirmModal } from '../common/ConfirmModal';

export function UserMenu() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent | PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleConfirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
  };

  const activeUser = mounted ? user : null;
  const displayRole = activeUser?.roles?.[0] || 'SUPER_ADMIN';
  const displayName = activeUser?.username || 'Admin User';
  const displayEmail = activeUser?.email || `${activeUser?.username || 'user'}@caresago.com`;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <>
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2 px-2 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none cursor-pointer"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
            {initial}
          </div>
          <div className="hidden md:flex flex-col text-left leading-tight">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[140px]">
              {displayName}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">{displayRole}</span>
          </div>
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-64 z-50 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-xl dark:border-slate-800/80 dark:bg-[#0c121e] animate-in fade-in-50 zoom-in-95">
            <div className="p-2 font-normal">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                  {initial}
                </div>
                <div className="flex flex-col min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate leading-tight">
                    {displayName}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                    {displayEmail}
                  </p>
                  <div className="pt-0.5">
                    <span className="inline-flex items-center text-[9px] px-1.5 py-0 font-semibold gap-1 rounded bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <ShieldCheck className="h-2.5 w-2.5" />
                      {displayRole}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  router.push('/profile');
                }}
                className="flex w-full items-center cursor-pointer text-xs py-2 px-2.5 rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
              >
                <Settings className="mr-2 h-3.5 w-3.5 text-emerald-500" />
                <span>Profile Settings</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowLogoutConfirm(true);
                }}
                className="flex w-full items-center text-rose-600 dark:text-rose-400 font-medium cursor-pointer text-xs py-2 px-2.5 rounded-lg hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="mr-2 h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CPIP Logout Confirmation Dialog */}
      <ConfirmModal
        isOpen={showLogoutConfirm}
        title="Confirm Sign Out"
        message="Are you sure you want to end your current session? You will need to log back in to access the dashboard."
        confirmText="Yes, Sign Out"
        cancelText="Cancel"
        variant="danger"
        icon={<LogOut className="h-5 w-5" />}
        onConfirm={handleConfirmLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </>
  );
}
