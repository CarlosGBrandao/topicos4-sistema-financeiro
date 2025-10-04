import prisma from '../lib/prisma.js';
import { comparePassword } from '../lib/password.js';
import { signToken } from '../lib/jwt.js';
import { loginSchema } from '../schemas/auth.schema.js';

export async function login(req, res) {
  try {
    const parsed = loginSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const message = parsed.error.issues?.[0]?.message || 'Dados de login inválidos';
      return res.status(400).json({ data: null, error: message });
    }

    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ data: null, error: 'Credenciais inválidas' });
    }

    if (!user.loginEnabled) {
      return res.status(403).json({ data: null, error: 'Usuário com acesso desabilitado' });
    }

    const passwordMatches = await comparePassword(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ data: null, error: 'Credenciais inválidas' });
    }

    const token = signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    });

    return res.json({
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          loginEnabled: user.loginEnabled
        }
      },
      error: null
    });
  } catch (error) {
    console.error('Erro ao realizar login', error);
    return res.status(500).json({ data: null, error: 'Erro ao realizar login' });
  }
}
