'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { AuthUser, AuthSession } from '../types/auth';
import { authService } from '../services/auth.service';
import {
  getStoredToken,
  setStoredToken,
  removeStoredToken,
  getOrCreateBrowserId,
  getSessionChannel,
} from '../lib/auth';
import { AUTH_COOKIE_NAME } from '../lib/constants';
import { wsClient } from '../realtime/websocket';

interface AuthContextType {
  user: AuthUser | null;
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; message?: string; isNetworkError?: boolean }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PUBLIC_ROUTES = ['/login'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname);

  const fetchSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setSession(null);
      removeStoredToken();
      setIsLoading(false);
      return;
    }

    if (typeof document !== 'undefined' && !document.cookie.includes(`${AUTH_COOKIE_NAME}=`)) {
      document.cookie = `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; path=/; max-age=604800; SameSite=Lax`;
    }

    // Maximum 5-second fallback timer so the user is never stuck in loading state indefinitely
    const safetyTimer = setTimeout(() => {
      setIsLoading(false);
    }, 5000);

    try {
      const data = await authService.getSession();
      setUser(data.user);
      setSession(data.session);
    } catch {
      setUser(null);
      setSession(null);
      removeStoredToken();
    } finally {
      clearTimeout(safetyTimer);
      setIsLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  // Cross-tab synchronization via BroadcastChannel (Requirement 11)
  useEffect(() => {
    const channel = getSessionChannel();
    if (!channel) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'LOGOUT') {
        setUser(null);
        setSession(null);
        queryClient.clear();
        wsClient.disconnect();
        router.push('/login');
      } else if (event.data?.type === 'TOKEN_UPDATED') {
        fetchSession();
      }
    };

    channel.addEventListener('message', handleMessage);
    return () => {
      channel.removeEventListener('message', handleMessage);
    };
  }, [fetchSession, queryClient, router]);

  // Protected Route Redirection (Requirement 8 & 39)
  useEffect(() => {
    if (!isLoading) {
      if (!user && !isPublicRoute) {
        router.replace('/login');
      } else if (user && isPublicRoute) {
        router.replace('/dashboard');
      }
    }
  }, [user, isLoading, isPublicRoute, router]);

  const login = async (username: string, password: string) => {
    try {
      const browserId = getOrCreateBrowserId();
      const data = await authService.login({
        username,
        password,
        browser_id: browserId,
      });

      const authToken = data.accessToken || data.token || '';
      if (authToken) {
        setStoredToken(authToken);
      }
      setUser(data.user);
      setSession(data.session ?? null);
      setIsLoading(false);

      // Connect WebSocket immediately after authentication
      wsClient.connect();

      router.push('/dashboard');
      return { success: true };
    } catch (err: unknown) {
      const isNet =
        !err ||
        typeof err !== 'object' ||
        !('response' in err) ||
        (err as { code?: string }).code === 'ERR_NETWORK' ||
        (err as { code?: string }).code === 'ECONNABORTED' ||
        (err as { message?: string }).message?.toLowerCase().includes('network');

      if (isNet) {
        return {
          success: false,
          isNetworkError: true,
          message: 'Network Error: Cannot connect to CareSago server. Please check your network connection or verify the server status.',
        };
      }

      const msg =
        err && typeof err === 'object' && 'response' in err && (err as { response?: { data?: { message?: string } } }).response?.data?.message
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : 'Invalid credentials. Please verify your email and password.';
      return { success: false, isNetworkError: false, message: msg };
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore
    } finally {
      removeStoredToken();
      setUser(null);
      setSession(null);
      queryClient.clear();
      wsClient.disconnect();
      router.push('/login');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshSession: fetchSession,
      }}
    >
      {isLoading && !user && !isPublicRoute ? (
        <div className="flex h-screen w-screen items-center justify-center bg-slate-50 dark:bg-slate-950 font-ubuntu">
          <div className="flex flex-col items-center gap-4">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent"></div>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              Verifying CareSago session...
            </p>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
