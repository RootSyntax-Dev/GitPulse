export function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading GitHub profile audit"
      className="flex flex-col gap-6"
    >
      {/* Compact User Summary Header Skeleton */}
      <div className="surface-card p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 shrink-0 animate-pulse rounded-2xl bg-[#161A27]" />
            <div className="space-y-2.5">
              <div className="h-6 w-44 animate-pulse rounded-lg bg-[#161A27]" />
              <div className="h-4 w-72 animate-pulse rounded bg-[#161A27]" />
              <div className="h-4 w-52 animate-pulse rounded bg-[#161A27]" />
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="h-16 w-32 animate-pulse rounded-xl bg-[#161A27]" />
            <div className="h-16 w-24 animate-pulse rounded-xl bg-[#161A27]" />
          </div>
        </div>
      </div>

      {/* Tabs Skeleton */}
      <div className="h-11 w-96 max-w-full animate-pulse rounded-xl bg-[#10131C]/80" />

      {/* 3-Column Projects Grid Skeleton */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="surface-card h-56 animate-pulse p-6" />
        ))}
      </div>
    </div>
  );
}
