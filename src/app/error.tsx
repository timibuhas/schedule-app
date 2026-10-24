"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-red-100">
        <TriangleAlert className="size-7 text-red-700" aria-hidden />
      </div>
      <h1 className="mt-4 text-xl font-bold">Ceva n-a mers</h1>
      <p className="mt-1 text-slate-600">A apărut o eroare neașteptată. Încearcă din nou; dacă problema continuă, anunță un administrator.</p>
      <div className="mt-6 flex gap-2">
        <button onClick={reset} className="btn btn-primary">
          <RotateCcw className="size-4" aria-hidden /> Încearcă din nou
        </button>
        <Link href="/" className="btn btn-secondary">Pagina principală</Link>
      </div>
    </main>
  );
}
