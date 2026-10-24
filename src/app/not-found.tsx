import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl font-bold text-brand-700">404</p>
      <h1 className="mt-3 text-xl font-bold">Pagina nu există</h1>
      <p className="mt-1 text-slate-600">Linkul poate fi greșit sau pagina a fost mutată.</p>
      <Link href="/" className="btn btn-primary mt-6">Înapoi la program</Link>
    </main>
  );
}
