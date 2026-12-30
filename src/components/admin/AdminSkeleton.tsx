/** Shown instantly while an admin page loads its live data. */
export function AdminSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-56 animate-pulse rounded-lg bg-cream" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="card h-20 animate-pulse p-4" />
        ))}
      </div>
      <div className="card h-96 animate-pulse" />
    </div>
  );
}
