import React, { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

type ActiveCall = {
  channelId: string;
  channelName: string;
  mode: 'join' | 'start';
  audioOnly: boolean;
};
const Call = lazy(() => import('../components/community/ConnectVoiceHuddle').then((module) => ({
  default: module.ConnectVoiceHuddle,
})));
const ActiveKaLinkContext = createContext<{
  channelId?: string;
  open: (call: ActiveCall) => void;
}>({ open: () => undefined });

export function ActiveKaLinkProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [call, setCall] = useState<ActiveCall | null>(null);
  const [minimized, setMinimized] = useState(false);
  useLayoutEffect(() => { setMinimized(true); }, [location.key]);
  useEffect(() => {
    if (!isAuthenticated) setCall(null);
  }, [isAuthenticated]);
  const open = useCallback((next: ActiveCall) => {
    if (call && call.channelId !== next.channelId &&
        !window.confirm(`Leave ${call.channelName} and open ${next.channelName}?`)) return;
    if (call?.channelId !== next.channelId) setCall(next);
    setMinimized(false);
  }, [call]);
  const close = useCallback(() => setCall(null), []);

  return (
    <ActiveKaLinkContext.Provider value={{ channelId: call?.channelId, open }}>
      {children}
      {call && isAuthenticated ? (
        <Suspense fallback={null}>
          <Call key={call.channelId} {...call} minimized={minimized} onMinimizedChange={setMinimized} onClose={close} />
        </Suspense>
      ) : null}
    </ActiveKaLinkContext.Provider>
  );
}

export function useActiveKaLink() {
  return useContext(ActiveKaLinkContext);
}
