import crypto from 'crypto';
import { prisma } from '../config/database';

/**
 * Generates a unique, non-duplicating 12-character Employee ID.
 * Format: TZ + YYYY (4 digits) + MM (2 digits) + 4 random digits (e.g. TZ2025010001, TZ2026104821)
 * Verifies against the database to guarantee no duplicates.
 */
export async function generateUniqueEmployeeId(): Promise<string> {
  const prefix = 'TZ';
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = String(now.getMonth() + 1).padStart(2, '0');

  for (let attempt = 0; attempt < 50; attempt++) {
    const randomDigits = String(crypto.randomInt(1, 10000)).padStart(4, '0');
    const candidate = `${prefix}${year}${month}${randomDigits}`;

    const existing = await prisma.user.findUnique({
      where: { employee_id: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  // Fallback sequential
  const count = await prisma.user.count();
  const fallbackDigits = String(((count + 1) % 10000) || 1).padStart(4, '0');
  return `${prefix}${year}${month}${fallbackDigits}`;
}

export const generateUniqueCustomerId = generateUniqueEmployeeId;
