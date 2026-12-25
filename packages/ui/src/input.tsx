import type { InputHTMLAttributes } from "react";

export function AsaInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`asa-input ${className}`} {...props} />;
}
