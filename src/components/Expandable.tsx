"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * A row with a toggle button (plus optional extra actions) that shows `children` below it.
 * Used for "Adaugă program" and for editing a programme in place.
 */
export function Expandable({
  header,
  label,
  icon,
  actions,
  variant = "secondary",
  children,
}: {
  header?: ReactNode;
  label: string;
  icon?: ReactNode;
  /** Shown next to the toggle, e.g. a delete button */
  actions?: ReactNode;
  variant?: "primary" | "secondary";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        {header}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className={`btn btn-sm btn-${variant}`}
          >
            {icon}
            {label}
            <ChevronDown className={`size-4 transition ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {actions}
        </div>
      </div>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}
