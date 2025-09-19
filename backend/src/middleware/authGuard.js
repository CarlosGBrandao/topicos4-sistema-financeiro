const { verify } = require('../utils/jwt');
const { sendError } = require('../utils/response');
const { findById } = require('../services/userService');

const requireAuth = async (req, res) => {
  const header = req.headers['authorization'] || req.headers['Authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    sendError(res, 401, 'Credenciais ausentes');
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verify(token);
    const user = await findById(payload.sub);
    if (!user) {
      sendError(res, 401, 'Usuário não encontrado');
      return null;
    }
    if (payload.lastPasswordChange && user.lastPasswordChange && payload.lastPasswordChange !== user.lastPasswordChange) {
      sendError(res, 401, 'Token expirado por alteração de senha');
      return null;
    }
    req.auth = { token, payload, user };
    return user;
  } catch (error) {
    sendError(res, 401, 'Token inválido');
    return null;
  }
};

module.exports = {
  requireAuth,
};
