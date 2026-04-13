export default function ProjectDetailLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-3">
        <div className="h-4 w-28 rounded bg-slate-200" />
        <div className="h-10 w-80 rounded bg-slate-200" />
        <div className="h-5 w-full max-w-3xl rounded bg-slate-200" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <div className="h-[44rem] rounded-2xl bg-white shadow-sm" />
        <div className="space-y-6">
          <div className="h-64 rounded-2xl bg-white shadow-sm" />
          <div className="h-80 rounded-2xl bg-white shadow-sm" />
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="h-[40rem] rounded-2xl bg-white shadow-sm" />
        <div className="h-[28rem] rounded-2xl bg-white shadow-sm" />
      </div>
    </div>
  );
}
