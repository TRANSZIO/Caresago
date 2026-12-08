import { apiClient } from '../lib/axios';
import { UserItem } from '../types/user';

export const userService = {
  async listUsers(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    role?: string;
    parent_id?: number;
    direct?: boolean;
  }): Promise<{
    items: UserItem[];
    pagination?: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      hasNext: boolean;
      hasPrev: boolean;
    };
    summary?: {
      total: number;
      active: number;
      inactive: number;
    };
    total?: number;
  }> {
    const res = await apiClient.get('/users', { params });
    return res.data.data;
  },

  async getUserById(id: number) {
    const res = await apiClient.get(`/users/${id}`);
    return res.data.data;
  },

  async generateEmployeeId(): Promise<{ employee_id: string }> {
    const res = await apiClient.get('/users/generate-employee-id');
    return res.data.data;
  },

  async createUser(payload: {
    employee_id?: string;
    customer_id?: string;
    full_name?: string;
    username: string;
    email: string;
    password: string;
    mobile_number?: string;
    phone?: string;
    address?: string;
    status?: string;
    role_ids?: number[];
    parent_id?: number;
  }) {
    const res = await apiClient.post('/users', payload);
    return res.data.data;
  },

  async updateUser(id: number, payload: Partial<UserItem> & { password?: string; role_ids?: number[] }) {
    const res = await apiClient.put(`/users/${id}`, payload);
    return res.data.data;
  },

  async updateUserStatus(id: number, status: string) {
    const res = await apiClient.patch(`/users/${id}/status`, { status });
    return res.data.data;
  },

  async deleteUser(id: number) {
    const res = await apiClient.delete(`/users/${id}`);
    return res.data.data;
  },

  async revealPaymentCredentials(password: string) {
    const res = await apiClient.post('/users/me/reveal-payment-credentials', { password });
    return res.data;
  },
};
