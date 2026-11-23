"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { compressImage } from "@/src/images/compress.js";
import { searchPreparedImage } from "@/src/search/client.js";
import { createScheduler } from "@/src/search/scheduler.js";
import { runSearchPipeline } from "@/src/search/pipeline.js";
import { uploadLimitAt } from "@/src/settings.js";
import {
  INITIAL_PROGRESS,
  type FrameItem,
  type ItemState,
  type Match,
  type Preferences,
  type SearchProgress,
} from "@/components/dashboard/dashboard-types";

type PipelineOptions = {
  workerCount: number;
  signal: AbortSignal;
  prepare: (item: FrameItem, options: { signal: AbortSignal }) => Promise<Blob>;
  search: (
    item: FrameItem,
    blob: Blob,
    options: { signal: AbortSignal },
  ) => Promise<{ matches: Match[]; uploadBytes: number }>;
  onState: (item: FrameItem, state: ItemState, message: string) => Promise<void>;
  onResult: (
    item: FrameItem,
    result: { matches: Match[]; uploadBytes: number },
  ) => void;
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
  options: {
    scheduler: ReturnType<typeof createScheduler>;
    signal: AbortSignal;
  },
) => Promise<{ matches: Match[]; uploadBytes: number }>;

function readableSearchFailure(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("429") || normalized.includes("rate limit")) {
    return "The search service is busy. Wait a little, then retry this frame.";
  }
  if (normalized.includes("timed out") || normalized.includes("timeout")) {
    return "The search took too long. Check your connection, then retry this frame.";
  }
  if (
    normalized.includes("failed to fetch") ||
    normalized.includes("network") ||
    normalized.includes("load failed")
  ) {
    return "Could not reach the search service. Check your connection, then retry this frame.";
  }
  if (normalized.includes("api http 5")) {
    return "The search service had a problem. Please retry this frame shortly.";
  }
  if (
    normalized.includes("api http") ||
    normalized.includes("malformed json")
  ) {
    return "The search service could not read this response. Try this frame again.";
  }
  return "Could not prepare or search this frame. Try another image or retry.";
}

type UseDashboardSearchOptions = {
  itemsRef: React.RefObject<FrameItem[]>;
  publishItems: (items: FrameItem[]) => void;
  persistItem: (item: FrameItem) => Promise<void>;
  preferences: Preferences;
  online: boolean;
  restoring: boolean;
  runningRef: React.RefObject<boolean>;
  announce: (message: string) => void;
};

export function useDashboardSearch({
  itemsRef,
  publishItems,
  persistItem,
  preferences,
  online,
  restoring,
  runningRef,
  announce,
}: UseDashboardSearchOptions) {
  const schedulerRef = useRef<ReturnType<typeof createScheduler> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [activity, setActivity] = useState(
    "Ready · images are sent to trace.moe when you start a search.",
  );
  const [progress, setProgress] = useState<SearchProgress>(INITIAL_PROGRESS);
  const [elapsedSeconds, setElapsedSeconds] = useState<number | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const setSearchRunning = useCallback((next: boolean) => {
    runningRef.current = next;
    setRunning(next);
  }, [runningRef]);

  const runSearch = useCallback(async (
    target = itemsRef.current.filter((item) =>
      ["ready", "error", "stopped"].includes(item.state),
    ),
  ) => {
    if (runningRef.current || restoring || !online || !target.length) return;
    setSearchRunning(true);
    const controller = new AbortController();
    controllerRef.current = controller;
    setProgress({ preparation: 0, search: 0, total: target.length });
    setElapsedSeconds(0);
    setCooldownSeconds(0);
    const scheduler = schedulerRef.current ?? createScheduler({
      spacingMs: preferences.spacing,
    });
    schedulerRef.current = scheduler;
    scheduler.resume();
    scheduler.setSpacing(preferences.spacing);
    setActivity(`Searching ${target.length} frame${target.length === 1 ? "" : "s"}…`);
    const started = Date.now();
    const ticker = window.setInterval(() => {
      const remaining = scheduler.cooldownRemaining();
      setCooldownSeconds(Math.ceil(remaining / 1000));
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
      if (remaining) {
        setActivity(`Rate limit cooldown · ${Math.ceil(remaining / 1000)}s remaining`);
      }
    }, 500);
    let failed = false;
    try {
      await runPipeline(target, {
        workerCount: preferences.parallel,
        signal: controller.signal,
        prepare: (_item: FrameItem, { signal }: { signal: AbortSignal }) =>
          prepareImage(_item.blob, {
            signal,
            maxDimension: preferences.maxdimension,
            maxBytes: uploadLimitAt(preferences.maxupload),
          }),
        search: (_item: FrameItem, blob: Blob, { signal }: { signal: AbortSignal }) =>
          searchImage(blob, { scheduler, signal }),
        onState: async (item: FrameItem, state: ItemState, message: string) => {
          Object.assign(item, {
            state,
            message: state === "error" ? readableSearchFailure(message) : message,
          });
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
        onPrepareSettled: () =>
          setProgress((value) => ({
            ...value,
            preparation: value.preparation + 1,
          })),
        onSearchSettled: () =>
          setProgress((value) => ({
            ...value,
            search: value.search + 1,
          })),
      });
      const matched = target.filter((item) => item.state === "done").length;
      const failedCount = target.filter((item) => item.state === "error").length;
      setActivity(controller.signal.aborted
        ? `Search stopped. ${matched} matched; unfinished frames can be retried.`
        : failedCount
          ? `Search finished. ${matched} matched; ${failedCount} failed and can be retried.`
          : `Search finished. ${matched} of ${target.length} frames matched.`);
    } catch (error) {
      failed = true;
      setActivity(readableSearchFailure((error as Error).message));
    } finally {
      window.clearInterval(ticker);
      setSearchRunning(false);
      controllerRef.current = null;
      announce(controller.signal.aborted
        ? "Search stopped."
        : failed
          ? "Search failed."
          : "Search complete.");
    }
  }, [
    announce,
    itemsRef,
    online,
    persistItem,
    preferences,
    publishItems,
    restoring,
    runningRef,
    setSearchRunning,
  ]);

  const stopSearch = useCallback(() => {
    controllerRef.current?.abort();
    schedulerRef.current?.stop();
  }, []);

  useEffect(() => () => {
    controllerRef.current?.abort();
    schedulerRef.current?.stop();
  }, []);

  return {
    running,
    activity,
    progress,
    elapsedSeconds,
    cooldownSeconds,
    runSearch,
    stopSearch,
  };
}
