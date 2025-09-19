const http = require('http');
const { handle } = require('./router');
const config = require('./config');
const { sendError } = require('./utils/response');
const { parseCookies } = require('./utils/cookies');

const allowedOrigins = config.corsOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const pickOrigin = (origin) => {
  if (!origin) return allowedOrigins[0] || '*';
  if (allowedOrigins.includes(origin)) return origin;
  if (allowedOrigins.includes('*')) return origin;
  return allowedOrigins[0] || origin;
};

const setCorsHeaders = (req, res) => {
  const origin = pickOrigin(req.headers.origin);
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
};

const setSecurityHeaders = (res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
};

const parseJsonBody = async (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) {
        reject(new Error('Payload muito grande'));
        req.connection.destroy();
      }
    });
    req.on('end', () => {
      if (!data) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(data);
        resolve(parsed);
      } catch (error) {
        reject(new Error('JSON inválido'));
      }
    });
  });

const server = http.createServer(async (req, res) => {
  try {
    setCorsHeaders(req, res);
    setSecurityHeaders(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    req.ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
    req.cookies = parseCookies(req.headers.cookie);

    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      try {
        req.body = await parseJsonBody(req);
      } catch (error) {
        sendError(res, 400, error.message);
        return;
      }
    } else {
      req.body = {};
    }

    await handle(req, res);
  } catch (error) {
    console.error('Erro inesperado:', error);
    if (!res.headersSent) {
      sendError(res, 500, 'Erro interno do servidor');
    } else {
      res.end();
    }
  }
});

server.listen(config.port, () => {
  console.log(`Amigão Bank API rodando na porta ${config.port}`);
});
