'use client';

import { useAuth } from '../providers/AuthProvider';

export function useSession() {
  const { session, user, refreshSession } = useAuth();

  return {
    session,
    user,
    refreshSession,
    sessionId: session?.sessionId,
    browserId: session?.browserId,
  };
}
