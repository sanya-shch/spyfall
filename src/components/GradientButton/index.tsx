import { useState, type PointerEvent, type ReactNode } from "react";

import { readableUnderWhite } from "../../app/color";

import "./style.css";

interface Props {
  children: ReactNode;
  colorOne: string;
  colorTwo: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}

interface Ripple {
  id: number;
  x: number;
  y: number;
}

let nextRipple = 0;

/** Gradient pill button with a ripple that is plain React state, not DOM poking. */
const GradientButton = ({
  children,
  colorOne,
  colorTwo,
  onClick,
  type = "button",
  disabled,
}: Props) => {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const spawn = (event: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const box = event.currentTarget.getBoundingClientRect();
    const ripple = {
      id: nextRipple++,
      x: event.clientX - box.left,
      y: event.clientY - box.top,
    };
    setRipples((current) => [...current, ripple]);
  };

  return (
    <button
      type={type}
      className="ripple-btn"
      onClick={onClick}
      onPointerDown={spawn}
      disabled={disabled}
      style={
        {
          "--crlOne": readableUnderWhite(colorOne),
          "--crlTwo": readableUnderWhite(colorTwo),
        } as React.CSSProperties
      }
    >
      {children}
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          aria-hidden="true"
          style={{ left: ripple.x, top: ripple.y }}
          onAnimationEnd={() =>
            setRipples((current) => current.filter((r) => r.id !== ripple.id))
          }
        />
      ))}
    </button>
  );
};

export default GradientButton;
