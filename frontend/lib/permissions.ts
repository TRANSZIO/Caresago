function norm(c: string): string {
  return c.toLowerCase().replace(/[\._]/g, '');
}

export function hasPermission(userPermissions: string[] | undefined, requiredPermission: string): boolean {
  if (!userPermissions || userPermissions.length === 0) return false;
  if (userPermissions.includes('*')) return true;
  const target = norm(requiredPermission);
  return userPermissions.some((p) => norm(p) === target);
}

export function hasAnyPermission(userPermissions: string[] | undefined, requiredPermissions: string[]): boolean {
  if (!userPermissions || userPermissions.length === 0) return false;
  if (userPermissions.includes('*')) return true;
  return requiredPermissions.some((req) => hasPermission(userPermissions, req));
}

export function hasAllPermissions(userPermissions: string[] | undefined, requiredPermissions: string[]): boolean {
  if (!userPermissions || userPermissions.length === 0) return false;
  if (userPermissions.includes('*')) return true;
  return requiredPermissions.every((req) => hasPermission(userPermissions, req));
}
