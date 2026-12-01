import { useContext } from "react";

import { ToastContext, type ToastApi } from "../components/Toast";

export const useToast = (): ToastApi => useContext(ToastContext);
