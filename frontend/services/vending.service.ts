import { apiClient } from '../lib/axios';
import {
  MachineItem,
  ProductItem,
  MachineSpringItem,
  TransactionItem,
  MachineErrorItem,
} from '../types/vending';

export const vendingService = {
  // Machines
  async listMachines(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }): Promise<{ items: MachineItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const res = await apiClient.get('/machines', { params });
    return res.data.data;
  },

  async getMachineById(id: number): Promise<MachineItem> {
    const res = await apiClient.get(`/machines/${id}`);
    return res.data.data;
  },

  async createMachine(payload: {
    machine_id: string;
    machine_name: string;
    vendor_id?: string;
    machine_type?: string;
    model_type?: string;
    location?: string;
    description?: string;
    image_url?: string;
    assigned_user_id?: number;
    product_mode?: 'SINGLE' | 'MULTI';
    spring_count?: number;
  }): Promise<MachineItem> {
    const res = await apiClient.post('/machines', payload);
    return res.data.data;
  },

  async uploadMachineImage(payload: { image: string; filename?: string }): Promise<{
    url: string;
    relative_path: string;
    filename: string;
    size_bytes: number;
    format: string;
  }> {
    const res = await apiClient.post('/machines/upload-image', payload);
    return res.data.data;
  },

  async updateMachine(id: number, payload: Partial<MachineItem> & { assigned_user_id?: number | null }): Promise<MachineItem> {
    const res = await apiClient.put(`/machines/${id}`, payload);
    return res.data.data;
  },

  async updateMachineConfig(id: number, payload: any): Promise<any> {
    const res = await apiClient.put(`/machines/${id}/config`, payload);
    return res.data.data;
  },

  async deleteMachine(id: number): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete(`/machines/${id}`);
    return res.data.data;
  },

  async syncMachineConfig(id: number): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post(`/machines/${id}/sync-config`);
    return res.data.data;
  },

  async triggerTestVend(id: number, springNumber: number = 1, amount: number = 5): Promise<{ success: boolean; transaction_id: string; message: string }> {
    const res = await apiClient.post(`/machines/${id}/trigger-vend`, { spring_number: springNumber, amount });
    return res.data.data;
  },

  async updateStaticQr(
    id: number,
    payload?: { static_qr_url?: string; upi_category?: number; payment_detail_id?: number | null }
  ): Promise<{ success: boolean; qr_url: string; message: string }> {
    const res = await apiClient.post(`/machines/${id}/update-static-qr`, payload || {});
    return res.data.data;
  },

  // Products
  async listProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: string;
  }): Promise<{ items: ProductItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const res = await apiClient.get('/products', { params });
    return res.data.data;
  },

  async getProductById(id: number): Promise<ProductItem> {
    const res = await apiClient.get(`/products/${id}`);
    return res.data.data;
  },

  async verifyProductCode(code: string, excludeId?: number): Promise<{ code: string; available: boolean; message: string }> {
    const res = await apiClient.get('/products/verify-code', { params: { code, excludeId } });
    return res.data.data;
  },

  async uploadProductImage(payload: { image: string; filename?: string }): Promise<{
    url: string;
    relative_path: string;
    filename: string;
    size_bytes: number;
    format: string;
  }> {
    const res = await apiClient.post('/products/upload-image', payload);
    return res.data.data;
  },

  async createProduct(payload: {
    product_code: string;
    item_number?: number;
    name: string;
    description?: string;
    category?: string;
    price?: number;
    image_url?: string;
  }): Promise<ProductItem> {
    const res = await apiClient.post('/products', payload);
    return res.data.data;
  },

  async updateProduct(id: number, payload: Partial<ProductItem>): Promise<ProductItem> {
    const res = await apiClient.put(`/products/${id}`, payload);
    return res.data.data;
  },

  async deleteProduct(id: number): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete(`/products/${id}`);
    return res.data.data;
  },

  // Inventory
  async getMachineInventory(machineId: number): Promise<{
    springs: MachineSpringItem[];
    summary: { springCount: number; totalCapacity: number; totalCurrentStock: number; stockPercentage: number };
  }> {
    const res = await apiClient.get(`/inventory/machines/${machineId}`);
    return res.data.data;
  },

  async createSpring(
    machineId: number,
    payload: Partial<MachineSpringItem>
  ): Promise<MachineSpringItem> {
    const res = await apiClient.post(`/inventory/machines/${machineId}/springs`, payload);
    return res.data.data;
  },

  async updateSpring(springId: number, payload: Partial<MachineSpringItem>): Promise<MachineSpringItem> {
    const res = await apiClient.put(`/inventory/springs/${springId}`, payload);
    return res.data.data;
  },

  async deleteSpring(springId: number): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete(`/inventory/springs/${springId}`);
    return res.data.data;
  },

  async refillSpring(springId: number, quantity?: number): Promise<MachineSpringItem> {
    const res = await apiClient.post(`/inventory/springs/${springId}/refill`, { quantity });
    return res.data.data;
  },

  async refillAllSprings(machineId: number): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post(`/inventory/machines/${machineId}/refill-all`);
    return res.data.data;
  },

  // Transactions
  async listTransactions(params?: {
    page?: number;
    limit?: number;
    machineId?: number;
    machineIds?: string;
    status?: string;
    statuses?: string;
    paymentTypes?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    items: TransactionItem[];
    summary?: { totalRevenue: number; successCount: number };
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const res = await apiClient.get('/transactions', { params });
    return res.data.data;
  },

  async refundTransaction(id: number, reason?: string): Promise<TransactionItem> {
    const res = await apiClient.post(`/transactions/${id}/refund`, { reason });
    return res.data.data;
  },

  // Errors & Alarms
  async listErrors(params?: {
    page?: number;
    limit?: number;
    machineId?: number;
    status?: string;
    search?: string;
  }): Promise<{ items: MachineErrorItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const res = await apiClient.get('/machine-errors', { params });
    return res.data.data;
  },

  async resolveError(id: number): Promise<MachineErrorItem> {
    const res = await apiClient.post(`/machine-errors/${id}/resolve`);
    return res.data.data;
  },
};
