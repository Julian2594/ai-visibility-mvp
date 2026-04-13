export default function ProjectsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-3">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="h-10 w-72 rounded bg-slate-200" />
        <div className="h-5 w-full max-w-2xl rounded bg-slate-200" />
      </div>
      <div className="h-[28rem] rounded-2xl bg-white shadow-sm" />
      <div className="grid gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-48 rounded-2xl bg-white shadow-sm" />
        ))}
      </div>
    </div>
  );
}
