"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, ImagePlus, LockKeyhole, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const VISITED_KEY = "framefinder_visited";

export function HomePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let aboutPage = false;
    try {
      aboutPage = new URLSearchParams(window.location.search).has("about");
      if (localStorage.getItem(VISITED_KEY) === "true" && !aboutPage) {
        router.replace("/dashboard");
        return;
      }
    } catch {
      // If browser storage is disabled, leave Home accessible and usable.
    }
    setReady(true);
  }, [router]);

  function enterDashboard() {
    try {
      localStorage.setItem(VISITED_KEY, "true");
    } catch {
      // The dashboard remains available when browser storage is unavailable.
    }
    router.push("/dashboard");
  }

  if (!ready) {
    return (
      <main
        className="grid min-h-screen place-items-center bg-background"
        aria-label="Opening FrameFinder"
        aria-busy="true"
      >
        <div className="h-2 w-24 animate-pulse rounded-full bg-primary/60" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <a
        href="#home-heading"
        className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:not-sr-only focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <header className="border-b border-border bg-card/70">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <a href="/" className="text-lg font-semibold tracking-tight text-foreground">
            FrameFinder
          </a>
          <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-6">
            <a
              href="#how-it-works"
              className="hidden text-sm text-muted-foreground transition-colors hover:text-foreground sm:block"
            >
              How it works
            </a>
            <a
              href="#privacy"
              className="hidden text-sm text-muted-foreground transition-colors hover:text-foreground sm:block"
            >
              Privacy
            </a>
            <Button variant="outline" onClick={enterDashboard}>
              Open app
            </Button>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-10">
        <div className="flex flex-col items-start gap-6 lg:col-span-5">
          <span className="rounded-full border border-border bg-card px-3 py-1.5 font-mono text-xs text-muted-foreground">
            BROWSER-BASED · POWERED BY TRACE.MOE
          </span>
          <h1 id="home-heading" tabIndex={-1} className="max-w-xl text-balance text-5xl font-semibold tracking-tight sm:text-6xl">
            Find the anime behind the frame.
          </h1>
          <p className="max-w-lg text-pretty text-lg leading-8 text-muted-foreground">
            Upload a screenshot—or queue a batch—to find the anime title,
            episode, and timestamp.
          </p>
          <Button size="lg" onClick={enterDashboard}>
            <ImagePlus aria-hidden="true" />
            Open FrameFinder
          </Button>
        </div>

        <Card className="overflow-hidden border-border bg-card/80 lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between border-b border-border">
            <div>
              <CardTitle className="font-mono text-xs tracking-wider text-muted-foreground">
                EXAMPLE SCENE MATCH
              </CardTitle>
              <CardDescription className="mt-1">Illustrative preview · not a live search</CardDescription>
            </div>
            <span className="font-mono text-xs text-primary">trace.moe</span>
          </CardHeader>
          <CardContent className="grid items-center gap-4 p-5 md:grid-cols-[1fr_auto_1fr]">
            <div className="frame-placeholder">
              <span className="font-mono text-xs text-muted-foreground">INPUT FRAME</span>
              <div className="mt-3 aspect-video rounded-lg border border-border bg-[radial-gradient(ellipse_at_70%_35%,#33415b_0%,#1a2031_38%,#10131d_75%)]" />
              <span className="mt-2 block truncate font-mono text-xs text-muted-foreground">
                Your screenshot
              </span>
            </div>
            <div className="mx-auto grid size-9 place-items-center rounded-full border border-border text-primary">
              <ArrowRight className="hidden size-4 md:block" aria-hidden="true" />
              <ArrowDown className="size-4 md:hidden" aria-hidden="true" />
            </div>
            <Card className="overflow-hidden border-border bg-background">
              <div className="aspect-video bg-[radial-gradient(ellipse_at_30%_30%,#39505d_0%,#1d2833_45%,#11151e_80%)]" />
              <CardContent className="space-y-1 p-4">
                <p className="font-medium">Example anime title</p>
                <p className="font-mono text-xs text-muted-foreground">
                  Episode · 00:18:42 · 98.2%
                </p>
              </CardContent>
            </Card>
          </CardContent>
        </Card>
      </section>

      <section id="how-it-works" className="border-y border-border bg-card/40">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <p className="mt-2 text-muted-foreground">
            Three steps from screenshot to timestamp.
          </p>
          <ol className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              ["01", "Add screenshots", "Select, drag, or paste JPEG, PNG, and WebP images."],
              ["02", "Search frames", "Start a batch search through trace.moe."],
              ["03", "Review matches", "Inspect titles, episodes, timestamps, and similarity."],
            ].map(([number, title, description], index) => (
              <li key={number}>
                <Card className="h-full border-border bg-card">
                  <CardHeader>
                    <span className="flex items-center gap-2 font-mono text-xs text-primary">
                      {index === 0 ? <Upload className="size-4" aria-hidden="true" /> : number}
                      {index === 0 ? number : null}
                    </span>
                    <CardTitle className="text-base">{title}</CardTitle>
                    <CardDescription>{description}</CardDescription>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="privacy" className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <Card className="flex flex-col gap-5 border-border bg-card sm:flex-row sm:items-center sm:justify-between">
          <CardContent className="flex items-start gap-4 p-0">
            <LockKeyhole className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="font-medium">Transparent search & local storage</h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                Images are sent to trace.moe only when a search starts. Your
                queue, results, and preferences are stored locally in this
                browser.
              </p>
            </div>
          </CardContent>
          <Button className="shrink-0" onClick={enterDashboard}>
            Open FrameFinder
          </Button>
        </Card>
      </section>
    </main>
  );
}
