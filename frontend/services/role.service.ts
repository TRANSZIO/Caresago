import { apiClient } from '../lib/axios';
import { RoleItem } from '../types/role';

export const roleService = {
  async listRoles(params?: { scope?: string; parent_id?: number }): Promise<RoleItem[]> {
    const res = await apiClient.get('/roles', { params });
    return res.data.data;
  },

  async getRoleById(id: number | string): Promise<RoleItem> {
    const res = await apiClient.get(`/roles/${id}`);
    return res.data.data;
  },

  async createRole(payload: {
    role_name: string;
    role_code?: string;
    description?: string;
    permission_ids?: number[];
    created_by?: number;
  }): Promise<RoleItem> {
    const formattedCode =
      payload.role_code || payload.role_name.trim().toUpperCase().replace(/\s+/g, '_');
    const res = await apiClient.post('/roles', {
      role_name: payload.role_name,
      role_code: formattedCode,
      description: payload.description,
      permission_ids: payload.permission_ids,
      created_by: payload.created_by,
    });
    return res.data.data;
  },

  async updateRole(id: number | string, payload: Partial<RoleItem> & { permission_ids?: number[] }): Promise<RoleItem> {
    const res = await apiClient.put(`/roles/${id}`, payload);
    return res.data.data;
  },

  async deleteRole(id: number | string) {
    const res = await apiClient.delete(`/roles/${id}`);
    return res.data.data;
  },

  async assignRole(payload: { user_id: number; role_id: number }) {
    const res = await apiClient.post('/roles/assign', payload);
    return res.data.data;
  },

  async assignPermissionsToRole(roleId: number | string, permissionIds: number[]) {
    const res = await apiClient.put(`/roles/${roleId}/permissions`, { permission_ids: permissionIds });
    return res.data.data;
  },

  async unassignRole(payload: { user_id: number; role_id: number }) {
    const res = await apiClient.post('/roles/unassign', payload);
    return res.data.data;
  },
};
