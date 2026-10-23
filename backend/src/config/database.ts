import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export async function connectDatabase() {
  try {
    await prisma.$connect();
    console.log('[MySQL] Database connected successfully.');
  } catch (error) {
    console.error('[MySQL] Database connection failed:', error);
    process.exit(1);
  }
}
