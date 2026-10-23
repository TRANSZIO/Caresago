'use client';

import React from 'react';
import { useWebSocket } from '../../providers/WebSocketProvider';
import { Activity, Radio } from 'lucide-react';

export function LiveStreamBadge() {
  const { isConnected } = useWebSocket();

  if (isConnected) {
    return (
      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-2 rounded-xl px-2.5 py-1 border border-emerald-500/20 bg-emerald-500/10 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 transition-all duration-300"
          title="WebSocket Live Stream Connected. Zero polling."
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <div className="flex items-center gap-1 font-semibold text-[11px] uppercase tracking-wider">
            <Radio className="h-3 w-3 text-emerald-500" />
            <span>Live</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-2.5 py-1 border border-amber-500/20 text-xs font-medium text-amber-600 dark:text-amber-400"
      title="Connecting to WebSocket live stream..."
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
      </span>
      <span className="font-medium text-[11px]">Connecting...</span>
    </div>
  );
}
