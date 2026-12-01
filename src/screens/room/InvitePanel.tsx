import { GRADIENTS } from "../../app/palette";
import { useState } from "react";

import GradientButton from "../../components/GradientButton";
import { useI18n } from "../../i18n";
import { InviteQr } from "./InviteQr";

interface Props {
  url: string;
}

/** Shows the invite link with copy, native share (where supported) and a QR code. */
export function InvitePanel({ url }: Props) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the field is selectable, so fall back to manual copy.
      document.getElementById("invite-url")?.focus();
    }
  }

  return (
    <div className="invite panel">
      <label htmlFor="invite-url" className="panel-title">
        {t("invite.title")}
      </label>
      <input
        id="invite-url"
        className="invite-url"
        readOnly
        value={url}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="row">
        <GradientButton
          colorOne={GRADIENTS.blue.from}
          colorTwo={GRADIENTS.blue.to}
          onClick={copy}
        >
          {copied ? t("invite.copied") : t("invite.copy")}
        </GradientButton>
        {canShare && (
          <GradientButton
            colorOne={GRADIENTS.violet.from}
            colorTwo={GRADIENTS.violet.to}
            onClick={() =>
              void navigator
                .share({ title: "Spyfall", url })
                .catch(() => undefined)
            }
          >
            {t("invite.share")}
          </GradientButton>
        )}
      </div>
      <details className="qr-details">
        <summary>{t("invite.qr")}</summary>
        <InviteQr url={url} />
      </details>
      <span className="visually-hidden" role="status">
        {copied ? t("invite.copiedStatus") : ""}
      </span>
    </div>
  );
}
