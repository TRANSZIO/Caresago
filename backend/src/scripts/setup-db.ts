import { initializeDatabase } from '../config/database-initializer';
import { prisma } from '../config/database';

async function main() {
  console.log('=== CareSago Database Setup & Provisioning ===');
  try {
    await initializeDatabase();
    console.log('=== Database Setup Completed Successfully ===');
    process.exit(0);
  } catch (error) {
    console.error('=== Database Setup Failed ===', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
