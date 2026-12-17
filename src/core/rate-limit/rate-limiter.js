const buckets = new Map();
const MAX_BUCKETS = 5000;

function sweep(now = Date.now()) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function allow(key, limit, windowMs) {
  const now = Date.now();
  if (buckets.size > 1000) sweep(now);
  if (buckets.size >= MAX_BUCKETS) {
    const excess = buckets.size - MAX_BUCKETS + 1;
    let i = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      i += 1;
      if (i >= excess) break;
    }
  }

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  return {
    ok: bucket.count <= limit,
    retryAfterMs: Math.max(0, bucket.resetAt - now),
    remaining: Math.max(0, limit - bucket.count),
  };
}

function reset() {
  buckets.clear();
}

module.exports = { allow, sweep, reset };
