import { apiClient } from '../lib/axios';
import { PaymentConfigItem } from '../types/payment';

export const paymentService = {
  async listPaymentConfigs(params?: {
    mine?: boolean;
    user_id?: number;
    machine_id?: number;
  }): Promise<PaymentConfigItem[]> {
    const res = await apiClient.get('/payment-config', { params });
    return res.data.data;
  },

  async createPaymentConfig(payload: {
    user_id?: number;
    provider: string;
    merchant_id: string;
    store_id?: string;
    terminal_id?: string;
    provider_id?: string;
    client_id?: string;
    client_secret?: string;
    api_key?: string;
    api_secret?: string;
    salt_key?: string;
    salt_index?: string;
    environment?: string;
    status?: string;
  }) {
    const res = await apiClient.post('/payment-config', payload);
    return res.data.data;
  },

  async updatePaymentConfig(id: number, payload: Partial<PaymentConfigItem>) {
    const res = await apiClient.put(`/payment-config/${id}`, payload);
    return res.data.data;
  },

  async deletePaymentConfig(id: number) {
    const res = await apiClient.delete(`/payment-config/${id}`);
    return res.data.data;
  },

  async revealSecrets(id: number, password: string): Promise<PaymentConfigItem> {
    const res = await apiClient.post(`/payment-config/${id}/reveal`, { password });
    return res.data.data;
  },

  async revealPaymentCredentials(password: string): Promise<PaymentConfigItem> {
    const res = await apiClient.post('/payment-config/reveal-me', { password });
    return res.data.data;
  },
};
