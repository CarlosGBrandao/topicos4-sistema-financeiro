const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '../../.env');

if (fs.existsSync(envFile)) {
  const content = fs.readFileSync(envFile, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

const numberFromEnv = (value, fallback) => {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const DEFAULT_ORIGIN = 'http://localhost:5173';

module.exports = {
  env: process.env.NODE_ENV || 'development',
  port: numberFromEnv(process.env.PORT, 4000),
  accessTokenSecret: process.env.ACCESS_TOKEN_SECRET || 'amigao-bank-access-secret-change-me',
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET || 'amigao-bank-refresh-secret-change-me',
  accessTokenTtlSeconds: numberFromEnv(process.env.ACCESS_TOKEN_TTL, 60 * 15),
  refreshTokenTtlSeconds: numberFromEnv(process.env.REFRESH_TOKEN_TTL, 60 * 60 * 24 * 7),
  corsOrigin: process.env.CORS_ORIGIN || DEFAULT_ORIGIN,
  cookieName: process.env.REFRESH_COOKIE_NAME || 'amigao_refresh_token',
  issuer: process.env.TOKEN_ISSUER || 'AmigaoBank',
};
