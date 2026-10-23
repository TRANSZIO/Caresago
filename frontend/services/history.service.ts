import { apiClient } from '../lib/axios';

export const historyService = {
  async listHistory(params?: { page?: number; limit?: number; entityType?: string; entityId?: string }) {
    const res = await apiClient.get('/history', { params });
    return res.data.data;
  },

  async listLoginHistory(params?: { page?: number; limit?: number; userId?: number }) {
    const res = await apiClient.get('/history/login', { params });
    return res.data.data;
  },
};
