// Pushes every locally-queued "pending" entry to the server whenever we
// have a connection. Safe to call repeatedly - already-synced rows are
// skipped, and the server upsert is idempotent on client_uuid anyway.
const Sync = (() => {
  let syncing = false;

  async function syncNow(onStatus) {
    if (syncing) return { synced: 0, skipped: true };
    if (!navigator.onLine) return { synced: 0, offline: true };

    syncing = true;
    try {
      const pending = await IDB.pendingEntries();
      if (pending.length === 0) return { synced: 0 };

      onStatus && onStatus(`Syncing ${pending.length} entr${pending.length === 1 ? 'y' : 'ies'}...`);
      const { results } = await API.syncEntries(pending);

      let synced = 0;
      for (const r of results) {
        if (r.status === 'ok') {
          await IDB.markSynced(r.client_uuid);
          synced++;
        }
      }
      return { synced, total: pending.length };
    } finally {
      syncing = false;
    }
  }

  function watch(onStatus) {
    window.addEventListener('online', () => syncNow(onStatus));
    // Also retry periodically in case 'online' doesn't fire reliably on the device.
    setInterval(() => syncNow(onStatus), 30000);
  }

  return { syncNow, watch };
})();
