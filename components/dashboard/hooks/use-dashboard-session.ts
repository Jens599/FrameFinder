"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createSessionStore } from "@/src/storage/session-store.js";
import {
  findDuplicate,
  fingerprint,
  imagesFromClipboard,
  isAcceptedImage,
} from "@/src/images/files.js";
import { uploadLimitAt, uploadLimitIndex } from "@/src/settings.js";
import {
  DEFAULT_PREFERENCES,
  type FrameItem,
  type Preferences,
} from "@/components/dashboard/dashboard-types";

const VISITED_KEY = "framefinder_visited";

type SessionStore = ReturnType<typeof createSessionStore>;
type UndoSnapshot = { item: FrameItem; index: number };

type UseDashboardSessionOptions = {
  announce: (message: string) => void;
  runningRef: React.RefObject<boolean>;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
};

export function useDashboardSession({
  announce,
  runningRef,
  selectedId,
  setSelectedId,
}: UseDashboardSessionOptions) {
  const [items, setItems] = useState<FrameItem[]>([]);
  const itemsRef = useRef<FrameItem[]>([]);
  const storeRef = useRef<SessionStore | null>(null);
  const preferenceWritesRef = useRef<Promise<void>>(Promise.resolve());
  const [restoring, setRestoring] = useState(true);
  const [adding, setAdding] = useState(false);
  const [online, setOnline] = useState(true);
  const [warning, setWarning] = useState("");
  const [intakeNotice, setIntakeNotice] = useState("");
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const undoSnapshotRef = useRef<UndoSnapshot | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const addFilesRef = useRef<(files: Iterable<File>, pasted?: boolean) => Promise<void>>(
    async () => {},
  );

  const publishItems = useCallback((next: FrameItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const persistItem = useCallback(async (item: FrameItem) => {
    try {
      await storeRef.current?.saveItem(item);
    } catch (error) {
      setWarning(
        `Session storage unavailable: ${(error as Error).message}. This session remains in this tab.`,
      );
    }
  }, []);

  const addFiles = useCallback(async (files: Iterable<File>, pasted = false) => {
    if (runningRef.current || adding || restoring) return;
    setAdding(true);
    let added = 0;
    const skipped: string[] = [];
    for (const file of files) {
      if (!isAcceptedImage(file)) {
        skipped.push(`${file.name || "Image"} — unsupported format`);
        continue;
      }
      try {
        if (await findDuplicate(file, itemsRef.current)) {
          skipped.push(`${file.name || "Image"} — duplicate`);
          continue;
        }
        const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
        const ext = {
          "image/png": "png",
          "image/jpeg": "jpg",
          "image/webp": "webp",
        }[file.type] ?? "img";
        const name =
          file.name || `${pasted ? "Pasted frame" : "Screenshot"} ${itemsRef.current.length + 1}.${ext}`;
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
        skipped.push(`${file.name || "Image"} — could not read this image`);
      }
    }
    setAdding(false);
    const skippedSummary = skipped.slice(0, 3).join("; ");
    const omittedCount = skipped.length - 3;
    const details = skipped.length
      ? ` Skipped: ${skippedSummary}${omittedCount > 0 ? `; and ${omittedCount} more` : ""}.`
      : "";
    const message = `${added} ${added === 1 ? "image" : "images"} added.${details}`;
    setIntakeNotice(message);
    announce(message);
  }, [adding, announce, persistItem, publishItems, restoring, runningRef]);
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
          state: (interrupted ? "stopped" : record.state) as FrameItem["state"],
          matches: (record.matches ?? []) as FrameItem["matches"],
          message: interrupted
            ? "Search interrupted by reload · retry available"
            : String(record.message ?? record.state),
        } as FrameItem;
      });
      publishItems(restored);
      const restoredPreferences = { ...DEFAULT_PREFERENCES, ...savedPrefs } as Preferences;
      if (restoredPreferences.maxupload > 3) {
        restoredPreferences.maxupload = uploadLimitIndex(restoredPreferences.maxupload);
      }
      setPreferences(restoredPreferences);
      setRestoring(false);
      if (interruptedIds.length) {
        announce(`${interruptedIds.length} interrupted search(es) restored for retry.`);
      }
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
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      if (undoSnapshotRef.current) URL.revokeObjectURL(undoSnapshotRef.current.item.url);
      store.close();
    };
  }, [announce, publishItems]);

  const updatePreference = useCallback((
    key: keyof Preferences,
    value: Preferences[keyof Preferences],
  ) => {
    setPreferences((current) => ({ ...current, [key]: value }));
    const persistedValue = key === "maxupload" ? uploadLimitAt(Number(value)) : value;
    preferenceWritesRef.current = preferenceWritesRef.current
      .catch(() => {})
      .then(async () => {
        await storeRef.current?.savePreferences({ [key]: persistedValue });
      })
      .catch((error: Error) => setWarning(`Could not save preferences: ${error.message}`));
  }, []);

  const removeItem = useCallback(async (item: FrameItem) => {
    try {
      await storeRef.current?.deleteItem(item.id);
    } catch (error) {
      setWarning(`Could not remove the saved frame: ${(error as Error).message}`);
      return;
    }
    const index = itemsRef.current.findIndex((value) => value.id === item.id);
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    if (undoSnapshotRef.current) URL.revokeObjectURL(undoSnapshotRef.current.item.url);
    const snapshot = { item, index };
    undoSnapshotRef.current = snapshot;
    setUndoSnapshot(snapshot);
    publishItems(itemsRef.current.filter((value) => value.id !== item.id));
    undoTimerRef.current = window.setTimeout(() => {
      if (undoSnapshotRef.current === snapshot) {
        URL.revokeObjectURL(item.url);
        undoSnapshotRef.current = null;
        setUndoSnapshot(null);
      }
    }, 8000);
    if (selectedId === item.id) {
      setSelectedId(null);
      if (window.location.hash) window.location.hash = "";
    }
  }, [publishItems, selectedId, setSelectedId]);

  const undoRemove = useCallback(async () => {
    const snapshot = undoSnapshotRef.current;
    if (!snapshot) return;
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    undoSnapshotRef.current = null;
    setUndoSnapshot(null);
    try {
      await storeRef.current?.saveItem(snapshot.item);
    } catch (error) {
      setWarning(
        `Frame restored for this tab, but could not be saved: ${(error as Error).message}`,
      );
    }
    const next = [...itemsRef.current];
    next.splice(Math.max(0, Math.min(snapshot.index, next.length)), 0, snapshot.item);
    publishItems(next);
    announce("Frame restored.");
  }, [announce, publishItems]);

  const clearSession = useCallback(async () => {
    try {
      await preferenceWritesRef.current.catch(() => {});
      await storeRef.current?.clear();
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
      if (undoSnapshotRef.current) {
        URL.revokeObjectURL(undoSnapshotRef.current.item.url);
        undoSnapshotRef.current = null;
        setUndoSnapshot(null);
      }
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
      publishItems([]);
      setPreferences(DEFAULT_PREFERENCES);
      setSelectedId(null);
      setWarning("");
      setIntakeNotice("");
      if (window.location.hash) window.location.hash = "";
      announce("Session cleared.");
      return true;
    } catch (error) {
      setWarning(`Could not clear the saved session: ${(error as Error).message}`);
      return false;
    }
  }, [announce, publishItems, setSelectedId]);

  return {
    items,
    itemsRef,
    publishItems,
    persistItem,
    restoring,
    adding,
    online,
    warning,
    setWarning,
    intakeNotice,
    undoSnapshot,
    preferences,
    updatePreference,
    addFiles,
    removeItem,
    undoRemove,
    clearSession,
  };
}
