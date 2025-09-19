const config = require('../config');
const { sendJson, sendError } = require('../utils/response');
const { validateEmail, validatePassword, validateName, sanitizeEmail } = require('../utils/validator');
const { generateSecret, verifyTotp } = require('../utils/totp');
const {
  createUser,
  findByEmail,
  findById,
  verifyUserPassword,
  sanitizeUser,
  prepareTotpSetup,
  enableTotp,
  disableTotp,
  consumeBackupCode,
  generateBackupCodes,
  refreshBackupCodes,
  updatePassword,
} = require('../services/userService');
const { issueTokenPair, verifyRefreshToken, revokeRefreshToken, revokeAllForUser } = require('../services/tokenService');
const { logEvent } = require('../services/securityService');
const { setRefreshCookie, clearRefreshCookie } = require('../utils/cookies');

const registrationRateLimiter = require('../middleware/rateLimiter').createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Limite de cadastros atingido. Aguarde para tentar novamente.',
  keyGenerator: (req) => sanitizeEmail(req.body?.email || '') || req.socket.remoteAddress,
});

const loginRateLimiter = require('../middleware/rateLimiter').createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Muitas tentativas de login. Aguarde alguns minutos.',
  keyGenerator: (req) => `${sanitizeEmail(req.body?.email || '')}-${req.socket.remoteAddress}`,
});

const ensureRateLimit = (limiter, req, res) => limiter(req, res);

const register = async (req, res) => {
  if (!ensureRateLimit(registrationRateLimiter, req, res)) return;
  const { name, email, password } = req.body || {};

  if (!validateName(name)) {
    sendError(res, 400, 'Informe um nome válido.');
    return;
  }

  if (!validateEmail(email)) {
    sendError(res, 400, 'Informe um e-mail válido.');
    return;
  }

  const passwordValidation = validatePassword(password);
  if (!passwordValidation.valid) {
    sendError(res, 400, 'Senha fraca.', passwordValidation.errors);
    return;
  }

  try {
    const user = await createUser({ name, email, password });
    await logEvent({
      userId: user.id,
      type: 'ACCOUNT_REGISTERED',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    sendJson(res, 201, { success: true, user });
  } catch (error) {
    const status = error.status || 500;
    sendError(res, status, error.message || 'Não foi possível criar a conta.');
  }
};

const login = async (req, res) => {
  if (!ensureRateLimit(loginRateLimiter, req, res)) return;
  const { email, password, totp, backupCode } = req.body || {};

  if (!validateEmail(email) || typeof password !== 'string') {
    sendError(res, 400, 'Credenciais inválidas.');
    return;
  }

  const user = await findByEmail(email);
  if (!user) {
    await logEvent({
      userId: null,
      type: 'LOGIN_FAILED',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { reason: 'user_not_found', email: sanitizeEmail(email) },
    });
    sendError(res, 401, 'Credenciais inválidas.');
    return;
  }

  const validPassword = await verifyUserPassword(user, password);
  if (!validPassword) {
    await logEvent({
      userId: user.id,
      type: 'LOGIN_FAILED',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { reason: 'invalid_password' },
    });
    sendError(res, 401, 'Credenciais inválidas.');
    return;
  }

  if (user.totpEnabled) {
    let totpValidated = false;
    if (totp && verifyTotp({ secret: user.totpSecret, token: totp })) {
      totpValidated = true;
    } else if (backupCode && (await consumeBackupCode(user.id, backupCode))) {
      totpValidated = true;
      await logEvent({
        userId: user.id,
        type: 'LOGIN_USING_BACKUP_CODE',
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }

    if (!totpValidated) {
      sendError(res, 401, 'Confirmação em duas etapas necessária.');
      return;
    }
  }

  const sanitizedUser = sanitizeUser(user);
  const tokens = await issueTokenPair(sanitizedUser, {
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  });
  setRefreshCookie(res, tokens.refreshToken);

  await logEvent({
    userId: user.id,
    type: 'LOGIN_SUCCESS',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });

  sendJson(res, 200, {
    success: true,
    tokenType: 'Bearer',
    accessToken: tokens.accessToken,
    expiresIn: tokens.accessTokenExpiresIn,
    refreshTokenExpiresIn: tokens.refreshTokenExpiresIn,
    user: sanitizedUser,
  });
};

const refresh = async (req, res) => {
  const tokenFromCookie = req.cookies?.[config.cookieName];
  const tokenFromBody = req.body?.refreshToken;
  const refreshToken = tokenFromCookie || tokenFromBody;
  if (!refreshToken) {
    sendError(res, 401, 'Token de atualização ausente.');
    return;
  }
  const record = await verifyRefreshToken(refreshToken);
  if (!record) {
    clearRefreshCookie(res);
    sendError(res, 401, 'Token inválido.');
    return;
  }
  const userById = await findById(record.userId);
  if (!userById) {
    await revokeRefreshToken(refreshToken);
    sendError(res, 401, 'Sessão expirada.');
    return;
  }
  await revokeRefreshToken(refreshToken);
  const sanitizedUser = sanitizeUser(userById);
  const tokens = await issueTokenPair(sanitizedUser, {
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  });
  setRefreshCookie(res, tokens.refreshToken);
  await logEvent({
    userId: userById.id,
    type: 'TOKEN_REFRESHED',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  sendJson(res, 200, {
    success: true,
    tokenType: 'Bearer',
    accessToken: tokens.accessToken,
    expiresIn: tokens.accessTokenExpiresIn,
    refreshTokenExpiresIn: tokens.refreshTokenExpiresIn,
    user: sanitizedUser,
  });
};

const logout = async (req, res) => {
  const refreshToken = req.cookies?.[config.cookieName] || req.body?.refreshToken;
  if (refreshToken) {
    await revokeRefreshToken(refreshToken);
  }
  clearRefreshCookie(res);
  if (req.auth?.user?.id) {
    await logEvent({
      userId: req.auth.user.id,
      type: 'LOGOUT',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
  sendJson(res, 200, { success: true });
};

const changePassword = async (req, res) => {
  const user = req.auth?.user;
  if (!user) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    sendError(res, 400, 'Informe as senhas atual e nova.');
    return;
  }
  if (currentPassword === newPassword) {
    sendError(res, 400, 'A nova senha deve ser diferente da atual.');
    return;
  }
  const passwordValidation = validatePassword(newPassword);
  if (!passwordValidation.valid) {
    sendError(res, 400, 'Senha fraca.', passwordValidation.errors);
    return;
  }
  const freshUser = await findById(user.id);
  if (!(await verifyUserPassword(freshUser, currentPassword))) {
    sendError(res, 401, 'Senha atual incorreta.');
    return;
  }
  await updatePassword(user.id, newPassword);
  await revokeAllForUser(user.id);
  await logEvent({
    userId: user.id,
    type: 'PASSWORD_CHANGED',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  clearRefreshCookie(res);
  sendJson(res, 200, { success: true, message: 'Senha atualizada. Faça login novamente.' });
};

const startMfaSetup = async (req, res) => {
  const user = req.auth?.user;
  if (!user) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const secret = generateSecret(32);
  await prepareTotpSetup(user.id, secret);
  const label = encodeURIComponent(`${config.issuer}:${user.email}`);
  const issuer = encodeURIComponent(config.issuer);
  const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&digits=6&period=30`;
  sendJson(res, 200, {
    success: true,
    secret,
    otpauthUrl,
    manualKey: secret.match(/.{1,4}/g).join(' '),
  });
};

const confirmMfaSetup = async (req, res) => {
  const user = req.auth?.user;
  if (!user) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const { token } = req.body || {};
  const freshUser = await findById(user.id);
  if (!freshUser.pendingTotpSecret) {
    sendError(res, 400, 'Nenhuma configuração pendente.');
    return;
  }
  if (!verifyTotp({ secret: freshUser.pendingTotpSecret, token })) {
    sendError(res, 400, 'Código inválido.');
    return;
  }
  const codes = generateBackupCodes();
  await enableTotp(user.id, freshUser.pendingTotpSecret, codes);
  await logEvent({
    userId: user.id,
    type: 'MFA_ENABLED',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  sendJson(res, 200, {
    success: true,
    backupCodes: codes,
  });
};

const disableMfa = async (req, res) => {
  const user = req.auth?.user;
  if (!user) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const { token, backupCode } = req.body || {};
  const freshUser = await findById(user.id);
  if (!freshUser.totpEnabled) {
    sendError(res, 400, 'MFA não está habilitada.');
    return;
  }
  let valid = false;
  if (token && verifyTotp({ secret: freshUser.totpSecret, token })) {
    valid = true;
  } else if (backupCode && (await consumeBackupCode(user.id, backupCode))) {
    valid = true;
  }
  if (!valid) {
    sendError(res, 400, 'Código inválido.');
    return;
  }
  await disableTotp(user.id);
  await logEvent({
    userId: user.id,
    type: 'MFA_DISABLED',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  sendJson(res, 200, { success: true });
};

const regenerateBackupCodes = async (req, res) => {
  const user = req.auth?.user;
  if (!user) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const freshUser = await findById(user.id);
  if (!freshUser.totpEnabled) {
    sendError(res, 400, 'Ative a MFA antes de gerar códigos.');
    return;
  }
  const codes = await refreshBackupCodes(user.id);
  await logEvent({
    userId: user.id,
    type: 'BACKUP_CODES_REGENERATED',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  sendJson(res, 200, { success: true, backupCodes: codes });
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  changePassword,
  startMfaSetup,
  confirmMfaSetup,
  disableMfa,
  regenerateBackupCodes,
};
