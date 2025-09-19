const sendJson = (res, statusCode, data) => {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
};

const sendError = (res, statusCode, message, details) => {
  const payload = { success: false, message };
  if (details) payload.details = details;
  sendJson(res, statusCode, payload);
};

module.exports = {
  sendJson,
  sendError,
};
