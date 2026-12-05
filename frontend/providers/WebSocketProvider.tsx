'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthProvider';
import { wsClient } from '../realtime/websocket';
import { setupRealtimeEventHandler } from '../realtime/event-handler';

interface WebSocketContextType {
  isConnected: boolean;
}

const WebSocketContext = createContext<WebSocketContextType>({ isConnected: false });

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      wsClient.disconnect();
      setIsConnected(false);
      return;
    }

    // Connect WebSocket
    wsClient.connect();

    // Register event handler with TanStack Query cache updater
    const unsubscribe = setupRealtimeEventHandler(queryClient);

    // Track connection state
    const unsubscribeStatus = wsClient.subscribe((payload) => {
      if ((payload as any).event === 'CONNECTED') {
        setIsConnected(true);
      } else if ((payload as any).event === 'DISCONNECTED') {
        setIsConnected(false);
      }
    });

    return () => {
      unsubscribe();
      unsubscribeStatus();
    };
  }, [isAuthenticated, queryClient]);

  return (
    <WebSocketContext.Provider value={{ isConnected }}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  return useContext(WebSocketContext);
}
