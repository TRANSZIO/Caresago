'use client';

import { useAuth } from '../providers/AuthProvider';
import { hasPermission, hasAnyPermission, hasAllPermissions } from '../lib/permissions';

export function usePermission() {
  const { user } = useAuth();
  const permissions = user?.permissions || [];

  return {
    permissions,
    hasPermission: (code: string) => hasPermission(permissions, code),
    hasAnyPermission: (codes: string[]) => hasAnyPermission(permissions, codes),
    hasAllPermissions: (codes: string[]) => hasAllPermissions(permissions, codes),
  };
}
