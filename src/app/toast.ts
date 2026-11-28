import { useContext } from "react";

import { ToastContext } from "../components/Toast/toast.context";

type ToastType = "info" | "success" | "danger";

interface ToastApi {
  setToast(options: {
    message: string;
    type?: ToastType;
    autoClose?: number;
  }): void;
}

/** Typed facade over the legacy (untyped) toast context. */
export const useToast = (): ToastApi => useContext(ToastContext) as ToastApi;
