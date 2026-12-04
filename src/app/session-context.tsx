import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { ActiveSession } from "./live";
import { clearSaved } from "./saved-session";

interface SessionContextValue {
  active: ActiveSession | null;
  // Makes `next` the current session; any previous one is closed.
  begin(next: ActiveSession): void;
  end(): Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveSession | null>(null);
  const current = useRef<ActiveSession | null>(null);

  const end = useCallback(async () => {
    // An explicit leave: nothing to come back to after a reload.
    clearSaved();
    const previous = current.current;
    current.current = null;
    setActive(null);
    // The farewell takes a moment on the wire; the UI does not wait for it.
    void previous?.session.close().catch(() => undefined);
  }, []);

  const begin = useCallback((next: ActiveSession) => {
    const previous = current.current;
    current.current = next;
    setActive(next);
    void previous?.session.close();
  }, []);

  // Leaving the page closes the connection instead of waiting for a timeout.
  useEffect(() => {
    const close = () => void current.current?.session.close();
    window.addEventListener("pagehide", close);
    return () => window.removeEventListener("pagehide", close);
  }, []);

  const value = useMemo(() => ({ active, begin, end }), [active, begin, end]);
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useActiveSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useActiveSession needs a <SessionProvider>");
  return value;
}
