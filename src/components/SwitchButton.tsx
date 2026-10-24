"use client";

import { useFormStatus } from "react-dom";

/** Submit button rendered as an on/off switch: the label says what the setting is, the switch shows its state. */
export function SwitchButton({ checked, label, description }: { checked: boolean; label: string; description?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={checked}
      disabled={pending}
      className="flex min-h-14 w-full items-center justify-between gap-4 rounded-xl px-1 text-left disabled:opacity-60"
    >
      <span>
        <span className="block font-semibold text-slate-900">{label}</span>
        {description && <span className="block text-sm text-slate-600">{description}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? "bg-brand-700" : "bg-slate-300"}`}
      >
        <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${checked ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}
