import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useI18n } from "../../i18n";

import "./style.css";

export type ToastType = "info" | "success" | "danger";

export interface ToastOptions {
  message: string;
  type?: ToastType;
  /** Milliseconds before it goes away on its own. */
  autoClose?: number;
}

export interface ToastApi {
  setToast(options: ToastOptions): void;
}

/** Without a provider (isolated tests) toasts are silently dropped. */
export const ToastContext = createContext<ToastApi>({
  setToast: () => undefined,
});

interface ToastItem extends Required<ToastOptions> {
  id: number;
}

const MAX_VISIBLE = 4;
let nextId = 0;

/**
 * Counts down while the toast is not paused, and remembers what is left, so
 * hovering or focusing a toast gives people time to read it.
 */
function useAutoDismiss(ms: number, paused: boolean, onDone: () => void) {
  const remaining = useRef(ms);
  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const id = setTimeout(onDone, Math.max(0, remaining.current));
    return () => {
      clearTimeout(id);
      remaining.current -= Date.now() - started;
    };
  }, [paused, onDone]);
}

function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const { t } = useI18n();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const dismiss = useCallback(() => onDismiss(toast.id), [onDismiss, toast.id]);
  useAutoDismiss(toast.autoClose, paused, dismiss);

  return (
    <div
      className="toast"
      data-type={toast.type}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <p>{toast.message}</p>
      <button
        type="button"
        className="toast-close"
        onClick={dismiss}
        aria-label={t("modal.close")}
      >
        ×
      </button>
      <span
        className="toast-progress"
        aria-hidden="true"
        style={{
          animationDuration: `${toast.autoClose}ms`,
          animationPlayState: paused ? "paused" : "running",
        }}
      />
    </div>
  );
}

/**
 * Toasts in a polite live region, so screen readers announce them. The region
 * is always mounted: assistive tech only reports changes to existing regions.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const setToast = useCallback((options: ToastOptions) => {
    const toast: ToastItem = {
      id: nextId++,
      message: options.message,
      type: options.type ?? "info",
      autoClose: options.autoClose ?? 8000,
    };
    setToasts((current) => [...current, toast].slice(-MAX_VISIBLE));
  }, []);

  const dismiss = useCallback(
    (id: number) => setToasts((current) => current.filter((t) => t.id !== id)),
    []
  );

  const api = useMemo(() => ({ setToast }), [setToast]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
