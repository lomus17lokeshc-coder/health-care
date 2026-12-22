const REDACT_KEYS = ['password', 'passwordHash', 'token', 'authorization', 'secret', 'apiKey', 'GEMINI_API_KEY', 'JWT_SECRET'];

function sanitize(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  const out = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACT_KEYS.some((rk) => k.toLowerCase().includes(rk.toLowerCase()))) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = sanitize(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export const logger = {
  info(message, meta) {
    console.log(JSON.stringify({ level: 'info', time: new Date().toISOString(), message, ...(meta ? { meta: sanitize(meta) } : {}) }));
  },
  warn(message, meta) {
    console.warn(JSON.stringify({ level: 'warn', time: new Date().toISOString(), message, ...(meta ? { meta: sanitize(meta) } : {}) }));
  },
  error(message, meta) {
    console.error(JSON.stringify({ level: 'error', time: new Date().toISOString(), message, ...(meta ? { meta: sanitize(meta) } : {}) }));
  },
};
