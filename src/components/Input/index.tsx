import { useId, type InputHTMLAttributes } from "react";

import "./style.css";

interface Props extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value"
> {
  value: string;
  label: string;
  onChange: (value: string) => void;
}

/** Floating-label text input. The label is a real <label> for screen readers. */
const Input = ({ value, label, onChange, id, ...rest }: Props) => {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className="inputBox">
      <input
        type="text"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        {...rest}
        id={inputId}
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <label htmlFor={inputId}>{label}</label>
    </div>
  );
};

export default Input;
