export function limitRequests({ minutes, perAddress, perEmail }) {
  const duration = minutes * 60_000
  const buckets = new Map()
  let pruneAt = 0
  return (req, res, next) => {
    const now = Date.now()
    if (now >= pruneAt) {
      for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key)
      pruneAt = now + duration
    }
    const counters = [[`ip:${req.ip}`, perAddress]]
    const email = req.body?.email
    if (perEmail && typeof email === 'string' && email.length <= 254) {
      counters.push([`email:${email.trim().toLowerCase()}`, perEmail])
    }
    for (const [key, cap] of counters) {
      let bucket = buckets.get(key)
      if (!bucket || bucket.until <= now) {
        bucket = { count: 0, until: now + duration }
        buckets.set(key, bucket)
      }
      if (bucket.count >= cap) {
        res.set('Retry-After', String(Math.ceil((bucket.until - now) / 1000)))
        return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' })
      }
      bucket.count++
    }
    next()
  }
}
