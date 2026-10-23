import { PrismaClient } from '@prisma/client';
import { seedMasterData } from '../src/config/seed-master';

export { seedMasterData };

const prisma = new PrismaClient();

seedMasterData(prisma)
  .catch((e) => {
    console.error('[Seed Error]:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
