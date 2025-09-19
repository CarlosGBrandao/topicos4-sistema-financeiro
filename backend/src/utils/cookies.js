const config = require('../config');

const parseCookies = (cookieHeader) => {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const items = cookieHeader.split(';');
  for (const item of items) {
    const [name, ...rest] = item.trim().split('=');
    cookies[name] = decodeURIComponent(rest.join('='));
  }
  return cookies;
};

const buildCookie = (name, value, options = {}) => {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  parts.push(`Path=${options.path || '/'}`);
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
  if (options.maxAge) parts.push(`Max-Age=${options.maxAge}`);
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  return parts.join('; ');
};

const setRefreshCookie = (res, token) => {
  const maxAge = config.refreshTokenTtlSeconds;
  const cookie = buildCookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.env === 'production',
    sameSite: 'Strict',
    maxAge,
  });
  res.setHeader('Set-Cookie', cookie);
};

const clearRefreshCookie = (res) => {
  const cookie = buildCookie(config.cookieName, '', {
    httpOnly: true,
    secure: config.env === 'production',
    sameSite: 'Strict',
    expires: new Date(0),
  });
  res.setHeader('Set-Cookie', cookie);
};

module.exports = {
  parseCookies,
  setRefreshCookie,
  clearRefreshCookie,
};
