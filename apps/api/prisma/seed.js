import 'dotenv/config';
import prisma from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';

async function main() {
  const rickPassword = await hashPassword('Senha2020@@');
  const igorPassword = await hashPassword('Senha2020@@');

  const ceos = [
    {
      name: 'Mago',
      email: 'rick.brandao@icloud.com',
      role: 'CEO',
      loginEnabled: true,
      passwordHash: rickPassword
    },
    {
      name: 'Igor',
      email: 'igor@amigao.local',
      role: 'CEO',
      loginEnabled: false,
      passwordHash: igorPassword
    }
  ];

  for (const ceo of ceos) {
    await prisma.user.upsert({
      where: { email: ceo.email },
      update: {
        name: ceo.name,
        role: ceo.role,
        loginEnabled: ceo.loginEnabled,
        passwordHash: ceo.passwordHash
      },
      create: {
        name: ceo.name,
        email: ceo.email,
        passwordHash: ceo.passwordHash,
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
    await prisma.partner.upsert({
      where: { name: partner.name },
      update: { active: partner.active },
      create: partner
    });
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
