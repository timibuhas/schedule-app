import type { InputHTMLAttributes } from "react";

export function Field({ label, hint, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = props.id ?? `f-${props.name}`;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} className="input" />
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}
