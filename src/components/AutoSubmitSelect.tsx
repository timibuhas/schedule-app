"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** A <select> that saves (submits its parent form) as soon as the value changes. */
export function AutoSubmitSelect({ name, defaultValue, children, className = "", label }: {
  name: string;
  defaultValue: string;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  const { pending } = useFormStatus();
  return (
    <div className="relative">
      <select
        name={name}
        aria-label={label}
        defaultValue={defaultValue}
        disabled={pending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={`input min-h-11 pr-9 text-sm disabled:opacity-60 ${className}`}
      >
        {children}
      </select>
      {pending && <Loader2 className="absolute top-3 right-8 size-5 animate-spin text-brand-700" aria-label="Se salvează" />}
    </div>
  );
}
