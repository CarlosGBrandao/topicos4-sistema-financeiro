const crypto = require('crypto');
const { withData, readOnly } = require('../db/storage');
const { sign } = require('../utils/jwt');
const { base64url } = require('../utils/base64');
const config = require('../config');

const hashToken = (token) =>
  crypto.createHmac('sha512', config.refreshTokenSecret).update(token).digest('hex');

const createAccessToken = (user) =>
  sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      totpEnabled: user.totpEnabled,
      lastPasswordChange: user.lastPasswordChange,
    },
    { expiresIn: config.accessTokenTtlSeconds }
  );

const generateRefreshToken = () => base64url(crypto.randomBytes(48));

const storeRefreshToken = async ({ token, userId, userAgent, ip }) => {
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlSeconds * 1000).toISOString();
  const record = {
    id: crypto.randomUUID(),
    userId,
    tokenHash: hashToken(token),
    createdAt: new Date().toISOString(),
    expiresAt,
    userAgent,
    ip,
  };
  await withData((data) => {
    const now = new Date().toISOString();
    data.refreshTokens = data.refreshTokens.filter((item) => item.expiresAt > now);
    data.refreshTokens.push(record);
    return record;
  });
  return record;
};

const verifyRefreshToken = async (token) => {
  const hashed = hashToken(token);
  return readOnly((data) => {
    const now = new Date().toISOString();
    const record = data.refreshTokens.find((item) => item.tokenHash === hashed && item.expiresAt > now);
    return record || null;
  });
};

const revokeRefreshToken = async (token) => {
  const hashed = hashToken(token);
  await withData((data) => {
    data.refreshTokens = data.refreshTokens.filter((item) => item.tokenHash !== hashed);
    return data.refreshTokens;
  });
};

const revokeAllForUser = async (userId) => {
  await withData((data) => {
    data.refreshTokens = data.refreshTokens.filter((item) => item.userId !== userId);
    return data.refreshTokens;
  });
};

const issueTokenPair = async (user, context = {}) => {
  const refreshToken = generateRefreshToken();
  await storeRefreshToken({
    token: refreshToken,
    userId: user.id,
    userAgent: context.userAgent,
    ip: context.ip,
  });
  const accessToken = createAccessToken(user);
  return {
    accessToken,
    refreshToken,
    accessTokenExpiresIn: config.accessTokenTtlSeconds,
    refreshTokenExpiresIn: config.refreshTokenTtlSeconds,
  };
};

module.exports = {
  createAccessToken,
  generateRefreshToken,
  storeRefreshToken,
  verifyRefreshToken,
  revokeRefreshToken,
  revokeAllForUser,
  issueTokenPair,
};
