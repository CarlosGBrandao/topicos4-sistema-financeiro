import 'dotenv/config';
import prisma from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';

async function main() {
  const passwordHash = await hashPassword('Senha2020@@');

  await prisma.user.upsert({
    where: { email: 'rick.brandao@icloud.com' },
    update: {},
    create: {
      name: 'Sr. Money',
      email: 'rick.brandao@icloud.com',
      passwordHash,
      role: 'CEO'
    }
  });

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
