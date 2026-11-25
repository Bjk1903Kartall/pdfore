const DB_NAME = 'pdfore-thumbs';
const DB_VERSION = 1;
const STORE_NAME = 'thumbs';
const MAX_ENTRIES = 2000;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

let _db: IDBDatabase | null = null;
let _opening = false;
let _openPromise: Promise<IDBDatabase | null> | null = null;

function openDB(): Promise<IDBDatabase | null> {
  if (_db) return Promise.resolve(_db);
  if (_openPromise) return _openPromise;

  _opening = true;
  _openPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('ts', 'ts', { unique: false });
        }
      };
      req.onsuccess = () => {
        _db = req.result;
        _opening = false;
        resolve(_db);
      };
      req.onerror = () => {
        _opening = false;
        _openPromise = null;
        resolve(null);
      };
    } catch {
      _opening = false;
      _openPromise = null;
      resolve(null);
    }
  });
  return _openPromise;
}

export async function cacheGet(key: string): Promise<Blob | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise<Blob | null>((resolve) => {
    let done = false;
    const finish = (v: Blob | null) => { if (done) return; done = true; clearTimeout(timer); resolve(v); };
    const timer = setTimeout(() => finish(null), 3000);
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const row = req.result;
        if (!row || !row.blob) { finish(null); return; }
        if (Date.now() - row.ts > MAX_AGE_MS) {
          try { store.delete(key); } catch {}
          finish(null);
        } else {
          finish(row.blob);
        }
      };
      req.onerror = () => finish(null);
      tx.onabort = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

export async function cacheSet(key: string, blob: Blob): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(timer); resolve(); };
    const timer = setTimeout(finish, 5000);
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ key, blob, ts: Date.now() });
      tx.oncomplete = () => finish();
      tx.onerror = () => finish();
      tx.onabort = () => finish();
    } catch {
      finish();
    }
  });
}

export async function cacheHas(key: string): Promise<boolean> {
  const db = await openDB();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (v: boolean) => { if (done) return; done = true; clearTimeout(timer); resolve(v); };
    const timer = setTimeout(() => finish(false), 3000);
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.count(key);
      req.onsuccess = () => finish(req.result > 0);
      req.onerror = () => finish(false);
      tx.onabort = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

export async function cacheTrim(): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index('ts');
      let count = 0;
      const toDelete: IDBValidKey[] = [];
      idx.openCursor().onsuccess = (e: any) => {
        const cursor = e.target.result;
        if (cursor) {
          count++;
          if (count > MAX_ENTRIES || Date.now() - cursor.value.ts > MAX_AGE_MS) {
            toDelete.push(cursor.key);
          }
          cursor.continue();
        } else {
          toDelete.forEach(k => store.delete(k));
          if (toDelete.length === 0) resolve();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function cacheClear(): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
