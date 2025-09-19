const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buffer) => {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
};

const base32Decode = (input) => {
  let bits = 0;
  let value = 0;
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  const output = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
};

const generateSecret = (length = 32) => {
  const random = crypto.randomBytes(length);
  return base32Encode(random).slice(0, length);
};

const generateTotp = ({ secret, timeStep = 30, timestamp = Date.now(), digits = 6 }) => {
  const buffer = Buffer.alloc(8);
  const counter = Math.floor(timestamp / 1000 / timeStep);
  buffer.writeBigUInt64BE(BigInt(counter));
  const key = base32Decode(secret);
  const hmac = crypto.createHmac('sha1', key).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const token = (code % 10 ** digits).toString().padStart(digits, '0');
  return token;
};

const verifyTotp = ({ secret, token, window = 1, timeStep = 30, digits = 6, timestamp = Date.now() }) => {
  if (!token) return false;
  const normalized = token.replace(/\s+/g, '');
  for (let errorWindow = -window; errorWindow <= window; errorWindow += 1) {
    const time = timestamp + errorWindow * timeStep * 1000;
    const generated = generateTotp({ secret, timeStep, timestamp: time, digits });
    if (crypto.timingSafeEqual(Buffer.from(generated), Buffer.from(normalized))) {
      return true;
    }
  }
  return false;
};

module.exports = {
  generateSecret,
  generateTotp,
  verifyTotp,
  base32Encode,
  base32Decode,
};
