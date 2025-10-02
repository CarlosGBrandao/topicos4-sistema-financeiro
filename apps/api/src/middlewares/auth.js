import { verifyToken } from '../lib/jwt.js';
import prisma from '../lib/prisma.js';

export const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

    if (!token) {
      return res.status(401).json({ data: null, error: 'Não autorizado' });
    }

    const decoded = verifyToken(token);
    const user = await prisma.user.findUnique({ where: { id: decoded.sub } });

    if (!user) {
      return res.status(401).json({ data: null, error: 'Sessão inválida' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ data: null, error: 'Token inválido' });
  }
};
