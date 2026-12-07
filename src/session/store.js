// Saves the current project inside this browser (IndexedDB) so it survives refreshes, closed tabs and restarts.
// Nothing is sent anywhere. It is removed only when the user starts a new video.
const DB = "tutorial-studio",
  STORE = "kv";
export const canSave = typeof indexedDB !== "undefined";

const open = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode),
      req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      res(req && req.result);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      rej(tx.error);
    };
  });
};
export const get = (key) => run("readonly", (s) => s.get(key));
export const set = (key, val) => run("readwrite", (s) => s.put(val, key));
export const del = (key) => run("readwrite", (s) => s.delete(key));
export const clearAll = () => run("readwrite", (s) => s.clear());
// Asks the browser not to clear this storage when space is low.
export const keepForever = () => {
  try {
    navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
};
