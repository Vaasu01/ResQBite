/**
 * Cache — unified in-memory LRU with a Redis-compatible interface.
 *
 * Architecture:
 *   - In development / test: plain Map-based LRU (no external dependencies).
 *   - In production with REDIS_URL set: swap in ioredis by uncommenting the
 *     RedisCache class below — the rest of the codebase uses the same API.
 *
 * API:
 *   cache.get(key)               → value | null
 *   cache.set(key, value, ttlS)  → void
 *   cache.del(key)               → void
 *   cache.delPattern(prefix)     → void   (deletes all keys starting with prefix)
 *   cache.flush()                → void
 *   cache.stats()                → { hits, misses, keys, hitRate }
 */

import { env } from "./env.js";
import { logger } from "../utils/logger.js";

// ─── LRU Node ────────────────────────────────────────────────────────────────
class LRUNode {
  constructor(key, value, expiresAt) {
    this.key       = key;
    this.value     = value;
    this.expiresAt = expiresAt; // Date.now() + ttl*1000, or Infinity
    this.prev      = null;
    this.next      = null;
  }
}

// ─── In-process LRU Cache ────────────────────────────────────────────────────
class InMemoryCache {
  constructor(maxKeys = 500) {
    this._map    = new Map();
    this._maxKeys = maxKeys;
    this._hits   = 0;
    this._misses = 0;
    // Doubly-linked list: head=most-recent, tail=least-recent
    this._head   = null;
    this._tail   = null;
  }

  get(key) {
    const node = this._map.get(key);
    if (!node) { this._misses++; return null; }

    // Check TTL
    if (node.expiresAt !== Infinity && node.expiresAt < Date.now()) {
      this._evict(node);
      this._misses++;
      return null;
    }

    // Move to head (most recently used)
    this._moveToHead(node);
    this._hits++;
    return node.value;
  }

  set(key, value, ttlS = env.CACHE_TTL_S) {
    const expiresAt = ttlS > 0 ? Date.now() + ttlS * 1000 : Infinity;

    if (this._map.has(key)) {
      const node    = this._map.get(key);
      node.value    = value;
      node.expiresAt = expiresAt;
      this._moveToHead(node);
      return;
    }

    const node = new LRUNode(key, value, expiresAt);
    this._map.set(key, node);
    this._addToHead(node);

    // Evict LRU if over capacity
    if (this._map.size > this._maxKeys) {
      const removed = this._tail;
      this._evict(this._tail);
      this._map.delete(removed.key);
    }
  }

  del(key) {
    const node = this._map.get(key);
    if (!node) return;
    this._evict(node);
    this._map.delete(key);
  }

  delPattern(prefix) {
    for (const key of this._map.keys()) {
      if (key.startsWith(prefix)) this.del(key);
    }
  }

  flush() {
    this._map.clear();
    this._head = null;
    this._tail = null;
  }

  stats() {
    const total   = this._hits + this._misses;
    return {
      hits:    this._hits,
      misses:  this._misses,
      keys:    this._map.size,
      hitRate: total === 0 ? 0 : ((this._hits / total) * 100).toFixed(1) + "%",
    };
  }

  // ─── Internal linked-list helpers ────────────────────────────────────────────
  _addToHead(node) {
    node.prev = null;
    node.next = this._head;
    if (this._head) this._head.prev = node;
    this._head = node;
    if (!this._tail) this._tail = node;
  }

  _moveToHead(node) {
    if (node === this._head) return;
    // Detach
    if (node.prev) node.prev.next = node.next;
    if (node.next) node.next.prev = node.prev;
    if (node === this._tail) this._tail = node.prev;
    // Re-attach at head
    node.prev = null;
    node.next = this._head;
    if (this._head) this._head.prev = node;
    this._head = node;
  }

  _evict(node) {
    if (node.prev) node.prev.next = node.next;
    else           this._head     = node.next;
    if (node.next) node.next.prev = node.prev;
    else           this._tail     = node.prev;
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────
const cache = new InMemoryCache(env.CACHE_MAX_KEYS);

// Purge expired entries every 5 minutes (avoids unbounded memory on cold paths)
setInterval(() => {
  const before = cache._map.size;
  const now    = Date.now();
  for (const [key, node] of cache._map) {
    if (node.expiresAt !== Infinity && node.expiresAt < now) {
      cache.del(key);
    }
  }
  const pruned = before - cache._map.size;
  if (pruned > 0) {
    logger.debug(`[Cache] Pruned ${pruned} expired entries. Keys remaining: ${cache._map.size}`);
  }
}, 5 * 60 * 1000).unref();

export { cache };

/*
 * ─── Redis upgrade path ──────────────────────────────────────────────────────
 * When REDIS_URL is set and you want distributed caching, replace the singleton
 * with this adapter (requires: npm install ioredis):
 *
 * import Redis from "ioredis";
 * class RedisCache {
 *   constructor() { this._client = new Redis(env.REDIS_URL); }
 *   async get(key)        { const v = await this._client.get(key); return v ? JSON.parse(v) : null; }
 *   async set(key,val,ttl){ await this._client.set(key, JSON.stringify(val), "EX", ttl ?? env.CACHE_TTL_S); }
 *   async del(key)        { await this._client.del(key); }
 *   async delPattern(pfx) { const keys = await this._client.keys(`${pfx}*`); if(keys.length) await this._client.del(...keys); }
 *   async flush()         { await this._client.flushdb(); }
 *   stats()               { return { keys: "n/a (redis)" }; }
 * }
 * export const cache = new RedisCache();
 */
