import { verifyToken } from '../lib/jwt.js';
import prisma from '../lib/prisma.js';

export const authMiddleware = async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ data: null, error: 'Não autorizado' });

    const payload = verifyToken(token);

    if (payload?.sub === 'ceo') {
      req.user = {
        sub: 'ceo',
        id: 'ceo',
        name: payload.name,
        email: payload.email,
        role: payload.role || 'CEO',
        loginEnabled: true
      };
      return next();
    }

    const dbUser = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!dbUser) return res.status(401).json({ data: null, error: 'Sessão inválida' });
    if (!dbUser.loginEnabled) {
      return res.status(403).json({ data: null, error: 'Usuário com acesso desabilitado' });
    }

    req.user = {
      sub: dbUser.id,
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
      loginEnabled: dbUser.loginEnabled
    };
    next();
  } catch {
    return res.status(401).json({ data: null, error: 'Token inválido' });
  }
};
