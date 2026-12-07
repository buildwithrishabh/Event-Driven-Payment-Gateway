/**
 * Lightweight in-memory Redis mock supporting get, set (with EX & NX), del, and reset.
 * Allows testing authenticateApiKey caching and idempotency SET NX / replay / 409 flows
 * without requiring a live Redis server.
 */
export function createInMemoryRedis() {
  const store = new Map();

  function isExpired(entry) {
    return entry.expiresAt !== null && Date.now() >= entry.expiresAt;
  }

  return {
    status: "ready",
    on: () => {},
    quit: async () => "OK",
    clear() {
      store.clear();
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      if (isExpired(entry)) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async set(key, value, ...args) {
      let ttlSeconds = null;
      let nx = false;

      for (let i = 0; i < args.length; i += 1) {
        const token = String(args[i]).toUpperCase();
        if (token === "EX" && i + 1 < args.length) {
          ttlSeconds = Number(args[i + 1]);
          i += 1;
        } else if (token === "NX") {
          nx = true;
        }
      }

      const existing = store.get(key);
      if (existing && isExpired(existing)) {
        store.delete(key);
      }

      if (nx && store.has(key)) {
        return null;
      }

      const expiresAt =
        ttlSeconds !== null && Number.isFinite(ttlSeconds)
          ? Date.now() + ttlSeconds * 1000
          : null;

      store.set(key, { value: String(value), expiresAt });
      return "OK";
    },
    async del(...keys) {
      let deleted = 0;
      for (const key of keys) {
        if (store.delete(key)) {
          deleted += 1;
        }
      }
      return deleted;
    },
  };
}
