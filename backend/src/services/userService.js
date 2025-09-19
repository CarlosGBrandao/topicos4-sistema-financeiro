const crypto = require('crypto');
const { withData, readOnly } = require('../db/storage');
const { hashPassword, verifyPassword } = require('../utils/password');
const { sanitizeEmail } = require('../utils/validator');

const hashBackupCode = (code) => crypto.createHash('sha256').update(code).digest('hex');

const generateBackupCodes = (quantity = 8) => {
  const codes = [];
  for (let i = 0; i < quantity; i += 1) {
    const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    codes.push(formatted);
  }
  return codes;
};

const sanitizeUser = (user) => {
  if (!user) return null;
  const {
    passwordHash,
    totpSecret,
    pendingTotpSecret,
    backupCodes,
    ...safe
  } = user;
  return safe;
};

const createUser = async ({ email, name, password }) => {
  const normalizedEmail = sanitizeEmail(email);
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(password);
  const newUser = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    name: String(name || '').trim(),
    passwordHash,
    createdAt: now,
    updatedAt: now,
    lastPasswordChange: now,
    totpEnabled: false,
    totpSecret: null,
    pendingTotpSecret: null,
    backupCodes: [],
  };

  await withData((data) => {
    if (data.users.some((user) => user.email === normalizedEmail)) {
      const error = new Error('E-mail já cadastrado');
      error.status = 409;
      throw error;
    }
    data.users.push(newUser);
    return newUser;
  });

  return sanitizeUser(newUser);
};

const findByEmail = async (email) => {
  const normalizedEmail = sanitizeEmail(email);
  return readOnly((data) => data.users.find((user) => user.email === normalizedEmail));
};

const findById = async (id) => readOnly((data) => data.users.find((user) => user.id === id));

const updateUser = async (id, updates) => {
  let updated;
  await withData((data) => {
    const user = data.users.find((item) => item.id === id);
    if (!user) {
      const error = new Error('Usuário não encontrado');
      error.status = 404;
      throw error;
    }
    Object.assign(user, updates, { updatedAt: new Date().toISOString() });
    updated = { ...user };
    return updated;
  });
  return updated;
};

const updatePassword = async (id, newPassword) => {
  const passwordHash = await hashPassword(newPassword);
  return updateUser(id, {
    passwordHash,
    lastPasswordChange: new Date().toISOString(),
  });
};

const verifyUserPassword = async (user, password) => {
  if (!user) return false;
  return verifyPassword(password, user.passwordHash);
};

const prepareTotpSetup = async (id, secret) => {
  return updateUser(id, {
    pendingTotpSecret: secret,
  });
};

const enableTotp = async (id, secret, codes) => {
  const hashedCodes = codes.map((code) => ({ hash: hashBackupCode(code), usedAt: null }));
  return updateUser(id, {
    totpSecret: secret,
    pendingTotpSecret: null,
    totpEnabled: true,
    backupCodes: hashedCodes,
  });
};

const disableTotp = async (id) => {
  return updateUser(id, {
    totpEnabled: false,
    totpSecret: null,
    pendingTotpSecret: null,
    backupCodes: [],
  });
};

const consumeBackupCode = async (id, code) => {
  let matched = false;
  await withData((data) => {
    const user = data.users.find((item) => item.id === id);
    if (!user) {
      const error = new Error('Usuário não encontrado');
      error.status = 404;
      throw error;
    }
    const hashed = hashBackupCode(code);
    const backup = user.backupCodes.find((entry) => entry.hash === hashed && !entry.usedAt);
    if (!backup) {
      return user;
    }
    backup.usedAt = new Date().toISOString();
    matched = true;
    user.updatedAt = new Date().toISOString();
    return user;
  });
  return matched;
};

const refreshBackupCodes = async (id, quantity = 8) => {
  const codes = generateBackupCodes(quantity);
  await enableTotp(id, (await findById(id)).totpSecret, codes);
  return codes;
};

module.exports = {
  createUser,
  findByEmail,
  findById,
  updateUser,
  updatePassword,
  verifyUserPassword,
  prepareTotpSetup,
  enableTotp,
  disableTotp,
  consumeBackupCode,
  generateBackupCodes,
  refreshBackupCodes,
  sanitizeUser,
};
