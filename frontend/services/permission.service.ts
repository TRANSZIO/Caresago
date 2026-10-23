import { apiClient } from '../lib/axios';
import { PermissionItem } from '../types/permission';

export const permissionService = {
  async listPermissions(): Promise<PermissionItem[]> {
    const res = await apiClient.get('/permissions');
    return res.data.data;
  },

  async createPermission(payload: {
    permission_name: string;
    permission_code: string;
    module_name?: string;
    description?: string;
  }) {
    const res = await apiClient.post('/permissions', payload);
    return res.data.data;
  },

  async updatePermission(id: number, payload: {
    permission_name?: string;
    module_name?: string;
    description?: string;
  }) {
    const res = await apiClient.put(`/permissions/${id}`, payload);
    return res.data.data;
  },

  async deletePermission(id: number) {
    const res = await apiClient.delete(`/permissions/${id}`);
    return res.data.data;
  },

  async assignDirectPermission(payload: {
    user_id: number;
    permission_id: number;
    effect?: 'ALLOW' | 'DENY';
    start_at?: string;
    end_at?: string;
  }) {
    const res = await apiClient.post('/permissions/assign', payload);
    return res.data.data;
  },

  async revokeDirectPermission(userId: number, permissionId: number) {
    const res = await apiClient.delete(`/permissions/${userId}/${permissionId}`);
    return res.data.data;
  },
};
