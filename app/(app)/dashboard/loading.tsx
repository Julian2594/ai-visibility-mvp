function SummaryCardSkeleton() {
  return (
    <div className="h-32 rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50" />
  );
}

export default function DashboardLoading() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="space-y-3">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="h-10 w-72 rounded bg-slate-200" />
        <div className="h-5 w-full max-w-3xl rounded bg-slate-200" />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCardSkeleton />
        <SummaryCardSkeleton />
        <SummaryCardSkeleton />
      </div>

      <div className="h-[420px] rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50" />

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-[360px] rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50" />
        <div className="h-[360px] rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50" />
      </div>
    </div>
  );
}
