const crypto = require('crypto');
const { withData, readOnly } = require('../db/storage');

const logEvent = async ({ userId, type, ip, userAgent, metadata }) => {
  const event = {
    id: crypto.randomUUID(),
    userId,
    type,
    ip: ip || null,
    userAgent: userAgent || null,
    metadata: metadata || null,
    createdAt: new Date().toISOString(),
  };
  await withData((data) => {
    data.securityEvents.push(event);
    const limit = 1000;
    if (data.securityEvents.length > limit) {
      data.securityEvents = data.securityEvents.slice(data.securityEvents.length - limit);
    }
    return event;
  });
  return event;
};

const getRecentEvents = async (userId, limit = 20) =>
  readOnly((data) =>
    data.securityEvents
      .filter((event) => event.userId === userId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, limit)
  );

module.exports = {
  logEvent,
  getRecentEvents,
};
