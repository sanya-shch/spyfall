import { useEffect, useState } from "react";

import { useI18n } from "../../i18n";

import "./style.css";

interface Props {
  delay?: number;
  isFullScreen?: boolean;
}

/** Spinner that only appears after `delay` ms, so fast loads never flash. */
const Loader = ({ delay = 0, isFullScreen = true }: Props) => {
  const [ready, setReady] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    const timeout = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(timeout);
  }, [delay]);

  return (
    <div
      className={`loader ${isFullScreen ? "full-screen" : ""}`}
      role="status"
      aria-label={t("loader.label")}
    >
      {ready && (
        <svg aria-hidden="true">
          <circle cx="70" cy="70" r="70" />
        </svg>
      )}
    </div>
  );
};

export default Loader;
