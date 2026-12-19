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
    connection?: string;
    productMode?: string;
    paymentType?: string;
    connectivity?: string;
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
    connectivity?: string;
    image_url?: string;
    assigned_user_id?: number;
    product_mode?: 'SINGLE' | 'MULTI';
    spring_count?: number;
    spring_support?: number;
    item_vend_select?: number;
    quantity_max?: number;
    auto_vend?: boolean;
    motor_feedback?: boolean;
    drop_sensor?: boolean;
    stock_visible?: boolean;
    stock_check?: boolean;
    error_auto?: boolean;
    error_timeout?: number;
    heartbeat_time?: number;
    admin_flag?: number;
    user_flag?: number;
    payment_options?: {
      payment_type?: string;
      free_vend?: boolean;
      upi?: boolean;
      coin?: boolean;
      cash?: boolean;
      rfid?: boolean;
      upi_category?: number;
      qr_format?: 'STRING' | 'ARRAY';
      payment_detail_id?: number | null;
      static_qr_url?: string | null;
      qr_code_id?: string | null;
      store_id?: string | null;
    };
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
    payload?: {
      static_qr_url?: string;
      qr_code_id?: string;
      store_id?: string;
      upi_category?: number;
      payment_detail_id?: number | null;
    }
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
    machine?: { id: number; machine_id: string; product_mode: 'SINGLE' | 'MULTI' };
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

  async refillAllSprings(
    machineId: number,
    items?: Array<{ spring_id?: number; spring_number?: number; current_stock: number }>
  ): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post(`/inventory/machines/${machineId}/refill-all`, items ? { items } : {});
    return res.data.data;
  },

  async resetSpringError(springId: number): Promise<MachineSpringItem> {
    const res = await apiClient.post(`/inventory/springs/${springId}/reset-error`);
    return res.data.data;
  },

  async resetAllSpringErrors(machineId: number): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post(`/inventory/machines/${machineId}/reset-errors`);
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
    summary?: {
      grossRevenue: number;
      netRevenue: number;
      refundedAmount: number;
      totalRevenue: number;
      successCount: number;
      refundCount: number;
    };
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const res = await apiClient.get('/transactions', { params });
    return res.data.data;
  },

  async getTransactionSummary(params?: {
    machineIds?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    grossRevenue: number;
    netRevenue: number;
    refundedAmount: number;
    totalRevenue: number;
    successCount: number;
    refundCount: number;
    totalTransactions: number;
  }> {
    const res = await apiClient.get('/transactions/summary', { params });
    return res.data.data;
  },

  async getDashboardAnalytics(days: number = 14): Promise<{
    topSellingProducts: Array<{
      productId: number | null;
      name: string;
      productCode: string;
      category: string | null;
      imageUrl: string | null;
      unitsSold: number;
      transactionCount: number;
      revenue: number;
    }>;
    topSellingMachines: Array<{
      machineDbId: number;
      machineId: string;
      machineName: string;
      location: string | null;
      isOnline: boolean;
      transactionCount: number;
      successCount: number;
      refundCount: number;
      unitsSold: number;
      grossRevenue: number;
      netRevenue: number;
    }>;
    paymentBreakdown: Array<{
      method: string;
      count: number;
      successCount: number;
      revenue: number;
      percentage: number;
    }>;
    salesTrend: Array<{
      date: string;
      label: string;
      grossRevenue: number;
      netRevenue: number;
      refundedAmount: number;
      transactionCount: number;
      successCount: number;
    }>;
    downtimeMetrics: {
      connectedSeconds: number;
      disconnectedSeconds: number;
      totalSeconds: number;
      uptimeRatio: number;
      downtimeRatio: number;
      machines: Array<{
        machineDbId: number;
        machineId: string;
        machineName: string;
        isOnline: boolean;
        connectedSeconds: number;
        disconnectedSeconds: number;
        uptimeRatio: number;
        downtimeRatio: number;
        hasTelemetry?: boolean;
      }>;
    };
    vennMetrics: {
      totalMachines: number;
      salesCount: number;
      performanceCount: number;
      healthCount: number;
      regions: {
        onlySales: number;
        onlyPerformance: number;
        onlyHealth: number;
        salesAndPerformance: number;
        salesAndHealth: number;
        performanceAndHealth: number;
        allThree: number;
        inactiveCount: number;
      };
    };
  }> {
    const res = await apiClient.get('/transactions/analytics', { params: { days } });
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
