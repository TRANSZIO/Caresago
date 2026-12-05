export const DEFAULT_HEARTBEAT_SECONDS = 60;
export const HEARTBEAT_GRACE_SECONDS = 10;

/**
 * Returns the maximum allowed age (in ms) before a machine is considered OFFLINE:
 * configured heartbeat_time (default 60s) + 10s grace buffer.
 * Example: 30s heartbeat_time -> 40,000ms (40s) check window.
 */
export function getHeartbeatTimeoutMs(heartbeatTimeSeconds?: number | null): number {
  const hbSeconds =
    heartbeatTimeSeconds !== undefined && heartbeatTimeSeconds !== null && heartbeatTimeSeconds > 0
      ? heartbeatTimeSeconds
      : DEFAULT_HEARTBEAT_SECONDS;
  return (hbSeconds + HEARTBEAT_GRACE_SECONDS) * 1000;
}

export function isMachineHeartbeatOnline(
  machine: {
    status?: string | null;
    last_heartbeat?: Date | string | null;
    config?: { heartbeat_time?: number | null } | null;
  },
  nowMs: number = Date.now()
): boolean {
  if (machine.status !== 'ONLINE') return false;
  if (!machine.last_heartbeat) return false;
  return nowMs - new Date(machine.last_heartbeat).getTime() < getHeartbeatTimeoutMs(machine.config?.heartbeat_time);
}
