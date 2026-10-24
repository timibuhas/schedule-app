/** Placeholder shown while a page loads. */
export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-busy="true" aria-label="Se încarcă">
      <div className="h-8 w-48 rounded-lg bg-slate-200" />
      <div className="h-24 rounded-2xl bg-slate-200/70" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-48 rounded-2xl bg-slate-200/70" />
      ))}
    </div>
  );
}
