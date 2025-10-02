import prisma from '../lib/prisma.js';
import { comparePassword } from '../lib/password.js';
import { signToken } from '../lib/jwt.js';
import { loginSchema } from '../schemas/auth.schema.js';

export const login = async (req, res) => {
  try {
    const payload = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: payload.email } });

    if (!user) {
      return res.status(401).json({ data: null, error: 'Credenciais inválidas' });
    }

    const isValid = await comparePassword(payload.password, user.passwordHash);

    if (!isValid) {
      return res.status(401).json({ data: null, error: 'Credenciais inválidas' });
    }

    const token = signToken({ sub: user.id, role: user.role, name: user.name });
    return res.json({ data: { token }, error: null });
  } catch (error) {
    if (error?.issues) {
      return res.status(400).json({ data: null, error: error.issues.map((i) => i.message).join(', ') });
    }
    return res.status(500).json({ data: null, error: 'Erro ao autenticar' });
  }
};
