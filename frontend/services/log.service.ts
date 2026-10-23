import { apiClient } from '../lib/axios';

export const logService = {
  async listLogs(params?: { page?: number; limit?: number; userId?: number; module?: string; eventType?: string }) {
    const res = await apiClient.get('/logs', { params });
    return res.data.data;
  },
};
