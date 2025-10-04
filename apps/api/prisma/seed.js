import 'dotenv/config';
import prisma from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';

async function main() {
  const passwordHash = await hashPassword('Senha2020@@');

  const ceos = [
    {
      name: 'Sr. Money',
      email: 'rick.brandao@icloud.com',
      role: 'CEO',
      loginEnabled: true
    },
    {
      name: 'Igor',
      email: 'igor@amigao.bank',
      role: 'CEO',
      loginEnabled: false
    },
    {
      name: 'Alemao',
      email: 'admin.filho@gmail.com',
      role: 'CEO',
      loginEnabled: true
    }
  ];

  for (const ceo of ceos) {
    await prisma.user.upsert({
      where: { email: ceo.email },
      update: { name: ceo.name, role: ceo.role, loginEnabled: ceo.loginEnabled },
      create: {
        name: ceo.name,
        email: ceo.email,
        passwordHash,
        role: ceo.role,
        loginEnabled: ceo.loginEnabled
      }
    });
  }

  const partners = [
    { name: 'Vitor', active: true },
    { name: 'Igor', active: true }
  ];

  for (const partner of partners) {
    const existing = await prisma.partner.findFirst({ where: { name: partner.name } });
    if (existing) {
      await prisma.partner.update({ where: { id: existing.id }, data: { active: partner.active } });
    } else {
      await prisma.partner.create({ data: partner });
    }
  }

  console.log('Seed executada com sucesso!');
}

main()
  .catch((error) => {
    console.error('Erro ao executar seed', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
