import Link from "next/link";

export default function DashboardPage() {
  return (
    <main className="mx-auto min-h-screen max-w-7xl px-6 py-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-5">
        <Link className="text-xl font-semibold tracking-tight" href="/">
          FrameFinder
        </Link>
        <Link className="text-sm text-slate-400 hover:text-white" href="/">
          About
        </Link>
      </header>
      <section className="py-10">
        <h1 className="text-3xl font-semibold tracking-tight">
          Scene Search Workspace
        </h1>
        <p className="mt-2 text-slate-400">
          Add screenshots, search, and review matched scenes.
        </p>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(20rem,5fr)_minmax(0,7fr)]">
          <div className="space-y-5">
            <section className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center">
              <h2 className="font-medium">Add screenshots</h2>
              <p className="mt-2 text-sm text-slate-400">
                JPEG, PNG, or WebP · file picker, drag and drop, or paste
              </p>
              <button
                className="mt-5 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
                type="button"
                disabled
              >
                Upload interaction is next
              </button>
            </section>
            <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
              <h2 className="font-medium">Queue</h2>
              <p className="mt-2 text-sm text-slate-400">
                Your queued frames and search progress will appear here.
              </p>
            </section>
          </div>
          <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="font-medium">Matched scenes</h2>
            <p className="mt-2 text-sm text-slate-400">
              Search results, details, and CSV export will appear here.
            </p>
          </section>
        </div>
      </section>
    </main>
  );
}
