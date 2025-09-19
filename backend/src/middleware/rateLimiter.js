const { sendError } = require('../utils/response');

const createRateLimiter = ({ windowMs = 60000, max = 10, message = 'Muitas tentativas. Tente novamente mais tarde.', keyGenerator }) => {
  const buckets = new Map();

  const cleanup = () => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.expiresAt <= now) {
        buckets.delete(key);
      }
    }
  };

  return (req, res) => {
    cleanup();
    const key = keyGenerator ? keyGenerator(req) : req.socket.remoteAddress || 'global';
    const now = Date.now();
    const bucket = buckets.get(key) || { count: 0, expiresAt: now + windowMs };
    if (bucket.expiresAt <= now) {
      bucket.count = 0;
      bucket.expiresAt = now + windowMs;
    }
    bucket.count += 1;
    buckets.set(key, bucket);
    if (bucket.count > max) {
      sendError(res, 429, message);
      return false;
    }
    return true;
  };
};

module.exports = {
  createRateLimiter,
};
