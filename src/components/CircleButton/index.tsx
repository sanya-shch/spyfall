import type { ReactNode } from "react";

import "./style.css";

interface Props {
  text: string;
  svg?: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}

const CircleButton = ({
  text,
  svg,
  onClick,
  type = "button",
  disabled,
}: Props) => (
  <button type={type} className="cta" onClick={onClick} disabled={disabled}>
    <span>{text}</span>
    {svg || (
      <svg width="13px" height="10px" viewBox="0 0 13 10" aria-hidden="true">
        <path d="M1,5 L11,5" />
        <polyline points="8 1 12 5 8 9" />
      </svg>
    )}
  </button>
);

export default CircleButton;
