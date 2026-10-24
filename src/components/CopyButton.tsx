"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useToast } from "./Toast";

export function CopyButton({ text, label = "Copiază linkul" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          toast("success", "Link copiat.");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast("error", "Nu am putut copia. Selectează și copiază linkul manual.");
        }
      }}
    >
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {label}
    </button>
  );
}
