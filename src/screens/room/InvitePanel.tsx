import { useState } from "react";

import GradientButton from "../../components/GradientButton";

interface Props {
  url: string;
}

/** Shows the invite link with copy and (where supported) native share. */
export function InvitePanel({ url }: Props) {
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
        Invite link
      </label>
      <input
        id="invite-url"
        className="invite-url"
        readOnly
        value={url}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="row">
        <GradientButton colorOne="#0162c8" colorTwo="#55e7fc" onClick={copy}>
          {copied ? "Copied ✓" : "Copy link"}
        </GradientButton>
        {canShare && (
          <GradientButton
            colorOne="#755bea"
            colorTwo="#ff72c0"
            onClick={() =>
              void navigator
                .share({ title: "Spyfall", url })
                .catch(() => undefined)
            }
          >
            Share
          </GradientButton>
        )}
      </div>
      <span className="visually-hidden" role="status">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}
