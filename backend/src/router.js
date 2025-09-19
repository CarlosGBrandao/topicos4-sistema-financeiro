const url = require('url');
const { requireAuth } = require('./middleware/authGuard');
const authController = require('./controllers/authController');
const userController = require('./controllers/userController');
const { sendError } = require('./utils/response');
const partnerController = require('./controllers/partnerController');
const loanController = require('./controllers/loanController');
const documentController = require('./controllers/documentController');

const routes = [];

const registerRoute = ({ method, path, handler, middlewares = [] }) => {
  routes.push({ method: method.toUpperCase(), path, handler, middlewares });
};

const authMiddleware = async (req, res) => {
  const user = await requireAuth(req, res);
  return Boolean(user);
};

registerRoute({ method: 'GET', path: '/health', handler: (req, res) => res.end('ok') });
registerRoute({ method: 'POST', path: '/auth/register', handler: authController.register });
registerRoute({ method: 'POST', path: '/auth/login', handler: authController.login });
registerRoute({ method: 'POST', path: '/auth/refresh', handler: authController.refresh });
registerRoute({ method: 'POST', path: '/auth/logout', handler: authController.logout, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/auth/change-password', handler: authController.changePassword, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/auth/mfa/setup', handler: authController.startMfaSetup, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/auth/mfa/verify', handler: authController.confirmMfaSetup, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/auth/mfa/disable', handler: authController.disableMfa, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/auth/mfa/backup-codes', handler: authController.regenerateBackupCodes, middlewares: [authMiddleware] });
registerRoute({ method: 'GET', path: '/me', handler: userController.me, middlewares: [authMiddleware] });
registerRoute({ method: 'GET', path: '/security/events', handler: userController.events, middlewares: [authMiddleware] });
registerRoute({ method: 'GET', path: '/partners', handler: partnerController.list, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/partners', handler: partnerController.create, middlewares: [authMiddleware] });
registerRoute({ method: 'GET', path: '/loans', handler: loanController.list, middlewares: [authMiddleware] });
registerRoute({ method: 'POST', path: '/loans', handler: loanController.create, middlewares: [authMiddleware] });
registerRoute({ method: 'GET', path: '/loans/document/declaration', handler: documentController.declaration, middlewares: [authMiddleware] });
registerRoute({ method: 'GET', path: '/loans/document/contract', handler: documentController.contract, middlewares: [authMiddleware] });

const findRoute = (method, pathname) => routes.find((route) => route.method === method && route.path === pathname);

const handle = async (req, res) => {
  const { pathname } = url.parse(req.url);
  const route = findRoute(req.method.toUpperCase(), pathname);
  if (!route) {
    sendError(res, 404, 'Rota não encontrada');
    return;
  }
  for (const middleware of route.middlewares) {
    const result = await middleware(req, res);
    if (!result) {
      return;
    }
  }
  await route.handler(req, res);
};

module.exports = {
  handle,
};
