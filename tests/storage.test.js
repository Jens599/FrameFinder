import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createSessionStore } from "../src/storage/session-store.js";

function deleteDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase("framefinder");
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion was blocked"));
  });
}

describe("createSessionStore", () => {
  let store;

  beforeEach(async () => {
    await deleteDatabase();
    store = createSessionStore();
  });

  afterEach(async () => {
    store.close();
    await deleteDatabase();
  });

  test("creates the versioned schema and round-trips blobs, metadata, matches, statuses and preferences", async () => {
    const blob = new Blob(["image bytes"], { type: "image/png" });
    const item = {
      id: "image-1", name: "frame.png", type: "image/png", size: blob.size,
      state: "done", matches: [{ title: "Example", similarity: 0.99 }], blob,
    };
    await store.saveItem(item);
    await store.savePreferences({ spacingMs: 1250, order: "similarity" });

    const loaded = await store.load();
    expect(loaded.items).toHaveLength(1);
    expect(loaded.items[0]).toMatchObject({ ...item, blob: expect.anything() });
    expect(loaded.preferences).toEqual({ spacingMs: 1250, order: "similarity" });
    expect(loaded.interruptedIds).toEqual([]);

    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open("framefinder");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    expect(database.version).toBe(1);
    expect(database.transaction("items").objectStore("items").keyPath).toBe("id");
    expect(database.transaction("preferences").objectStore("preferences").keyPath).toBe("key");
    database.close();
  });

  test("converts transient pipeline records to interrupted and preserves completed matches", async () => {
    const matches = [{ title: "Finished" }];
    await store.saveItem({ id: "preparing", state: "preparing", blob: new Blob(["a"]) });
    await store.saveItem({ id: "prepared", state: "prepared", blob: new Blob(["b"]) });
    await store.saveItem({ id: "searching", state: "searching", blob: new Blob(["c"]) });
    await store.saveItem({ id: "done", state: "done", matches, blob: new Blob(["b"]) });

    const loaded = await store.load();
    expect(loaded.interruptedIds).toEqual(["prepared", "preparing", "searching"]);
    for (const id of loaded.interruptedIds) {
      expect(loaded.items.find(item => item.id === id).state).toBe("interrupted");
    }
    expect(loaded.items.find(({ id }) => id === "done")).toMatchObject({ state: "done", matches });
    expect(loaded.items.find(({ id }) => id === "done").blob).toBeDefined();
    expect((await store.load()).interruptedIds).toEqual([]);
  });

  test("removes one item and clears items and preferences", async () => {
    await store.saveItem({ id: "keep", blob: new Blob(["k"]) });
    await store.saveItem({ id: "remove", blob: new Blob(["r"]) });
    await store.savePreferences({ theme: "dark" });
    await store.deleteItem("remove");
    expect((await store.load()).items.map(({ id }) => id)).toEqual(["keep"]);

    await store.clear();
    expect(await store.load()).toEqual({ items: [], preferences: {}, interruptedIds: [] });
  });

  test("initializes both object stores during the database schema upgrade", async () => {
    await store.savePreferences({ upgraded: true });
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open("framefinder");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    expect(Array.from(database.objectStoreNames).sort()).toEqual(["items", "preferences"]);
    database.close();
  });

  test("rejects when IndexedDB is unavailable", async () => {
    const unavailable = createSessionStore({ indexedDBImpl: null });
    await expect(unavailable.load()).rejects.toThrow("IndexedDB is unavailable");
  });

  test("rejects open and transaction quota failures", async () => {
    const openFailure = createSessionStore({ indexedDBImpl: {
      open() { throw new Error("open failed"); },
    } });
    await expect(openFailure.load()).rejects.toThrow("open failed");

    const database = {
      onversionchange: null,
      close() {},
      transaction() { throw new DOMException("Quota exceeded", "QuotaExceededError"); },
    };
    const request = { result: database, error: null };
    const transactionFailure = createSessionStore({ indexedDBImpl: {
      open() {
        queueMicrotask(() => request.onsuccess());
        return request;
      },
    } });
    await expect(transactionFailure.saveItem({ id: "quota" })).rejects.toThrow("Quota exceeded");
  });
});
