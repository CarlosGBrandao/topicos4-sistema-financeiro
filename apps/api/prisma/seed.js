import 'dotenv/config';
import prisma from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';

async function main() {
  const adminPassword = await hashPassword('Senha@@');

  // Apenas um CEO genérico
  const ceos = [
    {
      name: 'Joao Silva',
      email: 'admin@gmail.com',
      role: 'CEO',
      loginEnabled: true,
      passwordHash: adminPassword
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
    { name: 'Arthur', active: true },
    { name: 'Thiago', active: true },
    { name: 'Mariana', active: true },
    { name: 'Felipe', active: true },
    { name: 'Camila', active: true }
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