"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const VISITED_KEY = "framefinder_visited";

export function DashboardWorkspace() {
  useEffect(() => {
    try {
      localStorage.setItem(VISITED_KEY, "true");
    } catch {
      // Continue to make the dashboard available if browser storage is disabled.
    }
  }, []);

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-6 sm:px-8">
      <header className="flex items-center justify-between gap-4 border-b border-border pb-5">
        <Link className="text-xl font-semibold tracking-tight" href="/dashboard">
          FrameFinder
        </Link>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="text-emerald-300">
            Online
          </Badge>
          <Link
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            href="/?about=1"
          >
            About
          </Link>
        </div>
      </header>
      <section className="py-8">
        <h1 className="text-3xl font-semibold tracking-tight">Scene Search Workspace</h1>
        <p className="mt-2 text-muted-foreground">
          Add anime screenshots, search trace.moe, and review matched timestamps.
        </p>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(20rem,5fr)_minmax(0,7fr)]">
          <div className="space-y-5">
            <Card className="border-dashed border-border bg-card/50">
              <CardHeader>
                <CardTitle>Add screenshots</CardTitle>
                <CardDescription>
                  JPEG, PNG, or WebP · choose files, drag and drop, or paste
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button disabled>Upload migration in progress</Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Queue</CardTitle>
                <CardDescription>
                  Queued frames and per-image progress will appear here.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Matched scenes</CardTitle>
              <CardDescription>
                Results, details, and CSV export will appear here.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>
    </main>
  );
}
