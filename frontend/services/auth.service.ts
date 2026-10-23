import { apiClient } from '../lib/axios';
import { LoginResponseData, AuthUser } from '../types/auth';

export const authService = {
  async login(payload: { username: string; password: string; browser_id?: string; browser?: string; device?: string; device_info?: string }) {
    const res = await apiClient.post<{ success: boolean; data: LoginResponseData }>('/auth/login', payload);
    return res.data.data;
  },

  async refreshToken(refreshToken: string) {
    const res = await apiClient.post<{ success: boolean; data: LoginResponseData }>('/auth/refresh', { refreshToken });
    return res.data.data;
  },

  async logout() {
    const res = await apiClient.post('/auth/logout');
    return res.data;
  },

  async getMe() {
    const res = await apiClient.get<{ success: boolean; data: AuthUser }>('/auth/me');
    return res.data.data;
  },

  async getSession() {
    const res = await apiClient.get<{ success: boolean; data: { user: AuthUser; session?: any } }>('/auth/session');
    return res.data.data;
  },

  async checkEmail(email: string) {
    const res = await apiClient.post<{ success: boolean; data: { exists: boolean; username?: string; message: string } }>('/auth/check-email', { email });
    return res.data.data;
  },

  async sendForgotPasswordOtp(email: string) {
    const res = await apiClient.post<{ success: boolean; data: { message: string; otp?: string } }>('/auth/forgot-password/send-otp', { email });
    return res.data.data;
  },

  async resetPasswordWithOtp(payload: { email: string; otp: string; newPassword: string }) {
    const res = await apiClient.post<{ success: boolean; data: { message: string } }>('/auth/forgot-password/reset', payload);
    return res.data.data;
  },
};
