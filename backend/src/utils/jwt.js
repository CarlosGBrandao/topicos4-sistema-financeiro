const crypto = require('crypto');
const { base64url, base64urlDecode } = require('./base64');
const config = require('../config');

const sign = (payload, options = {}) => {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const exp = options.expiresIn ? now + options.expiresIn : undefined;
  const dataPayload = { ...payload, iat: now, iss: config.issuer };
  if (exp) dataPayload.exp = exp;
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(dataPayload));
  const signature = crypto
    .createHmac('sha256', options.secret || config.accessTokenSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  const encodedSignature = base64url(signature);
  return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
};

const verify = (token, options = {}) => {
  if (!token || typeof token !== 'string') {
    throw new Error('Token inválido');
  }
  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.');
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error('Token mal formado');
  }
  const expectedSignature = crypto
    .createHmac('sha256', options.secret || config.accessTokenSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  const providedSignature = base64urlDecode(encodedSignature);
  if (!crypto.timingSafeEqual(expectedSignature, providedSignature)) {
    throw new Error('Assinatura inválida');
  }
  const payload = JSON.parse(base64urlDecode(encodedPayload).toString('utf8'));
  if (payload.iss && payload.iss !== config.issuer) {
    throw new Error('Token inválido');
  }
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error('Token expirado');
  }
  return payload;
};

module.exports = {
  sign,
  verify,
};
