// Minimal IndexedDB wrapper. Two stores:
//  - "entries": every weekly entry the CV has ever saved on this device,
//    keyed by client_uuid, with a status flag (pending | synced).
//  - "roster": a cached copy of EPAs/Clusters/Vaccinators so the login
//    picker still works with zero signal after the first successful load.
const IDB = (() => {
  const DB_NAME = 'balaka-vims';
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('entries')) {
          const store = db.createObjectStore('entries', { keyPath: 'client_uuid' });
          store.createIndex('status', 'status');
          store.createIndex('vaccinator_week', ['vaccinator_id', 'week_start'], { unique: true });
        }
        if (!db.objectStoreNames.contains('roster')) {
          db.createObjectStore('roster', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function tx(storeName, mode) {
    const db = await open();
    return db.transaction(storeName, mode).objectStore(storeName);
  }

  return {
    async saveEntry(entry) {
      const store = await tx('entries', 'readwrite');
      return new Promise((resolve, reject) => {
        const req = store.put(entry);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    },
    async allEntries() {
      const store = await tx('entries', 'readonly');
      return new Promise((resolve, reject) => {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async pendingEntries() {
      const all = await this.allEntries();
      return all.filter((e) => e.status === 'pending');
    },
    async markSynced(client_uuid) {
      const store = await tx('entries', 'readwrite');
      return new Promise((resolve, reject) => {
        const getReq = store.get(client_uuid);
        getReq.onsuccess = () => {
          const rec = getReq.result;
          if (!rec) return resolve();
          rec.status = 'synced';
          const putReq = store.put(rec);
          putReq.onsuccess = () => resolve();
          putReq.onerror = () => reject(putReq.error);
        };
        getReq.onerror = () => reject(getReq.error);
      });
    },
    async cacheRoster(key, data) {
      const store = await tx('roster', 'readwrite');
      return new Promise((resolve, reject) => {
        const req = store.put({ key, data });
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    },
    async getRoster(key) {
      const store = await tx('roster', 'readonly');
      return new Promise((resolve, reject) => {
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result ? req.result.data : null);
        req.onerror = () => reject(req.error);
      });
    }
  };
})();
