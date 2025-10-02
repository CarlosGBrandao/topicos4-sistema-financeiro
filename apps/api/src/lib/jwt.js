import jwt from 'jsonwebtoken';

const { JWT_SECRET = 'change_me' } = process.env;

export const signToken = (payload, options = {}) => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h', ...options });
};

export const verifyToken = (token) => {
  return jwt.verify(token, JWT_SECRET);
};
