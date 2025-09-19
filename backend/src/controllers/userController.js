const { sendJson, sendError } = require('../utils/response');
const { sanitizeUser, findById } = require('../services/userService');
const { getRecentEvents } = require('../services/securityService');

const me = async (req, res) => {
  const authUser = req.auth?.user;
  if (!authUser) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const fresh = await findById(authUser.id);
  sendJson(res, 200, { success: true, user: sanitizeUser(fresh) });
};

const events = async (req, res) => {
  const authUser = req.auth?.user;
  if (!authUser) {
    sendError(res, 401, 'Autenticação necessária.');
    return;
  }
  const items = await getRecentEvents(authUser.id, 20);
  sendJson(res, 200, { success: true, events: items });
};

module.exports = {
  me,
  events,
};
