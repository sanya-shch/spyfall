import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";

import App from "./App";
import { SessionProvider } from "./app/session-context";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastProvider } from "./components/Toast";
import { I18nProvider } from "./i18n";

import "./fonts";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root element");

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <ErrorBoundary
        title="Something went wrong · Щось пішло не так"
        action="Reload · Перезавантажити"
      >
        <ToastProvider>
          <SessionProvider>
            <HashRouter>
              <App />
            </HashRouter>
          </SessionProvider>
        </ToastProvider>
      </ErrorBoundary>
    </I18nProvider>
  </StrictMode>
);
