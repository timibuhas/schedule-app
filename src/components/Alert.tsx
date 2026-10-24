import { CheckCircle2, Info, TriangleAlert, XCircle } from "lucide-react";
import type { ReactNode } from "react";

const STYLES = {
  info: { box: "bg-brand-50 text-brand-900 ring-brand-200", Icon: Info },
  success: { box: "bg-emerald-50 text-emerald-900 ring-emerald-200", Icon: CheckCircle2 },
  warning: { box: "bg-amber-50 text-amber-900 ring-amber-200", Icon: TriangleAlert },
  error: { box: "bg-red-50 text-red-900 ring-red-200", Icon: XCircle },
};

export function Alert({ kind = "info", children, className = "" }: { kind?: keyof typeof STYLES; children: ReactNode; className?: string }) {
  const { box, Icon } = STYLES[kind];
  return (
    <div role={kind === "error" ? "alert" : undefined} className={`flex gap-3 rounded-xl p-3 text-sm ring-1 ring-inset ${box} ${className}`}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
    </div>
  );
}
