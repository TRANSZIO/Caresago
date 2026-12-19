export interface MachineItem {
  id: number;
  machine_id: string;
  vendor_id: string;
  machine_name: string;
  machine_type: string;
  model_type: string;
  location?: string | null;
  description?: string | null;
  connectivity?: '4G' | 'BLE' | 'WIFI' | 'LAN' | string | null;
  image_url?: string | null;
  status: 'ONLINE' | 'OFFLINE' | 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
  assigned_user_id?: number | null;
  assigned_user?: {
    id: number;
    username: string;
    full_name?: string;
    employee_id?: string;
    email: string;
  } | null;
  last_heartbeat?: string | null;
  qr_data?: string | null;
  extra_data?: Record<string, unknown> | null;
  config?: MachineConfigItem | null;
  springs?: MachineSpringItem[];
  errors?: MachineErrorItem[];
  _count?: {
    springs: number;
    transactions: number;
    errors: number;
  };
  created_at: string;
  updated_at: string;
}

export interface MachineConfigItem {
  id: number;
  machine_id: number;
  vendor_id: string;
  product_mode: 'SINGLE' | 'MULTI';
  item_vend_select: number;
  spring_support: number;
  auto_vend: boolean;
  motor_feedback?: boolean;
  drop_sensor: boolean;
  quantity_max: number;
  stock_visible: boolean;
  stock_check: boolean;
  error_auto: boolean;
  error_timeout: number;
  heartbeat_time?: number;
  admin_flag: number;
  user_flag: number;
  payment_options?: {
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
  } | null;
}

export interface ProductItem {
  id: number;
  product_code: string;
  item_number?: number | null;
  name: string;
  description?: string | null;
  category?: string | null;
  price: string | number;
  image_url?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  created_by?: number | null;
  creator?: {
    id: number;
    username: string;
    full_name?: string | null;
  } | null;
  _count?: {
    springs: number;
    transactions: number;
  };
  springs?: Array<{
    id: number;
    machine_id: number;
    spring_number: number;
    machine?: {
      id: number;
      machine_id: string;
      machine_name: string;
    } | null;
  }>;
}

export interface MachineSpringItem {
  id: number;
  machine_id: number;
  spring_number: number;
  is_enabled: boolean;
  capacity: number;
  current_stock: number;
  low_stock?: number;
  item_number: number;
  price: string | number;
  product_id?: number | null;
  product?: ProductItem | null;
  status: 'READY' | 'EMPTY' | 'DISABLED' | 'MOTOR_ERROR' | 'MOTOR_DROP_SENSOR_ERROR' | 'DROP_SENSOR_ERROR' | 'FAULT';
}

export interface TransactionItem {
  id: number;
  transaction_id: string;
  machine_id: number;
  vendor_id: string;
  utr_no?: string | null;
  payment_gateway_id?: string | null;
  payment_type: string;
  payment_category?: number | null;
  amount: string | number;
  refund_amount: string | number;
  spring_number?: number | null;
  item_number?: number | null;
  quantity: number;
  status: 'PENDING' | 'PAID' | 'SUCCESS' | 'FAILED' | 'REFUND_INITIATED' | 'REFUNDED' | 'REFUND_SUCCESS' | 'REFUND_FAILED';
  vending_status?: string | null;
  error_reason?: string | null;
  timestamp: string;
  machine?: {
    id: number;
    machine_id: string;
    machine_name: string;
    location?: string | null;
  } | null;
  product?: {
    id: number;
    name: string;
    product_code: string;
  } | null;
  user?: {
    id: number;
    username: string;
    full_name?: string;
  } | null;
}

export interface MachineErrorItem {
  id: number;
  machine_id: number;
  vendor_id: string;
  error_code?: string | null;
  topic_id?: string | null;
  error_info: string;
  spring_number?: number | null;
  status: 'ACTIVE' | 'RESOLVED';
  is_read: boolean;
  resolved_at?: string | null;
  created_at: string;
  machine?: {
    id: number;
    machine_id: string;
    machine_name: string;
    location?: string | null;
  } | null;
}
