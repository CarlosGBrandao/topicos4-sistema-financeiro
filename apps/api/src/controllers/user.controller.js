import prisma from '../lib/prisma.js';

export const me = async (req, res) => {
  const { user } = req;
  res.json({
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      loginEnabled: user.loginEnabled,
      createdAt: user.createdAt
    },
    error: null
  });
};

export const listCeos = async (req, res) => {
  const ceos = await prisma.user.findMany({
    where: { role: 'CEO' },
    select: { id: true, name: true, email: true, loginEnabled: true }
  });

  res.json({ data: ceos, error: null });
};
