const DATABASE_NAME = "framefinder";
const DATABASE_VERSION = 1;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionResult(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
  });
}

export function createSessionStore({ indexedDBImpl = globalThis.indexedDB } = {}) {
  let databasePromise;
  let closed = false;

  function openDatabase() {
    if (closed) return Promise.reject(new Error("Session store is closed"));
    if (!indexedDBImpl?.open) {
      return Promise.reject(new Error("IndexedDB is unavailable"));
    }
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        let request;
        try {
          request = indexedDBImpl.open(DATABASE_NAME, DATABASE_VERSION);
        } catch (error) {
          reject(error);
          return;
        }
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains("items")) {
            database.createObjectStore("items", { keyPath: "id" });
          }
          if (!database.objectStoreNames.contains("preferences")) {
            database.createObjectStore("preferences", { keyPath: "key" });
          }
        };
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => database.close();
          if (closed) {
            database.close();
            reject(new Error("Session store is closed"));
          } else {
            resolve(database);
          }
        };
        request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB"));
        request.onblocked = () => reject(new Error("Opening the session database was blocked"));
      });
      databasePromise.catch(() => {
        databasePromise = undefined;
      });
    }
    return databasePromise;
  }

  async function runTransaction(storeNames, mode, operation) {
    const database = await openDatabase();
    let transaction;
    try {
      transaction = database.transaction(storeNames, mode);
      const completed = transactionResult(transaction);
      const result = operation(transaction);
      await Promise.all([completed, Promise.resolve(result)]);
      return result;
    } catch (error) {
      try { transaction?.abort(); } catch { /* Transaction may already be inactive. */ }
      throw error;
    }
  }

  return {
    async load() {
      const result = await runTransaction(["items", "preferences"], "readwrite", async (transaction) => {
        const [records, preferenceRecords] = await Promise.all([
          requestResult(transaction.objectStore("items").getAll()),
          requestResult(transaction.objectStore("preferences").getAll()),
        ]);
        const itemsStore = transaction.objectStore("items");
        const transientStates = new Set(["preparing", "prepared", "searching"]);
        const interruptedIds = records.filter((record) => transientStates.has(record.state)).map(({ id }) => id);
        const items = records.map((record) => {
          if (!transientStates.has(record.state)) return record;
          return { ...record, state: "interrupted" };
        });
        await Promise.all(interruptedIds.map((id) =>
          requestResult(itemsStore.put(items.find((item) => item.id === id))),
        ));
        return [items, preferenceRecords, interruptedIds];
      });
      const [items, preferenceRecords, interruptedIds] = result;
      const preferences = Object.fromEntries(preferenceRecords.map(({ key, value }) => [key, value]));
      return { items, preferences, interruptedIds };
    },

    async saveItem(item) {
      if (!item || item.id == null) throw new TypeError("A session item must have an id");
      const record = { ...item, blob: item.blob ?? item.file };
      delete record.file;
      delete record.objectUrl;
      delete record.url;
      delete record.controller;
      await runTransaction(["items"], "readwrite", (transaction) =>
        requestResult(transaction.objectStore("items").put(record)),
      );
    },

    async deleteItem(id) {
      await runTransaction(["items"], "readwrite", (transaction) =>
        requestResult(transaction.objectStore("items").delete(id)),
      );
    },

    async savePreferences(values) {
      if (!values || typeof values !== "object" || Array.isArray(values)) {
        throw new TypeError("Preferences must be an object");
      }
      await runTransaction(["preferences"], "readwrite", (transaction) => {
        const store = transaction.objectStore("preferences");
        return Promise.all(Object.entries(values).map(([key, value]) =>
          requestResult(store.put({ key, value })),
        ));
      });
    },

    async clear() {
      await runTransaction(["items", "preferences"], "readwrite", (transaction) =>
        Promise.all([
          requestResult(transaction.objectStore("items").clear()),
          requestResult(transaction.objectStore("preferences").clear()),
        ]),
      );
    },

    close() {
      closed = true;
      if (databasePromise) {
        databasePromise.then((database) => database.close(), () => {});
      }
    },
  };
}
