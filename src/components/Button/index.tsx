import "./style.css";

interface Props {
  text: string;
  color: string;
  onClick?: () => void;
  type?: "button" | "submit";
}

/** Outlined "neon" button used for the primary calls to action. */
const Button = ({ text, color, onClick, type = "button" }: Props) => (
  <button
    type={type}
    className="ns-btn"
    onClick={onClick}
    style={{ "--crl": color } as React.CSSProperties}
  >
    <span>{text}</span>
    <i></i>
  </button>
);

export default Button;
