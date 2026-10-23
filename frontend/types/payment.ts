export interface PaymentConfigItem {
  id: number;
  payment_id: string;
  user_id: number;
  provider: string;
  merchant_id: string;
  store_id?: string | null;
  terminal_id?: string | null;
  provider_id?: string | null;
  client_id?: string | null;
  client_secret?: string | null;
  api_key?: string | null;
  api_secret?: string | null;
  salt_key?: string | null;
  salt_index?: string | null;
  environment: 'SANDBOX' | 'PRODUCTION';
  status: 'ACTIVE' | 'INACTIVE';
  created_at: string;
  user?: {
    id: number;
    username: string;
    employee_id?: string;
    customer_id?: string;
    full_name?: string;
  };
}
