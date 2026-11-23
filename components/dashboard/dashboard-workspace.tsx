"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Clipboard,
  Copy,
  FileImage,
  RotateCcw,
  Settings2,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { createSessionStore } from "@/src/storage/session-store.js";
import { isAcceptedImage, fingerprint, findDuplicate, imagesFromClipboard } from "@/src/images/files.js";
import { compressImage } from "@/src/images/compress.js";
import { createScheduler } from "@/src/search/scheduler.js";
import { searchPreparedImage } from "@/src/search/client.js";
import { runSearchPipeline } from "@/src/search/pipeline.js";
import { orderMatches } from "@/src/search/normalize.js";
import { serializeCSV } from "@/src/results/export.js";
import { parseResultHash, resultHash } from "@/src/results/navigation.js";
import { uploadLimitAt, uploadLimitIndex } from "@/src/settings.js";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";

type Match = {
  title: string;
  episode: string | number | null;
  seconds: number | null;
  similarity: number | null;
  preview: string | null;
  anilistId?: string | number | null;
  adult?: boolean | null;
  rank?: number;
  original?: number;
};

type ItemState = "ready" | "preparing" | "prepared" | "searching" | "done" | "error" | "stopped";
type FrameItem = {
  id: string;
  file: Blob;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  hash?: string;
  url: string;
  state: ItemState;
  matches: Match[];
  message: string;
};

type Preferences = {
  candidates: string;
  viewmode: string;
  matchmode: string;
  nsfw: string;
  adultmin: number;
  noAdultThreshold: boolean;
  parallel: number;
  spacing: number;
  maxupload: number;
  maxdimension: number;
};

type PipelineOptions = {
  workerCount: number;
  signal: AbortSignal;
  prepare: (item: FrameItem, options: { signal: AbortSignal }) => Promise<Blob>;
  search: (item: FrameItem, blob: Blob, options: { signal: AbortSignal }) => Promise<{ matches: Match[]; uploadBytes: number }>;
  onState: (item: FrameItem, state: ItemState, message: string) => Promise<void>;
  onResult: (item: FrameItem, result: { matches: Match[]; uploadBytes: number }) => void;
  onPrepareSettled: () => void;
  onSearchSettled: () => void;
};

const runPipeline = runSearchPipeline as unknown as (
  items: FrameItem[],
  options: PipelineOptions,
) => Promise<void>;
const prepareImage = compressImage as unknown as (
  blob: Blob,
  options: { signal: AbortSignal; maxDimension: number; maxBytes: number },
) => Promise<Blob>;
const searchImage = searchPreparedImage as unknown as (
  blob: Blob,
  options: { scheduler: ReturnType<typeof createScheduler>; signal: AbortSignal },
) => Promise<{ matches: Match[]; uploadBytes: number }>;

const VISITED_KEY = "framefinder_visited";
const DEFAULT_PREFERENCES: Preferences = {
  candidates: "3",
  viewmode: "list",
  matchmode: "scenes",
  nsfw: "similarity",
  adultmin: 0.85,
  noAdultThreshold: false,
  parallel: 1,
  spacing: 10000,
  maxupload: 1,
  maxdimension: 1280,
};

function readableTime(seconds: number | null) {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function safePreview(value: string | null) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export function DashboardWorkspace() {
  const [items, setItems] = useState<FrameItem[]>([]);
  const itemsRef = useRef<FrameItem[]>([]);
  const storeRef = useRef<ReturnType<typeof createSessionStore> | null>(null);
  const preferenceWritesRef = useRef<Promise<void>>(Promise.resolve());
  const schedulerRef = useRef<ReturnType<typeof createScheduler> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [adding, setAdding] = useState(false);
  const [running, setRunning] = useState(false);
  const [online, setOnline] = useState(true);
  const [warning, setWarning] = useState("");
  const [activity, setActivity] = useState("Ready · images are sent to trace.moe when you start a search.");
  const [progress, setProgress] = useState({ preparation: 0, search: 0, total: 0 });
  const [elapsedSeconds, setElapsedSeconds] = useState<number | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [focusResults, setFocusResults] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSettings, setMobileSettings] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hashInitialized, setHashInitialized] = useState(false);
  const [toast, setToast] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addFilesRef = useRef<(files: Iterable<File>, pasted?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const update = () => setMobileSettings(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const selectedItem = items.find((item) => item.id === selectedId) ?? null;
  const selectedIndex = selectedItem ? items.findIndex((item) => item.id === selectedItem.id) : -1;
  const completion = progress.total ? Math.round((progress.search / progress.total) * 100) : 0;
  const completed = items.filter((item) => item.state === "done").length;
  const processed = items.filter((item) => ["done", "error", "stopped"].includes(item.state)).length;
  const matchesFound = items.filter((item) => item.matches.length > 0).length;
  const activeSearches = items.filter((item) => item.state === "searching").length;

  const announce = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  }, []);

  const publishItems = useCallback((next: FrameItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const persistItem = useCallback(async (item: FrameItem) => {
    try {
      await storeRef.current?.saveItem(item);
    } catch (error) {
      setWarning(`Session storage unavailable: ${(error as Error).message}. This session remains in this tab.`);
    }
  }, []);

  const addFiles = useCallback(async (files: Iterable<File>, pasted = false) => {
    if (running || adding || restoring) return;
    setAdding(true);
    let added = 0;
    let skipped = 0;
    for (const file of files) {
      if (!isAcceptedImage(file)) {
        skipped += 1;
        continue;
      }
      try {
        if (await findDuplicate(file, itemsRef.current)) {
          skipped += 1;
          continue;
        }
        const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
        const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type] ?? "img";
        const name = file.name || `${pasted ? "Pasted frame" : "Screenshot"} ${itemsRef.current.length + 1}.${ext}`;
        const item: FrameItem = {
          id,
          file,
          blob: file,
          name,
          type: file.type,
          size: file.size,
          hash: await fingerprint(file),
          url: URL.createObjectURL(file),
          state: "ready",
          matches: [],
          message: "Ready to search",
        };
        publishItems([...itemsRef.current, item]);
        await persistItem(item);
        added += 1;
      } catch {
        skipped += 1;
      }
    }
    setAdding(false);
    announce(`${added} added · ${skipped} skipped`);
  }, [adding, announce, persistItem, publishItems, restoring, running]);
  addFilesRef.current = addFiles;

  useEffect(() => {
    try {
      localStorage.setItem(VISITED_KEY, "true");
    } catch {
      // Local persistence is optional; the session can still run in memory.
    }
    const store = createSessionStore();
    storeRef.current = store;
    let alive = true;
    store.load().then(({ items: records, preferences: savedPrefs, interruptedIds }) => {
      if (!alive) return;
      const restored = records.map((record: Record<string, unknown>) => {
        const blob = (record.blob ?? record.file) as Blob;
        const interrupted = record.state === "interrupted";
        return {
          ...record,
          id: String(record.id),
          file: blob,
          blob,
          url: URL.createObjectURL(blob),
          state: (interrupted ? "stopped" : record.state) as ItemState,
          matches: (record.matches ?? []) as Match[],
          message: interrupted ? "Search interrupted by reload · retry available" : String(record.message ?? record.state),
        } as FrameItem;
      });
      publishItems(restored);
      const restoredPreferences = { ...DEFAULT_PREFERENCES, ...savedPrefs } as Preferences;
      if (restoredPreferences.maxupload > 3) {
        restoredPreferences.maxupload = uploadLimitIndex(restoredPreferences.maxupload);
      }
      setPreferences(restoredPreferences);
      setRestoring(false);
      if (interruptedIds.length) announce(`${interruptedIds.length} interrupted search(es) restored for retry.`);
    }).catch((error: Error) => {
      if (!alive) return;
      setWarning(`Session storage unavailable: ${error.message}. This session will remain in memory only.`);
      setRestoring(false);
    });

    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    const onPaste = (event: ClipboardEvent) => {
      const images = imagesFromClipboard(event.clipboardData);
      if (!images.length) return;
      event.preventDefault();
      void addFilesRef.current(images, true);
    };
    document.addEventListener("paste", onPaste);

    return () => {
      alive = false;
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      document.removeEventListener("paste", onPaste);
      controllerRef.current?.abort();
      schedulerRef.current?.stop();
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
      store.close();
    };
  }, [announce, publishItems]);

  useEffect(() => {
    const syncFromHash = () => {
      setSelectedId(parseResultHash(window.location.hash));
      setHashInitialized(true);
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  useEffect(() => {
    if (!hashInitialized) return;
    const currentId = parseResultHash(window.location.hash);
    if (selectedId && currentId !== selectedId) {
      window.location.hash = resultHash(selectedId);
    } else if (!selectedId && currentId) {
      window.location.hash = "";
    }
  }, [hashInitialized, selectedId]);

  const updatePreference = useCallback((key: keyof Preferences, value: Preferences[keyof Preferences]) => {
    setPreferences((current) => ({ ...current, [key]: value }));
    const persistedValue = key === "maxupload" ? uploadLimitAt(Number(value)) : value;
    preferenceWritesRef.current = preferenceWritesRef.current
      .catch(() => {})
      .then(async () => {
        await storeRef.current?.savePreferences({ [key]: persistedValue });
      })
      .catch((error: Error) => setWarning(`Could not save preferences: ${error.message}`));
  }, []);

  const runSearch = useCallback(async (target = itemsRef.current.filter((item) => ["ready", "error", "stopped"].includes(item.state))) => {
    if (running || restoring || !online || !target.length) return;
    setRunning(true);
    const controller = new AbortController();
    controllerRef.current = controller;
    setProgress({ preparation: 0, search: 0, total: target.length });
    setElapsedSeconds(0);
    setCooldownSeconds(0);
    const scheduler = schedulerRef.current ?? createScheduler({ spacingMs: preferences.spacing });
    schedulerRef.current = scheduler;
    scheduler.resume();
    scheduler.setSpacing(preferences.spacing);
    setActivity(`Searching ${target.length} frame${target.length === 1 ? "" : "s"}…`);
    const started = Date.now();
    const ticker = window.setInterval(() => {
      const remaining = scheduler.cooldownRemaining();
      setCooldownSeconds(Math.ceil(remaining / 1000));
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
      if (remaining) setActivity(`Rate limit cooldown · ${Math.ceil(remaining / 1000)}s remaining`);
    }, 500);
    let failed = false;
    try {
      await runPipeline(target, {
        workerCount: preferences.parallel,
        signal: controller.signal,
        prepare: (item: FrameItem, { signal }: { signal: AbortSignal }) =>
          prepareImage(item.blob, {
            signal,
            maxDimension: preferences.maxdimension,
            maxBytes: uploadLimitAt(preferences.maxupload),
          }),
        search: (_item: FrameItem, blob: Blob, { signal }: { signal: AbortSignal }) =>
          searchImage(blob, { scheduler, signal }),
        onState: async (item: FrameItem, state: ItemState, message: string) => {
          Object.assign(item, { state, message });
          publishItems([...itemsRef.current]);
          await persistItem(item);
        },
        onResult: (item: FrameItem, result: { matches: Match[]; uploadBytes: number }) => {
          Object.assign(item, {
            matches: result.matches,
            message: `${result.matches.length} matches · upload ${Math.round(result.uploadBytes / 1024)} KB`,
          });
          publishItems([...itemsRef.current]);
        },
        onPrepareSettled: () => setProgress((value) => ({ ...value, preparation: value.preparation + 1 })),
        onSearchSettled: () => setProgress((value) => ({ ...value, search: value.search + 1 })),
      });
      const matched = target.filter((item) => item.state === "done").length;
      setActivity(controller.signal.aborted
        ? `Search stopped. ${matched} matched; unfinished frames can be retried.`
        : `Search finished. ${matched} of ${target.length} frames matched.`);
    } catch (error) {
      failed = true;
      setActivity(`Search ended unexpectedly: ${(error as Error).message}`);
    } finally {
      window.clearInterval(ticker);
      setRunning(false);
      controllerRef.current = null;
      announce(controller.signal.aborted ? "Search stopped." : failed ? "Search failed." : "Search complete.");
    }
  }, [announce, online, persistItem, preferences, publishItems, restoring, running]);

  async function removeItem(item: FrameItem) {
    try {
      await storeRef.current?.deleteItem(item.id);
    } catch (error) {
      setWarning(`Could not remove the saved frame: ${(error as Error).message}`);
      return;
    }
    URL.revokeObjectURL(item.url);
    publishItems(itemsRef.current.filter((value) => value.id !== item.id));
    if (selectedId === item.id) {
      setSelectedId(null);
      if (parseResultHash(window.location.hash) === item.id) window.location.hash = "";
    }
  }

  async function clearSession() {
    try {
      await preferenceWritesRef.current.catch(() => {});
      await storeRef.current?.clear();
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
      publishItems([]);
      setPreferences(DEFAULT_PREFERENCES);
      setProgress({ preparation: 0, search: 0, total: 0 });
      setSelectedId(null);
      setWarning("");
      setClearOpen(false);
      announce("Session cleared.");
    } catch (error) {
      setWarning(`Could not clear the saved session: ${(error as Error).message}`);
    }
  }

  async function copyTitles(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      announce("Copied to clipboard.");
    } catch {
      announce("Clipboard access is unavailable here.");
    }
  }

  function exportCsv() {
    const rows: (string | number)[][] = [[
      "Filename", "API rank", "Anime title", "AniList ID", "Episode",
      "Timestamp seconds", "Similarity %", "Adult", "Status",
    ]];
    for (const item of items) {
      const matches = item.matches.length ? item.matches : [{} as Match];
      matches.forEach((match, index) => rows.push([
        item.name,
        index + 1,
        match.title ?? "",
        match.anilistId ?? "",
        match.episode ?? "",
        match.seconds ?? "",
        match.similarity == null ? "" : (match.similarity * 100).toFixed(1),
        match.adult == null ? "Unknown" : match.adult ? "Adult" : "Not adult",
        item.message,
      ]));
    }
    const url = URL.createObjectURL(new Blob([serializeCSV(rows)], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "framefinder-results.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const allTitles = useMemo(() => [...new Set(items.flatMap((item) => item.matches.map((match) => match.title)))], [items]);
  const resultLimit = Number(preferences.candidates);
  const adultThreshold = preferences.noAdultThreshold ? 0 : preferences.adultmin;
  const visibleTitles = useMemo(() => [...new Set(items.flatMap((item) =>
    orderMatches(item.matches, {
      mode: preferences.nsfw,
      unique: preferences.matchmode === "unique",
      adultThreshold,
    }).slice(0, resultLimit).map((match) => match.title),
  ))], [adultThreshold, items, preferences.matchmode, preferences.nsfw, resultLimit]);
  const resultsGridClass = preferences.viewmode === "gallery"
    ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    : preferences.viewmode === "compact"
      ? "grid gap-2"
      : preferences.viewmode === "poster"
        ? "grid gap-5 sm:grid-cols-2"
        : "grid gap-4 sm:grid-cols-2";

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-5 sm:px-8 sm:py-7">
      <a
        href="#dashboard-heading"
        className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:not-sr-only focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <header className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <Link className="text-xl font-semibold tracking-tight" href="/dashboard">FrameFinder</Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Badge role="status" aria-live="polite" variant="outline" className={online ? "gap-1.5 text-emerald-300" : "gap-1.5 text-amber-300"}>
            {online ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}
            {online ? "Online" : "Offline"}
          </Badge>
          <Button variant="outline" size="sm" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
            <Settings2 aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </Button>
          <Link className="hidden text-sm text-muted-foreground hover:text-foreground sm:block" href="/?about=1">
            About
          </Link>
        </div>
      </header>

      {!online && (
        <Alert className="mt-4 border-amber-400/30 bg-amber-300/5">
          <WifiOff className="text-amber-300" aria-hidden="true" />
          <AlertTitle>You’re offline</AlertTitle>
          <AlertDescription>You can still add and review saved frames. Searches require an internet connection.</AlertDescription>
        </Alert>
      )}
      {warning && (
        <Alert variant="destructive" className="mt-4">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>Session storage warning</AlertTitle>
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      )}

      <section className="py-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 id="dashboard-heading" tabIndex={-1} className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">Scene Search Workspace</h1>
            <p className="mt-1 text-sm text-muted-foreground">Add screenshots, run a batch search, and review matched timestamps.</p>
          </div>
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">{activity}</p>
        </div>

        <div className={`mt-6 grid items-start gap-5 ${focusResults ? "" : "lg:grid-cols-[minmax(20rem,5fr)_minmax(0,7fr)]"}`}>
          <div className={focusResults ? "hidden" : "space-y-4"}>
            <Card
              className="border-dashed border-border bg-card/50 transition-colors hover:border-primary/60"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void addFiles(event.dataTransfer.files);
              }}
            >
              <CardContent className="flex min-h-52 flex-col items-center justify-center p-6 text-center">
                <FileImage className="size-9 text-primary" aria-hidden="true" />
                <p className="mt-4 font-medium">Drop screenshots here or browse</p>
                <p id="image-upload-help" className="mt-1 text-sm text-muted-foreground">JPEG, PNG, or WebP · drag, choose files, or paste</p>
                <input
                  ref={fileInputRef}
                  className="sr-only"
                  type="file"
                  aria-hidden="true"
                  tabIndex={-1}
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => {
                    if (event.currentTarget.files) void addFiles(event.currentTarget.files);
                    event.currentTarget.value = "";
                  }}
                />
                <Button className="mt-4" variant="outline" aria-describedby="image-upload-help" disabled={restoring || adding || running} onClick={() => fileInputRef.current?.click()}>
                  {adding ? <Spinner /> : null}
                  {adding ? "Adding images…" : "Choose images"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle>Queue</CardTitle>
                  <Badge variant="secondary">{items.length} {items.length === 1 ? "frame" : "frames"}</Badge>
                </div>
                {items.length > 0 && (
                  <CardDescription>
                    {completed} completed · {activeSearches} searching · {matchesFound} with matches
                  </CardDescription>
                )}
              </CardHeader>
              {items.length > 0 && (
                <CardContent className="space-y-3">
                  <Progress value={completion} aria-label="Search batch progress" />
                  <p className="font-mono text-xs text-muted-foreground">
                    Preparation {progress.preparation}/{progress.total} · API queue {progress.search}/{progress.total}
                  </p>
                </CardContent>
              )}
              <CardContent className="space-y-2">
                {restoring ? (
                  <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Spinner /> Restoring local session…</div>
                ) : items.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">No frames yet. Add screenshots or paste an image.</p>
                ) : items.map((item, index) => (
                  <div key={item.id} className="flex items-center gap-3 rounded-lg border border-border p-2.5">
                    <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                    <img width={48} height={48} className="size-12 shrink-0 rounded-md border border-border object-cover" src={item.url} alt="" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={item.name}>{item.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{item.message}</p>
                    </div>
                    <Badge variant={item.state === "done" ? "secondary" : item.state === "error" ? "destructive" : "outline"}>
                      {item.state === "done" ? <Check className="mr-1 size-3" /> : null}
                    {item.state === "preparing" || item.state === "searching" ? <Spinner className="mr-1 size-3" /> : null}
                      {item.state}
                    </Badge>
                    {item.state === "error" || item.state === "stopped" ? (
                      <Button variant="ghost" size="icon-sm" aria-label={`Retry ${item.name}`} disabled={running || !online} onClick={() => void runSearch([item])}>
                        <RotateCcw className="size-4" />
                      </Button>
                    ) : null}
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${item.name}`} disabled={running || restoring} onClick={() => void removeItem(item)}>
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
              </CardContent>
              <CardContent className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button disabled={!items.some((item) => ["ready", "error", "stopped"].includes(item.state)) || running || restoring || adding || !online} onClick={() => void runSearch()}>
                  {running ? <Spinner /> : null}
                  {running ? "Searching…" : "Search frames"}
                </Button>
                {running ? <Button variant="outline" onClick={() => { controllerRef.current?.abort(); schedulerRef.current?.stop(); }}>Stop</Button> : null}
                <Button variant="outline" disabled={!items.length || running || restoring} onClick={() => setClearOpen(true)}>
                  <Trash2 aria-hidden="true" /> Clear session
                </Button>
              </CardContent>
              <CardContent className="border-t border-border pt-4">
                <p className="text-xs leading-5 text-muted-foreground">
                  Images are sent to <strong className="font-medium text-foreground">trace.moe</strong> when you start a search. Frames and results are stored locally in this browser.
                </p>
              </CardContent>
            </Card>
          </div>

          <section aria-labelledby="matches-heading" className={`min-w-0 ${focusResults ? "lg:col-span-2" : ""}`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <h2 id="matches-heading" className="text-xl font-semibold">Matched scenes</h2>
                <p className="mt-1 text-sm text-muted-foreground">{matchesFound} frame{matchesFound === 1 ? "" : "s"} with results</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" aria-pressed={focusResults} onClick={() => setFocusResults((value) => !value)}>
                  {focusResults ? "Show setup" : "Focus results"}
                </Button>
                <Button variant="outline" size="sm" aria-label="Copy visible titles" disabled={!visibleTitles.length} onClick={() => void copyTitles(visibleTitles.join("\n"))}>
                  <Copy aria-hidden="true" /> Copy visible
                </Button>
                <Button variant="outline" size="sm" aria-label="Copy all titles" disabled={!allTitles.length} onClick={() => void copyTitles(allTitles.join("\n"))}>
                  <Clipboard aria-hidden="true" /> Copy all
                </Button>
                <Button variant="outline" size="sm" aria-label="Copy titles separately" disabled={!allTitles.length} onClick={async () => {
                  try {
                    if (!navigator.clipboard?.write || !window.ClipboardItem) throw new Error("Separate items unavailable");
                    await navigator.clipboard.write(allTitles.map((title) => new ClipboardItem({
                      "text/plain": new Blob([title], { type: "text/plain" }),
                    })));
                    announce(`Copied ${allTitles.length} titles separately.`);
                  } catch {
                    await copyTitles(allTitles.join("\n"));
                  }
                }}>
                  <Clipboard aria-hidden="true" /> Copy separately
                </Button>
                <Button variant="outline" size="sm" disabled={!items.length} onClick={exportCsv}>Export CSV</Button>
              </div>
            </div>
            <div role="group" aria-label="Search statistics" className="mb-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-muted-foreground">
              <span>{processed} processed</span>
              <span>{matchesFound} matched</span>
              <span>{activeSearches} active</span>
              <span>{items.filter((item) => ["ready", "prepared"].includes(item.state)).length} queued</span>
              <span>{cooldownSeconds ? `${cooldownSeconds}s cooldown` : "— cooldown"}</span>
              <span>{elapsedSeconds == null ? "— elapsed" : `${elapsedSeconds}s elapsed`}</span>
            </div>
            <div className={resultsGridClass}>
              {items.flatMap((item) => {
                const matches = orderMatches(item.matches, {
                  mode: preferences.nsfw,
                  unique: preferences.matchmode === "unique",
                  adultThreshold,
                }).slice(0, resultLimit);
                return matches.map((match, index) => (
                  <Card key={`${item.id}-${match.rank ?? index}`} className={preferences.viewmode === "compact" ? "flex items-center gap-3 overflow-hidden p-2" : "overflow-hidden"}>
                    {preferences.viewmode !== "compact" && safePreview(match.preview) ? (
                      <img width={640} height={360} className="aspect-video w-full bg-muted object-cover" src={safePreview(match.preview)} alt={`Matched scene: ${match.title}`} loading="lazy" />
                    ) : preferences.viewmode !== "compact" ? (
                      <div className="grid aspect-video place-items-center bg-muted text-sm text-muted-foreground">Preview unavailable</div>
                    ) : null}
                    {preferences.viewmode === "compact" && (
                      <img width={64} height={64} className="size-16 shrink-0 rounded-md object-cover" src={item.url} alt="" />
                    )}
                    <CardContent className={preferences.viewmode === "compact" ? "min-w-0 flex-1 space-y-2 p-1" : "space-y-2 p-4"}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate font-medium" title={match.title}>{match.title}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">{item.name}</p>
                        </div>
                        <Badge variant="outline" className="shrink-0 font-mono tabular-nums">
                          {match.similarity == null ? "—" : `${(match.similarity * 100).toFixed(1)}%`}
                        </Badge>
                      </div>
                      <p className="font-mono text-xs text-muted-foreground">
                        Episode {match.episode ?? "—"} · {readableTime(match.seconds)}
                      </p>
                      <div className="flex justify-between gap-2 border-t border-border pt-2">
                        <Button size="sm" variant="ghost" onClick={() => void copyTitles(match.title)}>Copy title</Button>
                        <Button size="sm" variant="ghost" onClick={() => setSelectedId(item.id)}>Details</Button>
                      </div>
                    </CardContent>
                  </Card>
                ));
              })}
            </div>
            {!matchesFound && (
              <Card className="mt-4 border-dashed bg-card/40">
                <CardContent className="py-12 text-center">
                  <p className="font-medium">{items.length ? "No matches yet" : "Ready for your first frame"}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {items.length ? "Start a search to see anime titles, episodes, and timestamps here." : "Add one or more screenshots, then select Search frames."}
                  </p>
                </CardContent>
              </Card>
            )}
          </section>
        </div>
      </section>

      {mobileSettings ? (
        <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
          <SheetContent
            side="bottom"
            className="!h-[92dvh] !max-h-[92dvh] gap-0 overflow-hidden rounded-t-2xl border-border p-0"
          >
            <SheetHeader className="shrink-0 border-b border-border pr-12">
              <SheetTitle>Search settings</SheetTitle>
              <SheetDescription>Changes save automatically in this browser.</SheetDescription>
            </SheetHeader>
            <div data-slot="settings-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              <SettingsControls preferences={preferences} updatePreference={updatePreference} />
            </div>
            <SheetFooter className="shrink-0 border-t border-border bg-muted/40 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button variant="outline" onClick={() => setSettingsOpen(false)}>Close</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-h-[85dvh] sm:max-w-xl">
            <DialogHeader className="shrink-0 border-b border-border px-6 py-5">
              <DialogTitle>Search settings</DialogTitle>
              <DialogDescription>Changes save automatically in this browser.</DialogDescription>
            </DialogHeader>
            <div data-slot="settings-body" className="min-h-0 overflow-y-auto overscroll-contain p-6">
              <SettingsControls preferences={preferences} updatePreference={updatePreference} />
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none px-6 py-4">
              <Button variant="outline" onClick={() => setSettingsOpen(false)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear this session?</DialogTitle>
            <DialogDescription>This removes saved screenshots, results, and search preferences from this browser.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void clearSession()}>Clear session</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedItem)} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto overscroll-contain sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Frame details</DialogTitle>
            <DialogDescription>{selectedItem?.name}</DialogDescription>
          </DialogHeader>
          {selectedItem && (
            <div className="space-y-4">
              <img width={1280} height={720} className="max-h-72 w-full rounded-lg border border-border object-contain" src={selectedItem.url} alt={`Screenshot: ${selectedItem.name}`} />
              {orderMatches(selectedItem.matches, {
                mode: preferences.nsfw,
                unique: false,
                adultThreshold,
              }).map((match, index) => (
                <div key={`${match.rank ?? index}-${match.title}`} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <div>
                    <p className="font-medium">{index + 1}. {match.title}</p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      AniList {match.anilistId ?? "—"} · Episode {match.episode ?? "—"} · {readableTime(match.seconds)} · {match.similarity == null ? "—" : `${(match.similarity * 100).toFixed(1)}%`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void copyTitles(match.title)}>Copy</Button>
                </div>
              ))}
              <div className="flex justify-between gap-2">
                <Button
                  variant="outline"
                  disabled={selectedIndex <= 0}
                  onClick={() => setSelectedId(items[selectedIndex - 1]?.id ?? null)}
                >
                  Previous frame
                </Button>
                <Button
                  variant="outline"
                  disabled={selectedIndex < 0 || selectedIndex >= items.length - 1}
                  onClick={() => setSelectedId(items[selectedIndex + 1]?.id ?? null)}
                >
                  Next frame
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="sr-only" aria-live="polite">{toast}</div>
    </main>
  );
}

type PreferenceUpdater = (
  key: keyof Preferences,
  value: Preferences[keyof Preferences],
) => void;

function SettingsControls({
  preferences,
  updatePreference,
}: {
  preferences: Preferences;
  updatePreference: PreferenceUpdater;
}) {
  const applyAdultThreshold = !preferences.noAdultThreshold;

  return (
    <div className="space-y-7">
      <section aria-labelledby="settings-results-heading" className="space-y-3">
        <h3 id="settings-results-heading" className="text-sm font-semibold">Results</h3>
        <div className="space-y-4">
          <SegmentedControl
            label="Candidates per frame"
            value={preferences.candidates}
            values={["1", "3", "5", "10"]}
            onChange={(value) => updatePreference("candidates", value)}
          />
          <SegmentedControl
            label="Candidate mode"
            value={preferences.matchmode}
            values={["scenes", "unique"]}
            labels={["All scenes", "Unique titles"]}
            onChange={(value) => updatePreference("matchmode", value)}
          />
          <SegmentedControl
            label="Match order"
            value={preferences.nsfw}
            values={["similarity", "adult"]}
            labels={["Similarity first", "Adult-tagged first"]}
            description="Choose which signal leads the result order."
            onChange={(value) => updatePreference("nsfw", value)}
          />
          <SegmentedControl
            label="Results layout"
            value={preferences.viewmode}
            values={["list", "gallery", "compact", "poster"]}
            labels={["Frame list", "Gallery", "Compact", "Poster"]}
            onChange={(value) => updatePreference("viewmode", value)}
          />
        </div>
      </section>

      <section aria-labelledby="settings-search-heading" className="space-y-3 border-t border-border pt-5">
        <h3 id="settings-search-heading" className="text-sm font-semibold">Search & filtering</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectPreference
            label="Parallel searches"
            value={String(preferences.parallel)}
            options={["1", "2", "3", "4"].map((value) => ({
              value,
              label: `${value} ${value === "1" ? "search" : "searches"}`,
            }))}
            description="Maximum lookups running at once."
            onChange={(value) => updatePreference("parallel", Number(value))}
          />
          <SelectPreference
            label="Request spacing"
            value={String(preferences.spacing)}
            options={[
              { value: "2500", label: "2.5 seconds" },
              { value: "5000", label: "5 seconds" },
              { value: "7500", label: "7.5 seconds" },
              { value: "10000", label: "10 seconds" },
            ]}
            onChange={(value) => updatePreference("spacing", Number(value))}
          />
          <SelectPreference
            label="Adult similarity cutoff"
            value={String(preferences.adultmin)}
            options={[
              { value: "0.8", label: "80%" },
              { value: "0.85", label: "85%" },
              { value: "0.9", label: "90%" },
            ]}
            description="Used when adult-tagged matches are prioritized."
            disabled={!applyAdultThreshold}
            onChange={(value) => updatePreference("adultmin", Number(value))}
          />
          <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3 sm:col-span-2">
            <div className="space-y-1">
              <Label htmlFor="apply-adult-threshold">Apply adult similarity cutoff</Label>
              <p id="apply-adult-threshold-description" className="text-xs leading-5 text-muted-foreground">
                Only affects adult-tagged-first ordering. Turn off to remove the minimum similarity.
              </p>
            </div>
            <Switch
              id="apply-adult-threshold"
              aria-describedby="apply-adult-threshold-description"
              checked={applyAdultThreshold}
              onCheckedChange={(checked) => updatePreference("noAdultThreshold", !checked)}
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="settings-image-heading" className="space-y-3 border-t border-border pt-5">
        <h3 id="settings-image-heading" className="text-sm font-semibold">Image preparation</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectPreference
            label="Upload size limit"
            value={String(preferences.maxupload)}
            options={[
              { value: "0", label: "512 KB" },
              { value: "1", label: "1 MB" },
              { value: "2", label: "2 MB" },
              { value: "3", label: "4 MB" },
            ]}
            description="Images are compressed locally before upload."
            onChange={(value) => updatePreference("maxupload", Number(value))}
          />
          <SelectPreference
            label="Maximum image dimension"
            value={String(preferences.maxdimension)}
            options={[
              { value: "960", label: "960 px" },
              { value: "1280", label: "1280 px" },
              { value: "1600", label: "1600 px" },
            ]}
            description="Larger images are resized before upload."
            onChange={(value) => updatePreference("maxdimension", Number(value))}
          />
        </div>
      </section>
    </div>
  );
}

function SelectPreference({
  label,
  value,
  options,
  description,
  disabled = false,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  description?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const controlId = `preference-${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`;
  const descriptionId = `${controlId}-description`;
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;

  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={controlId}>{label}</Label>
      <Select
        name={controlId}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger
          id={controlId}
          aria-label={label}
          aria-describedby={description ? descriptionId : undefined}
          className="w-full"
        >
          <SelectValue>{selectedLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description ? <p id={descriptionId} className="text-xs leading-5 text-muted-foreground">{description}</p> : null}
    </div>
  );
}
