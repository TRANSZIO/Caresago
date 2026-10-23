export interface SessionPayload {
  userId: number;
  browserId: string;
  ipAddress?: string;
  userAgent?: string;
  deviceInfo?: string;
}
