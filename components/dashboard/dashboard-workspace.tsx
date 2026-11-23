"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, Settings2, Wifi, WifiOff } from "lucide-react";
import { useDashboardSession } from "@/components/dashboard/hooks/use-dashboard-session";
import { useDashboardSearch } from "@/components/dashboard/hooks/use-dashboard-search";
import { useDashboardResults } from "@/components/dashboard/hooks/use-dashboard-results";
import { useResultNavigation } from "@/components/dashboard/hooks/use-result-navigation";
import { UploadQueuePanel } from "@/components/dashboard/panels/upload-queue-panel";
import { MatchedScenesPanel } from "@/components/dashboard/panels/matched-scenes-panel";
import { SettingsDialog } from "@/components/dashboard/dialogs/settings-dialog";
import { ClearSessionDialog } from "@/components/dashboard/dialogs/clear-session-dialog";
import { FrameDetailsDialog } from "@/components/dashboard/dialogs/frame-details-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function DashboardWorkspace() {
  const runningRef = useRef(false);
  const [toast, setToast] = useState("");
  const [focusResults, setFocusResults] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSettings, setMobileSettings] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const { selectedId, setSelectedId } = useResultNavigation();

  const announce = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  }, []);
  const session = useDashboardSession({
    announce,
    runningRef,
    selectedId,
    setSelectedId,
  });
  const search = useDashboardSearch({
    itemsRef: session.itemsRef,
    publishItems: session.publishItems,
    persistItem: session.persistItem,
    preferences: session.preferences,
    online: session.online,
    restoring: session.restoring,
    runningRef,
    announce,
  });
  const results = useDashboardResults({
    items: session.items,
    preferences: session.preferences,
    announce,
  });

  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const update = () => setMobileSettings(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const selectedItem =
    session.items.find((item) => item.id === selectedId) ?? null;
  const selectedIndex = selectedItem
    ? session.items.findIndex((item) => item.id === selectedItem.id)
    : -1;
  const matchesFound = session.items.filter(
    (item) => item.matches.length > 0,
  ).length;
  const processed = session.items.filter((item) =>
    ["done", "error", "stopped"].includes(item.state),
  ).length;
  const activeSearches = session.items.filter(
    (item) => item.state === "searching",
  ).length;

  const clearSession = async () => {
    if (await session.clearSession()) {
      setClearOpen(false);
      search.stopSearch();
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-5 sm:px-8 sm:py-7">
      <a
        href="#dashboard-heading"
        className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:not-sr-only focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <header className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <Link className="text-xl font-semibold tracking-tight" href="/dashboard">
          FrameFinder
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Badge
            role="status"
            aria-live="polite"
            variant="outline"
            className={
              session.online
                ? "gap-1.5 text-emerald-300"
                : "gap-1.5 text-amber-300"
            }
          >
            {session.online ? (
              <Wifi className="size-3" />
            ) : (
              <WifiOff className="size-3" />
            )}
            {session.online ? "Online" : "Offline"}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </Button>
          <Link
            className="hidden text-sm text-muted-foreground hover:text-foreground sm:block"
            href="/?about=1"
          >
            About
          </Link>
        </div>
      </header>

      {!session.online ? (
        <Alert className="mt-4 border-amber-400/30 bg-amber-300/5">
          <WifiOff className="text-amber-300" aria-hidden="true" />
          <AlertTitle>You’re offline</AlertTitle>
          <AlertDescription>
            You can still add and review saved frames. Searches require an
            internet connection.
          </AlertDescription>
        </Alert>
      ) : null}
      {session.warning ? (
        <Alert variant="destructive" className="mt-4">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>Session storage warning</AlertTitle>
          <AlertDescription>{session.warning}</AlertDescription>
        </Alert>
      ) : null}

      <section className="py-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1
              id="dashboard-heading"
              tabIndex={-1}
              className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Scene Search Workspace
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Add screenshots, run a batch search, and review matched timestamps.
            </p>
          </div>
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {search.activity}
          </p>
        </div>

        <div
          className={`mt-6 grid items-start gap-5 ${focusResults ? "" : "lg:grid-cols-[minmax(20rem,5fr)_minmax(0,7fr)]"}`}
        >
          <div className={focusResults ? "hidden" : "space-y-4"}>
            <UploadQueuePanel
              items={session.items}
              restoring={session.restoring}
              adding={session.adding}
              running={search.running}
              online={session.online}
              progress={search.progress}
              intakeNotice={session.intakeNotice}
              undoItem={session.undoSnapshot?.item ?? null}
              onAddFiles={session.addFiles}
              onRemoveItem={session.removeItem}
              onUndoRemove={() => void session.undoRemove()}
              onSearch={search.runSearch}
              onStopSearch={search.stopSearch}
              onClearSession={() => setClearOpen(true)}
            />
          </div>
          <MatchedScenesPanel
            items={session.items}
            preferences={session.preferences}
            matchesFound={matchesFound}
            processed={processed}
            activeSearches={activeSearches}
            cooldownSeconds={search.cooldownSeconds}
            elapsedSeconds={search.elapsedSeconds}
            focusResults={focusResults}
            onToggleFocus={() => setFocusResults((value) => !value)}
            visibleTitles={results.visibleTitles}
            allTitles={results.allTitles}
            adultThreshold={results.adultThreshold}
            resultsGridClass={results.resultsGridClass}
            onCopyTitles={results.copyTitles}
            onCopySeparately={results.copySeparately}
            onExportCsv={results.exportCsv}
            onSelectItem={setSelectedId}
          />
        </div>
      </section>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        mobile={mobileSettings}
        preferences={session.preferences}
        updatePreference={session.updatePreference}
      />
      <ClearSessionDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        onConfirm={() => void clearSession()}
      />
      <FrameDetailsDialog
        item={selectedItem}
        selectedIndex={selectedIndex}
        items={session.items}
        preferences={session.preferences}
        adultThreshold={results.adultThreshold}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        onCopyTitle={(title) => void results.copyTitles(title)}
        onSelectItem={setSelectedId}
      />
      <div className="sr-only" aria-live="polite">
        {toast}
      </div>
    </main>
  );
}
