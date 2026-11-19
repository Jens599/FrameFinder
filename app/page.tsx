import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col justify-center gap-10 px-6 py-16 lg:flex-row lg:items-center lg:gap-16">
      <section className="max-w-xl space-y-6">
        <p className="text-sm font-medium tracking-wide text-teal-300">
          BROWSER-BASED · POWERED BY TRACE.MOE
        </p>
        <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">
          Find the anime behind the frame.
        </h1>
        <p className="max-w-prose text-lg leading-8 text-slate-400">
          Search a screenshot—or a batch of frames—to find the anime, episode,
          and timestamp.
        </p>
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg bg-teal-300 px-6 font-semibold text-slate-950 transition hover:bg-teal-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300"
          href="/dashboard"
        >
          Open FrameFinder
        </Link>
      </section>
      <aside className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-slate-300 lg:max-w-md">
        <p className="text-sm font-medium text-teal-300">HOW IT WORKS</p>
        <ol className="mt-5 space-y-4">
          <li>01 · Add screenshots from your device or clipboard</li>
          <li>02 · Search frames with trace.moe</li>
          <li>03 · Review matches and export results</li>
        </ol>
        <p className="mt-8 border-t border-slate-800 pt-5 text-sm leading-6 text-slate-400">
          Images are sent to trace.moe only when you start a search. Your
          session is stored locally in this browser.
        </p>
      </aside>
    </main>
  );
}
