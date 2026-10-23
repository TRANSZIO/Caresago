import { apiClient } from '../lib/axios';

export const sessionService = {
  async listSessions(params?: { page?: number; limit?: number; userId?: number; status?: string }) {
    const res = await apiClient.get('/sessions', { params });
    return res.data.data;
  },

  async revokeSession(sessionId: string) {
    const res = await apiClient.delete(`/sessions/${sessionId}`);
    return res.data.data;
  },
};
