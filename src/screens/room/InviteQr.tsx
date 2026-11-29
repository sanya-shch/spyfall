import qrcode from "qrcode-generator";
import { useMemo } from "react";

import { useI18n } from "../../i18n";

const QUIET_ZONE = 4;

/**
 * QR code drawn as one SVG path (no innerHTML), so a phone can join by
 * pointing its camera at the host's screen.
 */
export function InviteQr({ url }: { url: string }) {
  const { t } = useI18n();

  const { size, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    const count = qr.getModuleCount();
    let d = "";
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.isDark(row, col)) {
          d += `M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
        }
      }
    }
    return { size: count + QUIET_ZONE * 2, path: d };
  }, [url]);

  return (
    <svg
      className="qr"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={t("invite.qrLabel")}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#111" />
    </svg>
  );
}
