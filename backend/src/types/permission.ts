export interface EffectivePermissionResult {
  allowedPermissions: Set<string>;
  deniedPermissions: Set<string>;
  effectiveList: string[];
}
